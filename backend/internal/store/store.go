// Package store grava e lê o modelo do domínio no DynamoDB (ADR 0005):
// uma tabela, partição por tipo, transações imutáveis e saldo materializado
// na mesma TransactWriteItems. Não decide regra: recebe o que o domínio
// calculou e cuida só das condições de escrita.
package store

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/feature/dynamodb/attributevalue"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

// DynamoAPI é o pedaço do cliente DynamoDB que o store usa (mockado nos testes).
type DynamoAPI interface {
	Query(ctx context.Context, in *dynamodb.QueryInput, opts ...func(*dynamodb.Options)) (*dynamodb.QueryOutput, error)
	GetItem(ctx context.Context, in *dynamodb.GetItemInput, opts ...func(*dynamodb.Options)) (*dynamodb.GetItemOutput, error)
	TransactWriteItems(ctx context.Context, in *dynamodb.TransactWriteItemsInput, opts ...func(*dynamodb.Options)) (*dynamodb.TransactWriteItemsOutput, error)
}

// ErrConflict indica que uma condição da escrita falhou (alguém gravou antes). Quem
// chamou relê e decide; nada foi gravado.
var ErrConflict = errors.New("conflito de escrita: o dado mudou, recarregue")

// ErrTooManyItems indica uma Change acima do limite de 100 itens da
// TransactWriteItems (com o item de saldo).
var ErrTooManyItems = errors.New("escrita com itens demais para uma transação")

// ErrDuplicateKey indica uma Change que grava o mesmo item duas vezes (a
// TransactWriteItems recusa).
var ErrDuplicateKey = errors.New("escrita com o mesmo item duas vezes")

const (
	maxTransactItems = 100
	commitAttempts   = 3
)

// Kind separa despesa de receita (lançamentos e modelos).
type Kind string

// Os dois tipos de lançamento.
const (
	KindExpense Kind = "EXPENSE"
	KindIncome  Kind = "INCOME"
)

const (
	pkWithdrawal = "WITHDRAWAL"
	pkCategory   = "CATEGORY"
	pkTx         = "TX"
	pkBalance    = "BALANCE"
	skBalance    = "current"
	condNew      = "attribute_not_exists(pk)"
	condVersion  = "version = :v"
)

func recurringPK(k Kind) string { return "RECURRING#" + string(k) }

// Versioned é um item lido com a versão que a escrita vai conferir.
type Versioned[T any] struct {
	Value   T
	Version int
}

// EntryWrite grava um lançamento. Version é a versão lida (0 = item novo).
type EntryWrite struct {
	Kind    Kind
	Entry   domain.Entry
	Version int
}

// RecurringWrite grava um modelo. Version é a versão lida (0 = novo).
type RecurringWrite struct {
	Kind      Kind
	Recurring domain.Recurring
	Version   int
}

// WithdrawalWrite grava um saque. Version é a versão lida (0 = novo).
type WithdrawalWrite struct {
	Withdrawal domain.Withdrawal
	Version    int
}

// CategoryWrite grava uma categoria. Version é a versão lida (0 = nova).
type CategoryWrite struct {
	Category domain.Category
	Version  int
}

// Change é tudo o que uma ação grava, de uma vez.
type Change struct {
	Categories   []CategoryWrite
	Entries      []EntryWrite
	Recurring    []RecurringWrite
	Withdrawals  []WithdrawalWrite
	Transactions []domain.Transaction
	// ExpectBalance, quando dado, só deixa o saldo mudar se ele ainda for
	// esse valor (lido antes do cálculo): o limite do saque sem devolução não
	// passa numa corrida (feature 20, ADR 0007). Senão a Change conflita.
	ExpectBalance *int64
}

// Store é o acesso à tabela.
type Store struct {
	db    DynamoAPI
	table string
}

// New cria o store sobre a tabela.
func New(db DynamoAPI, table string) *Store { return &Store{db: db, table: table} }

// Entries devolve os lançamentos registrados do tipo, inclusive os excluídos.
func (s *Store) Entries(ctx context.Context, k Kind) ([]Versioned[domain.Entry], error) {
	items, err := s.query(ctx, string(k))
	if err != nil {
		return nil, err
	}
	out := make([]Versioned[domain.Entry], 0, len(items))
	for _, it := range items {
		var e entryItem
		if err := attributevalue.UnmarshalMap(it, &e); err != nil {
			return nil, fmt.Errorf("lendo lançamento: %w", err)
		}
		v, err := e.toDomain()
		if err != nil {
			return nil, err
		}
		out = append(out, Versioned[domain.Entry]{Value: v, Version: e.Version})
	}
	return out, nil
}

// Recurring devolve os modelos fixos do tipo.
func (s *Store) Recurring(ctx context.Context, k Kind) ([]Versioned[domain.Recurring], error) {
	items, err := s.query(ctx, recurringPK(k))
	if err != nil {
		return nil, err
	}
	out := make([]Versioned[domain.Recurring], 0, len(items))
	for _, it := range items {
		var r recurringItem
		if err := attributevalue.UnmarshalMap(it, &r); err != nil {
			return nil, fmt.Errorf("lendo modelo: %w", err)
		}
		v, err := r.toDomain()
		if err != nil {
			return nil, err
		}
		out = append(out, Versioned[domain.Recurring]{Value: v, Version: r.Version})
	}
	return out, nil
}

// Withdrawals devolve todos os saques.
func (s *Store) Withdrawals(ctx context.Context) ([]Versioned[domain.Withdrawal], error) {
	items, err := s.query(ctx, pkWithdrawal)
	if err != nil {
		return nil, err
	}
	out := make([]Versioned[domain.Withdrawal], 0, len(items))
	for _, it := range items {
		var w withdrawalItem
		if err := attributevalue.UnmarshalMap(it, &w); err != nil {
			return nil, fmt.Errorf("lendo saque: %w", err)
		}
		v, err := w.toDomain()
		if err != nil {
			return nil, err
		}
		out = append(out, Versioned[domain.Withdrawal]{Value: v, Version: w.Version})
	}
	return out, nil
}

// Categories devolve todas as categorias, inclusive as excluídas.
func (s *Store) Categories(ctx context.Context) ([]Versioned[domain.Category], error) {
	items, err := s.query(ctx, pkCategory)
	if err != nil {
		return nil, err
	}
	out := make([]Versioned[domain.Category], 0, len(items))
	for _, it := range items {
		var c categoryItem
		if err := attributevalue.UnmarshalMap(it, &c); err != nil {
			return nil, fmt.Errorf("lendo categoria: %w", err)
		}
		out = append(out, Versioned[domain.Category]{Value: c.toDomain(), Version: c.Version})
	}
	return out, nil
}

// Transactions devolve todas as transações (o Ledger decide quais valem).
func (s *Store) Transactions(ctx context.Context) ([]domain.Transaction, error) {
	items, err := s.query(ctx, pkTx)
	if err != nil {
		return nil, err
	}
	out := make([]domain.Transaction, 0, len(items))
	for _, it := range items {
		var t txItem
		if err := attributevalue.UnmarshalMap(it, &t); err != nil {
			return nil, fmt.Errorf("lendo transação: %w", err)
		}
		v, err := t.toDomain()
		if err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, nil
}

// Balance lê o saldo materializado (0 se ainda não existe).
func (s *Store) Balance(ctx context.Context) (int64, error) {
	out, err := s.db.GetItem(ctx, &dynamodb.GetItemInput{
		TableName:      aws.String(s.table),
		Key:            key(pkBalance, skBalance),
		ConsistentRead: aws.Bool(true),
	})
	if err != nil {
		return 0, fmt.Errorf("lendo saldo: %w", err)
	}
	if out.Item == nil {
		return 0, nil
	}
	var b balanceItem
	if err := attributevalue.UnmarshalMap(out.Item, &b); err != nil {
		return 0, fmt.Errorf("lendo saldo: %w", err)
	}
	return b.Amount, nil
}

// Commit grava a Change numa única TransactWriteItems: itens novos só se não
// existirem, itens lidos só se a versão não mudou, transações nunca
// sobrescrevem, e o saldo recebe a soma dos Delta.
func (s *Store) Commit(ctx context.Context, c Change) error {
	var items []types.TransactWriteItem
	add := func(item any, version int) error {
		av, err := attributevalue.MarshalMap(item)
		if err != nil {
			return fmt.Errorf("codificando item: %w", err)
		}
		items = append(items, s.put(av, version))
		return nil
	}
	for _, w := range c.Categories {
		if err := add(categoryFrom(w.Category, w.Version+1), w.Version); err != nil {
			return err
		}
	}
	for _, w := range c.Entries {
		if err := add(entryFrom(w.Kind, w.Entry, w.Version+1), w.Version); err != nil {
			return err
		}
	}
	for _, w := range c.Recurring {
		if err := add(recurringFrom(w.Kind, w.Recurring, w.Version+1), w.Version); err != nil {
			return err
		}
	}
	for _, w := range c.Withdrawals {
		if err := add(withdrawalFrom(w.Withdrawal, w.Version+1), w.Version); err != nil {
			return err
		}
	}
	var delta int64
	for _, t := range c.Transactions {
		if err := add(txFrom(t), 0); err != nil {
			return err
		}
		delta += t.Delta
	}
	if len(c.Transactions) > 0 {
		up := &types.Update{
			TableName:                 aws.String(s.table),
			Key:                       key(pkBalance, skBalance),
			UpdateExpression:          aws.String("ADD amount :d"),
			ExpressionAttributeValues: map[string]types.AttributeValue{":d": number(delta)},
		}
		if c.ExpectBalance != nil {
			cond := "amount = :b"
			if *c.ExpectBalance == 0 {
				cond = "attribute_not_exists(amount) OR amount = :b" // o item ainda pode não existir
			}
			up.ConditionExpression = aws.String(cond)
			up.ExpressionAttributeValues[":b"] = number(*c.ExpectBalance)
		}
		items = append(items, types.TransactWriteItem{Update: up})
	}
	if len(items) == 0 {
		return nil
	}
	if len(items) > maxTransactItems {
		return fmt.Errorf("%w: %d", ErrTooManyItems, len(items))
	}
	if err := uniqueKeys(items); err != nil {
		return err
	}
	in := &dynamodb.TransactWriteItemsInput{TransactItems: items}
	var err error
	for attempt := 1; attempt <= commitAttempts; attempt++ {
		_, err = s.db.TransactWriteItems(ctx, in)
		switch cancelReason(err) {
		case "":
			if err != nil {
				return fmt.Errorf("gravando: %w", err)
			}
			return nil
		case "ConditionalCheckFailed":
			return fmt.Errorf("%w: %w", ErrConflict, err)
		case "TransactionConflict":
			// outra escrita disputou o mesmo item (quase sempre o saldo):
			// nada foi gravado, então refazer é seguro
			if attempt < commitAttempts {
				time.Sleep(time.Duration(attempt) * 20 * time.Millisecond)
			}
		default:
			return fmt.Errorf("gravando: %w", err)
		}
	}
	return fmt.Errorf("%w: %w", ErrConflict, err)
}

// cancelReason devolve o motivo que importa de uma transação cancelada
// (condição tem prioridade sobre disputa), ou "" se não foi cancelamento.
func cancelReason(err error) string {
	var canceled *types.TransactionCanceledException
	if !errors.As(err, &canceled) {
		return ""
	}
	reason := "Canceled"
	for _, r := range canceled.CancellationReasons {
		switch aws.ToString(r.Code) {
		case "ConditionalCheckFailed":
			return "ConditionalCheckFailed"
		case "TransactionConflict":
			reason = "TransactionConflict"
		}
	}
	return reason
}

func uniqueKeys(items []types.TransactWriteItem) error {
	seen := map[string]bool{}
	for _, it := range items {
		var k map[string]types.AttributeValue
		if it.Put != nil {
			k = it.Put.Item
		} else if it.Update != nil {
			k = it.Update.Key
		}
		id := k["pk"].(*types.AttributeValueMemberS).Value + "|" + k["sk"].(*types.AttributeValueMemberS).Value
		if seen[id] {
			return fmt.Errorf("%w: %s", ErrDuplicateKey, id)
		}
		seen[id] = true
	}
	return nil
}

// put monta o Put com a condição: version 0 = item novo; senão, a versão lida.
func (s *Store) put(item map[string]types.AttributeValue, version int) types.TransactWriteItem {
	p := &types.Put{TableName: aws.String(s.table), Item: item, ConditionExpression: aws.String(condNew)}
	if version > 0 {
		p.ConditionExpression = aws.String(condVersion)
		p.ExpressionAttributeValues = map[string]types.AttributeValue{":v": number(int64(version))}
	}
	return types.TransactWriteItem{Put: p}
}

// query lê a partição inteira, paginada e com leitura consistente.
func (s *Store) query(ctx context.Context, pk string) ([]map[string]types.AttributeValue, error) {
	var out []map[string]types.AttributeValue
	in := &dynamodb.QueryInput{
		TableName:                 aws.String(s.table),
		KeyConditionExpression:    aws.String("pk = :pk"),
		ExpressionAttributeValues: map[string]types.AttributeValue{":pk": &types.AttributeValueMemberS{Value: pk}},
		ConsistentRead:            aws.Bool(true),
	}
	for {
		page, err := s.db.Query(ctx, in)
		if err != nil {
			return nil, fmt.Errorf("consultando %s: %w", pk, err)
		}
		out = append(out, page.Items...)
		if len(page.LastEvaluatedKey) == 0 {
			return out, nil
		}
		in.ExclusiveStartKey = page.LastEvaluatedKey
	}
}

func key(pk, sk string) map[string]types.AttributeValue {
	return map[string]types.AttributeValue{
		"pk": &types.AttributeValueMemberS{Value: pk},
		"sk": &types.AttributeValueMemberS{Value: sk},
	}
}

func number(n int64) *types.AttributeValueMemberN {
	return &types.AttributeValueMemberN{Value: strconv.FormatInt(n, 10)}
}

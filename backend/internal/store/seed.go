package store

import (
	"context"
	"fmt"

	"github.com/aws/aws-sdk-go-v2/feature/dynamodb/attributevalue"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/seed"
)

const batchLimit = 25 // limite do BatchWriteItem

// LoadSeed grava o seed (versão 1 em tudo) e o saldo calculado das
// transações. Sobrescreve sem condição: só para dev, sobre tabela vazia.
func (s *Store) LoadSeed(ctx context.Context, d seed.Data) error {
	var items []any
	for _, e := range d.Expenses {
		items = append(items, entryFrom(KindExpense, e, 1))
	}
	for _, e := range d.Incomes {
		items = append(items, entryFrom(KindIncome, e, 1))
	}
	for _, r := range d.ExpenseRecurring {
		items = append(items, recurringFrom(KindExpense, r, 1))
	}
	for _, r := range d.IncomeRecurring {
		items = append(items, recurringFrom(KindIncome, r, 1))
	}
	for _, w := range d.Withdrawals {
		items = append(items, withdrawalFrom(w, 1))
	}
	for _, t := range d.Transactions {
		items = append(items, txFrom(t))
	}
	items = append(items, balanceItem{PK: pkBalance, SK: skBalance, Amount: domain.Balance(domain.NewLedger(d.Transactions))})

	reqs := make([]types.WriteRequest, 0, len(items))
	for _, it := range items {
		av, err := attributevalue.MarshalMap(it)
		if err != nil {
			return fmt.Errorf("codificando seed: %w", err)
		}
		reqs = append(reqs, types.WriteRequest{PutRequest: &types.PutRequest{Item: av}})
	}
	return s.batch(ctx, reqs)
}

// seedPartitions são as partições que o LoadSeed grava (e o Reset apaga).
var seedPartitions = []string{
	string(KindExpense), string(KindIncome), recurringPK(KindExpense), recurringPK(KindIncome),
	pkWithdrawal, pkTx, pkBalance,
}

// Reset apaga as partições do seed (lançamentos, modelos, saques,
// transações e saldo). Usuários e categorias ficam. Só para dev (o cmd/seed
// confere o stage).
func (s *Store) Reset(ctx context.Context) error {
	var reqs []types.WriteRequest
	for _, pk := range seedPartitions {
		keys, err := s.queryProjected(ctx, pk, "pk, sk")
		if err != nil {
			return fmt.Errorf("listando para apagar: %w", err)
		}
		for _, k := range keys {
			reqs = append(reqs, types.WriteRequest{DeleteRequest: &types.DeleteRequest{Key: k}})
		}
	}
	return s.batch(ctx, reqs)
}

// batch envia em lotes de 25 e reenvia o que o DynamoDB devolver sem gravar.
func (s *Store) batch(ctx context.Context, reqs []types.WriteRequest) error {
	for len(reqs) > 0 {
		n := min(batchLimit, len(reqs))
		chunk := reqs[:n]
		reqs = reqs[n:]
		for attempt := 0; len(chunk) > 0; attempt++ {
			if attempt == 5 {
				return fmt.Errorf("gravação em lote: %d itens não processados", len(chunk))
			}
			out, err := s.db.BatchWriteItem(ctx, &dynamodb.BatchWriteItemInput{
				RequestItems: map[string][]types.WriteRequest{s.table: chunk},
			})
			if err != nil {
				return fmt.Errorf("gravação em lote: %w", err)
			}
			chunk = out.UnprocessedItems[s.table]
		}
	}
	return nil
}

package store_test

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"testing"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/mock"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/seed"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

const table = "luna-tb-main-test"

func loadSeed(t *testing.T) seed.Data {
	t.Helper()
	data, err := seed.LoadFile("../../../docs/handoff/mock/seed.json")
	require.NoError(t, err)
	return data
}

// captureCommit grava a Change e devolve os itens que iriam para a tabela.
func captureCommit(t *testing.T, c store.Change) *dynamodb.TransactWriteItemsInput {
	t.Helper()
	db := &mockDB{}
	var got *dynamodb.TransactWriteItemsInput
	db.On("TransactWriteItems", mock.Anything).Run(func(a mock.Arguments) {
		got = a.Get(0).(*dynamodb.TransactWriteItemsInput)
	}).Return(&dynamodb.TransactWriteItemsOutput{}, nil)
	require.NoError(t, store.New(db, table).Commit(context.Background(), c))
	db.AssertExpectations(t)
	return got
}

func putItems(in *dynamodb.TransactWriteItemsInput, pk string) []map[string]types.AttributeValue {
	var out []map[string]types.AttributeValue
	for _, it := range in.TransactItems {
		if it.Put != nil && it.Put.Item["pk"].(*types.AttributeValueMemberS).Value == pk {
			out = append(out, it.Put.Item)
		}
	}
	return out
}

// queryReturns faz o Query da partição devolver os itens (em duas páginas,
// para provar a paginação).
func queryReturns(db *mockDB, pk string, items []map[string]types.AttributeValue) {
	half := len(items) / 2
	last := map[string]types.AttributeValue{"pk": &types.AttributeValueMemberS{Value: pk}, "sk": &types.AttributeValueMemberS{Value: "x"}}
	db.On("Query", mock.MatchedBy(func(in *dynamodb.QueryInput) bool {
		return in.ExpressionAttributeValues[":pk"].(*types.AttributeValueMemberS).Value == pk && in.ExclusiveStartKey == nil
	})).Return(&dynamodb.QueryOutput{Items: items[:half], LastEvaluatedKey: last}, nil).Once()
	db.On("Query", mock.MatchedBy(func(in *dynamodb.QueryInput) bool {
		return in.ExpressionAttributeValues[":pk"].(*types.AttributeValueMemberS).Value == pk && in.ExclusiveStartKey != nil
	})).Return(&dynamodb.QueryOutput{Items: items[half:]}, nil).Once()
}

func TestEntriesRoundTripWithPagination(t *testing.T) {
	data := loadSeed(t)
	deleted := domain.Entry{ID: "x", Date: domain.MustDate("2026-12-01"), Deleted: true, RecurringID: "r",
		OccurrenceDate: domain.MustDate("2026-12-01"), Frequency: domain.FrequencyFixed}
	var writes []store.EntryWrite
	for _, e := range append(data.Expenses, deleted) {
		writes = append(writes, store.EntryWrite{Kind: store.KindExpense, Entry: e})
	}
	in := captureCommit(t, store.Change{Entries: writes})

	db := &mockDB{}
	queryReturns(db, "EXPENSE", putItems(in, "EXPENSE"))
	got, err := store.New(db, table).Entries(context.Background(), store.KindExpense)
	require.NoError(t, err)
	db.AssertExpectations(t)

	require.Len(t, got, len(data.Expenses)+1)
	for i, v := range got {
		assert.Equal(t, 1, v.Version)
		assert.Equal(t, writes[i].Entry, v.Value)
	}
}

// created_at (feature 08) vai e volta; zero não grava o atributo, por isso o
// golden do seed não muda.
func TestEntryCreatedAt(t *testing.T) {
	nova := domain.Entry{ID: "n", Date: domain.MustDate("2026-12-20"), Name: "Luz", Frequency: domain.FrequencySingle,
		Amount: 100, CreatedAt: domain.MustDate("2026-12-17")}
	velha := domain.Entry{ID: "v", Date: domain.MustDate("2026-12-20"), Name: "Gás", Frequency: domain.FrequencySingle, Amount: 100}
	in := captureCommit(t, store.Change{Entries: []store.EntryWrite{
		{Kind: store.KindExpense, Entry: nova}, {Kind: store.KindExpense, Entry: velha},
	}})
	items := putItems(in, "EXPENSE")
	require.Len(t, items, 2)
	assert.Equal(t, "2026-12-17", items[0]["created_at"].(*types.AttributeValueMemberS).Value)
	assert.NotContains(t, items[1], "created_at")

	db := &mockDB{}
	queryReturns(db, "EXPENSE", items)
	got, err := store.New(db, table).Entries(context.Background(), store.KindExpense)
	require.NoError(t, err)
	require.Len(t, got, 2)
	assert.Equal(t, nova, got[0].Value)
	assert.Equal(t, velha, got[1].Value)
}

// created_at da transação (feature 18): RFC 3339 com nanossegundos em UTC, vai
// e volta; zero (as antigas e as do seed) não grava o atributo.
func TestTransactionCreatedAt(t *testing.T) {
	at := time.Date(2026, 12, 20, 14, 3, 5, 123456789, time.UTC)
	nova := domain.Transaction{ID: "n", Kind: domain.KindReservation, Delta: 100, Date: domain.MustDate("2026-12-20"), UserID: "userA", ExpenseID: "luz", CreatedAt: at}
	velha := domain.Transaction{ID: "v", Kind: domain.KindPayment, Delta: -100, Date: domain.MustDate("2026-12-19"), ExpenseID: "gas"}
	in := captureCommit(t, store.Change{Transactions: []domain.Transaction{nova, velha}})
	items := putItems(in, "TX")
	require.Len(t, items, 2)
	assert.Equal(t, "2026-12-20T14:03:05.123456789Z", items[0]["created_at"].(*types.AttributeValueMemberS).Value)
	assert.NotContains(t, items[1], "created_at")

	db := &mockDB{}
	queryReturns(db, "TX", items)
	got, err := store.New(db, table).Transactions(context.Background())
	require.NoError(t, err)
	assert.Equal(t, []domain.Transaction{nova, velha}, got)
}

func TestRecurringWithdrawalsAndTransactionsRoundTrip(t *testing.T) {
	data := loadSeed(t)
	ended := domain.Recurring{ID: "fim", Amount: 100, StartDate: domain.MustDate("2026-01-10"), EndDate: domain.MustDate("2026-06-09")}
	var rec []store.RecurringWrite
	for _, r := range append(data.ExpenseRecurring, ended) {
		rec = append(rec, store.RecurringWrite{Kind: store.KindExpense, Recurring: r})
	}
	var wd []store.WithdrawalWrite
	for _, w := range data.Withdrawals {
		wd = append(wd, store.WithdrawalWrite{Withdrawal: w})
	}
	in := captureCommit(t, store.Change{Recurring: rec, Withdrawals: wd, Transactions: data.Transactions})

	db := &mockDB{}
	queryReturns(db, "RECURRING#EXPENSE", putItems(in, "RECURRING#EXPENSE"))
	queryReturns(db, "WITHDRAWAL", putItems(in, "WITHDRAWAL"))
	queryReturns(db, "TX", putItems(in, "TX"))
	s := store.New(db, table)

	gotRec, err := s.Recurring(context.Background(), store.KindExpense)
	require.NoError(t, err)
	require.Len(t, gotRec, len(rec))
	for i, v := range gotRec {
		assert.Equal(t, rec[i].Recurring, v.Value)
	}
	gotWd, err := s.Withdrawals(context.Background())
	require.NoError(t, err)
	require.Len(t, gotWd, len(data.Withdrawals))
	for i, v := range gotWd {
		assert.Equal(t, data.Withdrawals[i], v.Value)
	}
	gotTx, err := s.Transactions(context.Background())
	require.NoError(t, err)
	assert.Equal(t, data.Transactions, gotTx)
}

func TestCommitConditionsAndBalance(t *testing.T) {
	novo := domain.Entry{ID: "occ#streaming@2026-12-18", Date: domain.MustDate("2026-12-18"), Amount: 5590}
	lido := domain.Entry{ID: "gas", Date: domain.MustDate("2026-12-14"), Amount: 13000}
	txs := []domain.Transaction{
		{ID: "t1", Kind: domain.KindReservation, Delta: 5590, Date: domain.MustDate("2026-12-16"), UserID: "userA", ExpenseID: novo.ID},
		{ID: "rev#t0", Kind: domain.KindReversal, Delta: -13000, Date: domain.MustDate("2026-12-16"), ExpenseID: "gas", ReversesID: "t0"},
	}
	in := captureCommit(t, store.Change{
		Entries:      []store.EntryWrite{{Kind: store.KindExpense, Entry: novo}, {Kind: store.KindExpense, Entry: lido, Version: 3}},
		Transactions: txs,
	})

	assert.Equal(t, table, aws.ToString(in.TransactItems[0].Put.TableName))
	require.Len(t, in.TransactItems, 5) // 2 lançamentos + 2 transações + saldo

	// item novo: não pode existir; versão 1
	p0 := in.TransactItems[0].Put
	assert.Equal(t, "attribute_not_exists(pk)", aws.ToString(p0.ConditionExpression))
	assert.Equal(t, "1", p0.Item["version"].(*types.AttributeValueMemberN).Value)
	// item lido na versão 3: grava a 4 se ainda estiver na 3
	p1 := in.TransactItems[1].Put
	assert.Equal(t, "version = :v", aws.ToString(p1.ConditionExpression))
	assert.Equal(t, "3", p1.ExpressionAttributeValues[":v"].(*types.AttributeValueMemberN).Value)
	assert.Equal(t, "4", p1.Item["version"].(*types.AttributeValueMemberN).Value)
	// transações nunca sobrescrevem
	for _, it := range in.TransactItems[2:4] {
		assert.Equal(t, "attribute_not_exists(pk)", aws.ToString(it.Put.ConditionExpression))
	}
	// saldo: ADD da soma dos deltas
	up := in.TransactItems[4].Update
	require.NotNil(t, up)
	assert.Equal(t, "ADD amount :d", aws.ToString(up.UpdateExpression))
	assert.Equal(t, "-7410", up.ExpressionAttributeValues[":d"].(*types.AttributeValueMemberN).Value)
	assert.Equal(t, "BALANCE", up.Key["pk"].(*types.AttributeValueMemberS).Value)
}

func TestCommitWithoutMoneySkipsBalance(t *testing.T) {
	in := captureCommit(t, store.Change{Entries: []store.EntryWrite{{Kind: store.KindIncome, Entry: domain.Entry{ID: "r", Date: domain.MustDate("2026-12-01")}}}})
	require.Len(t, in.TransactItems, 1)
	assert.Equal(t, "INCOME", in.TransactItems[0].Put.Item["pk"].(*types.AttributeValueMemberS).Value)
}

func TestCommitConflict(t *testing.T) {
	db := &mockDB{}
	db.On("TransactWriteItems", mock.Anything).Return(nil, &types.TransactionCanceledException{
		CancellationReasons: []types.CancellationReason{{Code: aws.String("None")}, {Code: aws.String("ConditionalCheckFailed")}},
	})
	err := store.New(db, table).Commit(context.Background(), store.Change{Transactions: []domain.Transaction{{ID: "t", Delta: 1}}})
	assert.ErrorIs(t, err, store.ErrConflict)

	db2 := &mockDB{}
	db2.On("TransactWriteItems", mock.Anything).Return(nil, errors.New("rede"))
	err = store.New(db2, table).Commit(context.Background(), store.Change{Transactions: []domain.Transaction{{ID: "t", Delta: 1}}})
	assert.Error(t, err)
	assert.NotErrorIs(t, err, store.ErrConflict)
}

func TestEmptyCommitIsNoop(t *testing.T) {
	db := &mockDB{}
	require.NoError(t, store.New(db, table).Commit(context.Background(), store.Change{}))
	db.AssertNotCalled(t, "TransactWriteItems", mock.Anything)
}

func TestBalance(t *testing.T) {
	db := &mockDB{}
	db.On("GetItem", mock.MatchedBy(func(in *dynamodb.GetItemInput) bool {
		return in.Key["pk"].(*types.AttributeValueMemberS).Value == "BALANCE" && aws.ToBool(in.ConsistentRead)
	})).Return(&dynamodb.GetItemOutput{Item: map[string]types.AttributeValue{
		"pk": &types.AttributeValueMemberS{Value: "BALANCE"}, "sk": &types.AttributeValueMemberS{Value: "current"},
		"amount": &types.AttributeValueMemberN{Value: "83740"},
	}}, nil)
	got, err := store.New(db, table).Balance(context.Background())
	require.NoError(t, err)
	assert.Equal(t, int64(83740), got)

	empty := &mockDB{}
	empty.On("GetItem", mock.Anything).Return(&dynamodb.GetItemOutput{}, nil)
	got, err = store.New(empty, table).Balance(context.Background())
	require.NoError(t, err)
	assert.Equal(t, int64(0), got)
}

func TestCommitRetriesTransactionConflict(t *testing.T) {
	conflict := &types.TransactionCanceledException{
		CancellationReasons: []types.CancellationReason{{Code: aws.String("None")}, {Code: aws.String("TransactionConflict")}},
	}
	change := store.Change{Transactions: []domain.Transaction{{ID: "t", Delta: 1}}}

	// disputa passageira no item de saldo: refaz e grava
	db := &mockDB{}
	db.On("TransactWriteItems", mock.Anything).Return(nil, conflict).Once()
	db.On("TransactWriteItems", mock.Anything).Return(&dynamodb.TransactWriteItemsOutput{}, nil).Once()
	require.NoError(t, store.New(db, table).Commit(context.Background(), change))
	db.AssertExpectations(t)

	// disputa que não passa: desiste com ErrConflict
	db2 := &mockDB{}
	db2.On("TransactWriteItems", mock.Anything).Return(nil, conflict).Times(3)
	assert.ErrorIs(t, store.New(db2, table).Commit(context.Background(), change), store.ErrConflict)
	db2.AssertExpectations(t)
}

func TestCommitGuards(t *testing.T) {
	db := &mockDB{} // nenhuma chamada esperada: as guardas barram antes da AWS
	s := store.New(db, table)
	d := domain.MustDate("2026-12-01")

	many := make([]domain.Transaction, 100) // + saldo = 101
	for i := range many {
		many[i] = domain.Transaction{ID: fmt.Sprintf("t%d", i), Delta: 1, Date: d}
	}
	assert.ErrorIs(t, s.Commit(context.Background(), store.Change{Transactions: many}), store.ErrTooManyItems)

	dup := store.Change{Entries: []store.EntryWrite{
		{Kind: store.KindExpense, Entry: domain.Entry{ID: "luz", Date: d}},
		{Kind: store.KindExpense, Entry: domain.Entry{ID: "luz", Date: d}, Version: 1},
	}}
	assert.ErrorIs(t, s.Commit(context.Background(), dup), store.ErrDuplicateKey)
	db.AssertNotCalled(t, "TransactWriteItems", mock.Anything)
}

// Categorias: partição CATEGORY, com trava de versão e exclusão lógica
// (deleted), lidas de volta inclusive as excluídas.
func TestCategoriesRoundTripWithVersionAndDeleted(t *testing.T) {
	data := loadSeed(t)
	nova := data.Categories[0]
	excluida := data.Categories[3]
	excluida.Deleted = true
	in := captureCommit(t, store.Change{Categories: []store.CategoryWrite{{Category: nova}, {Category: excluida, Version: 2}}})

	require.Len(t, in.TransactItems, 2)
	p0, p1 := in.TransactItems[0].Put, in.TransactItems[1].Put
	assert.Equal(t, "CATEGORY", p0.Item["pk"].(*types.AttributeValueMemberS).Value)
	assert.Equal(t, nova.ID, p0.Item["sk"].(*types.AttributeValueMemberS).Value)
	assert.Equal(t, "attribute_not_exists(pk)", aws.ToString(p0.ConditionExpression))
	assert.NotContains(t, p0.Item, "deleted", "não excluída não grava o atributo")
	assert.Equal(t, "version = :v", aws.ToString(p1.ConditionExpression))
	assert.Equal(t, "3", p1.Item["version"].(*types.AttributeValueMemberN).Value)
	assert.Equal(t, true, p1.Item["deleted"].(*types.AttributeValueMemberBOOL).Value)

	db := &mockDB{}
	queryReturns(db, "CATEGORY", putItems(in, "CATEGORY"))
	got, err := store.New(db, table).Categories(context.Background())
	require.NoError(t, err)
	assert.Equal(t, []store.Versioned[domain.Category]{{Value: nova, Version: 1}, {Value: excluida, Version: 3}}, got)
}

func TestDeletedWithdrawalRoundTrip(t *testing.T) {
	w := domain.Withdrawal{ID: "w", Date: domain.MustDate("2026-12-02"), Name: "Farmácia", Description: "remédios", CategoryID: "saude", Amount: 100, ResponsibleUserID: "userA", Deleted: true}
	in := captureCommit(t, store.Change{Withdrawals: []store.WithdrawalWrite{{Withdrawal: w, Version: 3}}})
	items := putItems(in, "WITHDRAWAL")
	require.Len(t, items, 1)
	assert.Contains(t, items[0], "deleted")
	assert.Equal(t, "Farmácia", items[0]["name"].(*types.AttributeValueMemberS).Value)

	db := &mockDB{}
	queryReturns(db, "WITHDRAWAL", items)
	got, err := store.New(db, table).Withdrawals(context.Background())
	require.NoError(t, err)
	assert.Equal(t, w, got[0].Value)
	assert.Equal(t, 4, got[0].Version)
}

// Os saques de dev gravados antes da feature 12 só têm "description", que era
// o nome deles: na leitura ela vira o nome, com a descrição vazia.
func TestWithdrawalWithoutNameReadsDescriptionAsName(t *testing.T) {
	item := map[string]types.AttributeValue{
		"pk": &types.AttributeValueMemberS{Value: "WITHDRAWAL"}, "sk": &types.AttributeValueMemberS{Value: "farmacia"},
		"date": &types.AttributeValueMemberS{Value: "2026-12-02"}, "description": &types.AttributeValueMemberS{Value: "Farmácia"},
		"category_id": &types.AttributeValueMemberS{Value: "saude"}, "amount": &types.AttributeValueMemberN{Value: "20000"},
		"responsible_user_id": &types.AttributeValueMemberS{Value: "userA"}, "version": &types.AttributeValueMemberN{Value: "1"},
	}
	db := &mockDB{}
	queryReturns(db, "WITHDRAWAL", []map[string]types.AttributeValue{item})
	got, err := store.New(db, table).Withdrawals(context.Background())
	require.NoError(t, err)
	assert.Equal(t, "Farmácia", got[0].Value.Name)
	assert.Empty(t, got[0].Value.Description)
}

// Feature 20: o saque sem devolução grava from_leftovers (só quando verdadeiro)
// e lê de volta.
func TestWithdrawalFromLeftovers(t *testing.T) {
	w := domain.Withdrawal{ID: "pizza", Date: domain.MustDate("2026-12-16"), Name: "Pizza", CategoryID: "lazer", Amount: 2000, ResponsibleUserID: "userA", FromLeftovers: true}
	normal := w
	normal.ID, normal.FromLeftovers = "farmacia", false
	in := captureCommit(t, store.Change{Withdrawals: []store.WithdrawalWrite{{Withdrawal: w}, {Withdrawal: normal}}})
	assert.Equal(t, &types.AttributeValueMemberBOOL{Value: true}, in.TransactItems[0].Put.Item["from_leftovers"])
	assert.NotContains(t, in.TransactItems[1].Put.Item, "from_leftovers", "o normal não ganha o atributo (o golden não muda)")

	db := &mockDB{}
	queryReturns(db, "WITHDRAWAL", []map[string]types.AttributeValue{in.TransactItems[0].Put.Item, in.TransactItems[1].Put.Item})
	got, err := store.New(db, table).Withdrawals(context.Background())
	require.NoError(t, err)
	assert.True(t, got[0].Value.FromLeftovers)
	assert.False(t, got[1].Value.FromLeftovers)
}

// Feature 20: com ExpectBalance, o saldo só muda se ainda for o lido (a
// corrida entre dois saques sem devolução vira conflito). Sem ele, nada muda.
func TestCommitExpectBalance(t *testing.T) {
	tx := []domain.Transaction{{ID: "t", Kind: domain.KindWithdrawal, Delta: -2000, Date: domain.MustDate("2026-12-16"), WithdrawalID: "pizza"}}
	cases := map[string]struct {
		expect int64
		cond   string
	}{
		"saldo lido":   {83740, "amount = :b"},
		"saldo lido 0": {0, "attribute_not_exists(amount) OR amount = :b"},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			b := c.expect
			in := captureCommit(t, store.Change{Transactions: tx, ExpectBalance: &b})
			up := in.TransactItems[len(in.TransactItems)-1].Update
			require.NotNil(t, up)
			assert.Equal(t, "ADD amount :d", aws.ToString(up.UpdateExpression))
			assert.Equal(t, c.cond, aws.ToString(up.ConditionExpression))
			assert.Equal(t, strconv.FormatInt(c.expect, 10), up.ExpressionAttributeValues[":b"].(*types.AttributeValueMemberN).Value)
		})
	}
	in := captureCommit(t, store.Change{Transactions: tx})
	assert.Nil(t, in.TransactItems[len(in.TransactItems)-1].Update.ConditionExpression, "sem ExpectBalance, sem condição")

	db := &mockDB{}
	db.On("TransactWriteItems", mock.Anything).Return(nil, &types.TransactionCanceledException{
		CancellationReasons: []types.CancellationReason{{Code: aws.String("None")}, {Code: aws.String("ConditionalCheckFailed")}},
	})
	b := int64(83740)
	err := store.New(db, table).Commit(context.Background(), store.Change{Transactions: tx, ExpectBalance: &b})
	assert.ErrorIs(t, err, store.ErrConflict)
}

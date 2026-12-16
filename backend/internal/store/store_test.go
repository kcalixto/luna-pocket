package store_test

import (
	"context"
	"errors"
	"fmt"
	"testing"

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

func TestLoadSeedWritesEverythingAndTheBalance(t *testing.T) {
	data := loadSeed(t)
	db := &mockDB{}
	var written []types.WriteRequest
	db.On("BatchWriteItem", mock.Anything).Run(func(a mock.Arguments) {
		in := a.Get(0).(*dynamodb.BatchWriteItemInput)
		assert.LessOrEqual(t, len(in.RequestItems[table]), 25)
		written = append(written, in.RequestItems[table]...)
	}).Return(&dynamodb.BatchWriteItemOutput{}, nil)

	require.NoError(t, store.New(db, table).LoadSeed(context.Background(), data))

	count := map[string]int{}
	var balance string
	for _, w := range written {
		pk := w.PutRequest.Item["pk"].(*types.AttributeValueMemberS).Value
		count[pk]++
		if pk == "BALANCE" {
			balance = w.PutRequest.Item["amount"].(*types.AttributeValueMemberN).Value
		}
	}
	assert.Equal(t, map[string]int{
		"EXPENSE": 11, "INCOME": 1, "RECURRING#EXPENSE": 4, "RECURRING#INCOME": 2, "WITHDRAWAL": 2, "TX": 12, "BALANCE": 1,
	}, count)
	assert.Equal(t, "83740", balance)
}

// Reset apaga só as partições que o seed grava (usuários e categorias, das
// features 03 e 05, ficam), paginando cada uma.
func TestResetDeletesOnlySeedPartitions(t *testing.T) {
	k := func(pk, sk string) map[string]types.AttributeValue {
		return map[string]types.AttributeValue{"pk": &types.AttributeValueMemberS{Value: pk}, "sk": &types.AttributeValueMemberS{Value: sk}}
	}
	db := &mockDB{}
	// TX vem em duas páginas; as demais vazias, menos BALANCE
	queryReturns(db, "TX", []map[string]types.AttributeValue{k("TX", "a"), k("TX", "b")})
	db.On("Query", mock.MatchedBy(func(in *dynamodb.QueryInput) bool {
		return in.ExpressionAttributeValues[":pk"].(*types.AttributeValueMemberS).Value == "BALANCE"
	})).Return(&dynamodb.QueryOutput{Items: []map[string]types.AttributeValue{k("BALANCE", "current")}}, nil).Once()
	for _, pk := range []string{"EXPENSE", "INCOME", "RECURRING#EXPENSE", "RECURRING#INCOME", "WITHDRAWAL"} {
		db.On("Query", mock.MatchedBy(func(in *dynamodb.QueryInput) bool {
			return in.ExpressionAttributeValues[":pk"].(*types.AttributeValueMemberS).Value == pk
		})).Return(&dynamodb.QueryOutput{}, nil).Once()
	}
	var deleted []string
	db.On("BatchWriteItem", mock.Anything).Run(func(a mock.Arguments) {
		for _, w := range a.Get(0).(*dynamodb.BatchWriteItemInput).RequestItems[table] {
			deleted = append(deleted, w.DeleteRequest.Key["pk"].(*types.AttributeValueMemberS).Value+"/"+
				w.DeleteRequest.Key["sk"].(*types.AttributeValueMemberS).Value)
		}
	}).Return(&dynamodb.BatchWriteItemOutput{}, nil)

	require.NoError(t, store.New(db, table).Reset(context.Background()))
	db.AssertExpectations(t)
	assert.ElementsMatch(t, []string{"TX/a", "TX/b", "BALANCE/current"}, deleted)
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

func TestBatchRetriesUnprocessedItems(t *testing.T) {
	// o seed tem 33 itens: lote de 25 (2 voltam sem gravar), reenvio dos 2, lote de 8
	u := []types.WriteRequest{
		{PutRequest: &types.PutRequest{Item: map[string]types.AttributeValue{"pk": &types.AttributeValueMemberS{Value: "TX"}}}},
		{PutRequest: &types.PutRequest{Item: map[string]types.AttributeValue{"pk": &types.AttributeValueMemberS{Value: "TX"}}}},
	}
	size := func(n int) any {
		return mock.MatchedBy(func(in *dynamodb.BatchWriteItemInput) bool { return len(in.RequestItems[table]) == n })
	}
	db := &mockDB{}
	db.On("BatchWriteItem", size(25)).Return(&dynamodb.BatchWriteItemOutput{UnprocessedItems: map[string][]types.WriteRequest{table: u}}, nil).Once()
	db.On("BatchWriteItem", size(2)).Return(&dynamodb.BatchWriteItemOutput{}, nil).Once()
	db.On("BatchWriteItem", size(8)).Return(&dynamodb.BatchWriteItemOutput{}, nil).Once()

	require.NoError(t, store.New(db, table).LoadSeed(context.Background(), loadSeed(t)))
	db.AssertExpectations(t)
}

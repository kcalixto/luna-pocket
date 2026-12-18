package seed_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/seed"
)

// O seed do handoff mora em docs/: lido no lugar, sem cópia.
const seedPath = "../../../docs/handoff/mock/seed.json"

func TestLoadHandoffSeed(t *testing.T) {
	data, err := seed.LoadFile(seedPath)
	require.NoError(t, err)

	assert.Equal(t, "2026-12-16", data.Today.String())
	assert.Len(t, data.Users, 2)
	assert.Equal(t, domain.User{ID: "userA", Name: "UserA", Color: "#8E7CFF"}, data.Users[0])
	assert.Len(t, data.Categories, 10)

	// fixas viram modelo: streaming, internet, aluguel, condominio
	assert.ElementsMatch(t, []string{"streaming", "internet", "aluguel", "condominio"}, ids(data.ExpenseRecurring))
	assert.ElementsMatch(t, []string{"sal-A", "sal-B"}, ids(data.IncomeRecurring))

	// só são registradas as ocorrências com movimento, as únicas e as parcelas;
	// streaming e streaming-jan (fixas pendentes) ficam como fantasmas
	assert.ElementsMatch(t,
		[]string{"luz", "sofa", "gas", "internet", "agua", "pet", "mercado", "aluguel", "condominio", "luz-nov", "sofa-4"},
		entryIDs(data.Expenses))
	assert.ElementsMatch(t, []string{"rec-2"}, entryIDs(data.Incomes))
	assert.Len(t, data.Withdrawals, 2)
	// o "descricao" do saque no handoff é o nome dele na lista (feature 12)
	assert.Equal(t, "Farmácia", data.Withdrawals[0].Name)
	assert.Empty(t, data.Withdrawals[0].Description)

	// 6 separações + 3 pagamentos + 2 saques + 1 restituição
	assert.Len(t, data.Transactions, 12)
}

func TestSeedRecurringStartsAtFirstOccurrence(t *testing.T) {
	data, err := seed.LoadFile(seedPath)
	require.NoError(t, err)

	streaming := find(t, data.ExpenseRecurring, "streaming")
	assert.Equal(t, "2026-12-18", streaming.StartDate.String())
	assert.Equal(t, int64(5590), streaming.Amount)
	assert.True(t, streaming.EndDate.IsZero())

	internet := findEntry(t, data.Expenses, "internet")
	assert.Equal(t, "internet", internet.RecurringID)
	assert.Equal(t, "2026-12-20", internet.OccurrenceDate.String())
	assert.Equal(t, domain.FrequencyFixed, internet.Frequency)

	sofa := findEntry(t, data.Expenses, "sofa-4")
	assert.Equal(t, "sofa", sofa.SeriesID)
	assert.Equal(t, &domain.Installment{N: 4, Of: 10}, sofa.Installment)
}

func TestSeedTransactions(t *testing.T) {
	data, err := seed.LoadFile(seedPath)
	require.NoError(t, err)

	var gas []domain.Transaction
	for _, tx := range data.Transactions {
		if tx.ExpenseID == "gas" {
			gas = append(gas, tx)
		}
	}
	require.Len(t, gas, 1)
	assert.Equal(t, domain.KindReservation, gas[0].Kind)
	assert.Equal(t, int64(13000), gas[0].Delta)
	assert.Equal(t, "userA", gas[0].UserID)
	assert.Equal(t, "2026-12-13", gas[0].Date.String())

	var farmacia []domain.Transaction
	for _, tx := range data.Transactions {
		if tx.WithdrawalID == "farmacia" {
			farmacia = append(farmacia, tx)
		}
	}
	require.Len(t, farmacia, 2)
	assert.Equal(t, domain.KindWithdrawal, farmacia[0].Kind)
	assert.Equal(t, int64(-20000), farmacia[0].Delta)
	assert.Equal(t, domain.KindRepayment, farmacia[1].Kind)
	assert.Equal(t, int64(15000), farmacia[1].Delta)
}

func ids(rs []domain.Recurring) []string {
	out := make([]string, len(rs))
	for i, r := range rs {
		out[i] = r.ID
	}
	return out
}

func entryIDs(es []domain.Entry) []string {
	out := make([]string, len(es))
	for i, e := range es {
		out[i] = e.ID
	}
	return out
}

func find(t *testing.T, rs []domain.Recurring, id string) domain.Recurring {
	t.Helper()
	for _, r := range rs {
		if r.ID == id {
			return r
		}
	}
	t.Fatalf("modelo %q não encontrado", id)
	return domain.Recurring{}
}

func findEntry(t *testing.T, es []domain.Entry, id string) domain.Entry {
	t.Helper()
	for _, e := range es {
		if e.ID == id {
			return e
		}
	}
	t.Fatalf("lançamento %q não encontrado", id)
	return domain.Entry{}
}

func TestSeedOrderIsDeterministic(t *testing.T) {
	data, err := seed.LoadFile(seedPath)
	require.NoError(t, err)
	for i := 1; i < len(data.Expenses); i++ {
		prev, cur := data.Expenses[i-1], data.Expenses[i]
		ok := prev.Date.Before(cur.Date) || (prev.Date.Compare(cur.Date) == 0 && prev.ID < cur.ID)
		assert.True(t, ok, "%s antes de %s", prev.ID, cur.ID)
	}
}

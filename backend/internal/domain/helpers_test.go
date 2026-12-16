package domain_test

import (
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/seed"
)

// Hoje e mês das telas de referência.
var (
	today = domain.MustDate("2026-12-16")
	dec   = domain.MustMonth("2026-12")
	jan   = domain.MustMonth("2027-01")
)

func loadSeed(t *testing.T) seed.Data {
	t.Helper()
	data, err := seed.LoadFile("../../../docs/handoff/mock/seed.json")
	require.NoError(t, err)
	return data
}

// expenseViews monta a lista limpa de um intervalo de meses, como o store fará.
func expenseViews(data seed.Data, txs []domain.Transaction, from, to domain.Month) []domain.ExpenseView {
	ledger := domain.NewLedger(txs)
	var out []domain.ExpenseView
	for _, e := range domain.OccurrencesBetween(data.ExpenseRecurring, data.Expenses, from, to) {
		out = append(out, domain.ViewExpense(e, ledger, today))
	}
	return out
}

func withdrawalViews(data seed.Data, txs []domain.Transaction) []domain.WithdrawalView {
	ledger := domain.NewLedger(txs)
	var out []domain.WithdrawalView
	for _, w := range data.Withdrawals {
		out = append(out, domain.ViewWithdrawal(w, ledger))
	}
	return out
}

// seedKey identifica a despesa como no seed: fantasma pelo modelo.
func seedKey(v domain.ExpenseView) string {
	if v.IsGhost() {
		return v.RecurringID
	}
	return v.ID
}

func byKey(t *testing.T, vs []domain.ExpenseView, key string) domain.ExpenseView {
	t.Helper()
	for _, v := range vs {
		if seedKey(v) == key {
			return v
		}
	}
	t.Fatalf("despesa %q não encontrada", key)
	return domain.ExpenseView{}
}

func withdrawalByID(t *testing.T, ws []domain.WithdrawalView, id string) domain.WithdrawalView {
	t.Helper()
	for _, w := range ws {
		if w.ID == id {
			return w
		}
	}
	t.Fatalf("saque %q não encontrado", id)
	return domain.WithdrawalView{}
}

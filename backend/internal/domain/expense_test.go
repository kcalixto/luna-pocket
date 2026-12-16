package domain_test

import (
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

func TestExpenseStatusOverdueAndEffectiveUser(t *testing.T) {
	data := loadSeed(t)
	vs := expenseViews(data, data.Transactions, dec, dec)

	tests := []struct {
		key           string
		status        domain.Status
		overdue       bool
		effectiveUser string
		effective     int64
	}{
		{"luz", domain.StatusPending, true, "userA", 21000},       // estimativa
		{"gas", domain.StatusReserved, true, "userA", 13000},      // responsável UserB, separado por UserA
		{"aluguel", domain.StatusPaid, false, "userA", 240000},    // paga nunca atrasa
		{"streaming", domain.StatusPending, false, "userA", 5590}, // fantasma, vence 18/12
		{"agua", domain.StatusPending, false, "userB", 9500},
		{"internet", domain.StatusReserved, false, "userA", 12000},
	}
	for _, tt := range tests {
		t.Run(tt.key, func(t *testing.T) {
			v := byKey(t, vs, tt.key)
			assert.Equal(t, tt.status, v.Status)
			assert.Equal(t, tt.overdue, v.Overdue)
			assert.Equal(t, tt.effectiveUser, v.EffectiveUserID)
			assert.Equal(t, tt.effective, v.EffectiveAmount)
		})
	}
}

func TestEffectiveAmountPrefersPaidThenReserved(t *testing.T) {
	data := loadSeed(t)
	nov := domain.MustMonth("2026-11")
	luzNov := byKey(t, expenseViews(data, data.Transactions, nov, nov), "luz-nov")

	assert.Equal(t, domain.StatusPaid, luzNov.Status)
	assert.Equal(t, int64(20000), luzNov.EffectiveAmount) // pagou 200,00, separou 237,40
	assert.Equal(t, int64(23740), luzNov.Reservation.Amount)
	assert.Equal(t, int64(20000), luzNov.Payment.Amount)
}

func TestReversedTransactionStopsCounting(t *testing.T) {
	data := loadSeed(t)
	txs := append(data.Transactions, domain.Transaction{
		ID: "tx-estorno-gas", Kind: domain.KindReversal, Delta: -13000,
		Date: today, ExpenseID: "gas", ReversesID: "tx-gas-reservation",
	})

	gas := byKey(t, expenseViews(data, txs, dec, dec), "gas")
	assert.Equal(t, domain.StatusPending, gas.Status)
	assert.Equal(t, "userB", gas.EffectiveUserID) // volta para o responsável
	assert.Nil(t, gas.Reservation)
	assert.Equal(t, int64(13000), gas.EffectiveAmount)
}

func TestLedgerActive(t *testing.T) {
	orig := domain.Transaction{ID: "a", Kind: domain.KindReservation, Delta: 100}
	rev := domain.Transaction{ID: "b", Kind: domain.KindReversal, Delta: -100, ReversesID: "a"}
	other := domain.Transaction{ID: "c", Kind: domain.KindPayment, Delta: -50}
	l := domain.NewLedger([]domain.Transaction{orig, rev, other})

	assert.False(t, l.Active(orig))
	assert.False(t, l.Active(rev))
	assert.True(t, l.Active(other))
}

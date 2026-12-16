package domain_test

import (
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

func TestBalance(t *testing.T) {
	data := loadSeed(t)
	ledger := domain.NewLedger(data.Transactions)

	assert.Equal(t, int64(83740), domain.Balance(ledger)) // R$ 837,40
	// D1: com corte, o saldo no fim de novembro (só a Luz de novembro: 237,40 − 200,00)
	assert.Equal(t, int64(3740), domain.BalanceAt(ledger, domain.MustDate("2026-11-30")))
}

func TestBalanceComposition(t *testing.T) {
	data := loadSeed(t)
	// a composição olha todas as despesas registradas, não só o mês
	vs := expenseViews(data, data.Transactions, domain.MustMonth("2026-11"), jan)
	ws := withdrawalViews(data, data.Transactions)

	c := domain.Composition(vs, ws)
	assert.Equal(t, domain.BalanceComposition{ReservedAwaiting: 115000, WithdrawalsToRepay: 35000, PaidLeftovers: 3740}, c)
	assert.Equal(t, domain.Balance(domain.NewLedger(data.Transactions)), c.Total())
}

func TestReservedByUser(t *testing.T) {
	data := loadSeed(t)
	vs := expenseViews(data, data.Transactions, domain.MustMonth("2026-11"), jan)

	assert.Equal(t, map[string]int64{"userA": 25000, "userB": 90000},
		domain.ReservedByUser([]string{"userA", "userB"}, vs))
}

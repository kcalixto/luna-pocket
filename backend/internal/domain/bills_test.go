package domain_test

import (
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

func billKeys(bs []domain.Bill) []string {
	out := make([]string, len(bs))
	for i, b := range bs {
		if b.Expense != nil {
			out[i] = seedKey(*b.Expense)
		} else {
			out[i] = b.Withdrawal.ID
		}
	}
	return out
}

func TestBillsToPayOrder(t *testing.T) {
	data := loadSeed(t)
	vs := expenseViews(data, data.Transactions, domain.MustMonth("2026-11"), jan)
	ws := withdrawalViews(data, data.Transactions)

	// atrasadas primeiro, depois por vencimento; saques pendentes no fim
	assert.Equal(t, []string{"luz", "gas", "sofa", "streaming", "internet", "farmacia"},
		billKeys(domain.BillsToPay("userA", dec, today, vs, ws)))
	assert.Equal(t, []string{"agua", "pet", "mercado", "presente"},
		billKeys(domain.BillsToPay("userB", dec, today, vs, ws)))
}

// A Gestão (feature 13): as contas dos dois, a mesma regra sem o filtro de
// pessoa; as despesas dos dois numa ordem só (atrasadas, vencimento).
func TestBillsToPayOfEveryone(t *testing.T) {
	data := loadSeed(t)
	vs := expenseViews(data, data.Transactions, domain.MustMonth("2026-11"), jan)
	ws := withdrawalViews(data, data.Transactions)
	assert.Equal(t, []string{"luz", "gas", "sofa", "streaming", "internet", "agua", "pet", "mercado", "farmacia", "presente"},
		billKeys(domain.BillsToPay(domain.AllUsers, dec, today, vs, ws)))
}

func TestBillsToPayFlagsOverdue(t *testing.T) {
	data := loadSeed(t)
	vs := expenseViews(data, data.Transactions, dec, dec)
	bills := domain.BillsToPay("userA", dec, today, vs, nil)
	assert.True(t, bills[0].Overdue)             // luz
	assert.False(t, bills[len(bills)-1].Overdue) // internet
}

// D3: no mês atual entram as atrasadas e os saques pendentes de meses
// anteriores; olhando outro mês, só o que é daquele mês.
func TestBillsToPayCarriesOverdueIntoCurrentMonth(t *testing.T) {
	data := loadSeed(t)
	data.Expenses = append(data.Expenses, domain.Entry{
		ID: "iptu-nov", Date: domain.MustDate("2026-11-20"), Name: "IPTU", Frequency: domain.FrequencySingle,
		CategoryID: "moradia", Amount: 30000, ResponsibleUserID: "userA",
	})
	data.Withdrawals = append(data.Withdrawals, domain.Withdrawal{
		ID: "saque-nov", Date: domain.MustDate("2026-11-25"), Amount: 10000, ResponsibleUserID: "userA",
	})
	nov := domain.MustMonth("2026-11")
	vs := expenseViews(data, data.Transactions, nov, jan)
	ws := withdrawalViews(data, data.Transactions)

	// saques também por data
	assert.Equal(t, []string{"iptu-nov", "luz", "gas", "sofa", "streaming", "internet", "saque-nov", "farmacia"},
		billKeys(domain.BillsToPay("userA", dec, today, vs, ws)))
	assert.Equal(t, []string{"iptu-nov", "saque-nov"},
		billKeys(domain.BillsToPay("userA", nov, today, vs, ws)))
	assert.Equal(t, []string{"aluguel", "sofa-4", "streaming", "internet"},
		billKeys(domain.BillsToPay("userA", jan, today, vs, ws)))
}

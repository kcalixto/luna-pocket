package domain_test

import (
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

func TestWithdrawalView(t *testing.T) {
	data := loadSeed(t)
	ws := withdrawalViews(data, data.Transactions)

	farmacia := withdrawalByID(t, ws, "farmacia")
	assert.Equal(t, int64(15000), farmacia.Repaid)
	assert.Equal(t, int64(5000), farmacia.Remaining)
	assert.True(t, farmacia.Pending)

	presente := withdrawalByID(t, ws, "presente")
	assert.Equal(t, int64(0), presente.Repaid)
	assert.Equal(t, int64(30000), presente.Remaining)
}

func TestWithdrawalFullyRepaidIsNotPending(t *testing.T) {
	data := loadSeed(t)
	txs := append(data.Transactions, domain.Transaction{
		ID: "tx-farmacia-repayment-2", Kind: domain.KindRepayment, Delta: 5000,
		Date: today, UserID: "userA", WithdrawalID: "farmacia",
	})
	farmacia := withdrawalByID(t, withdrawalViews(data, txs), "farmacia")
	assert.Equal(t, int64(0), farmacia.Remaining)
	assert.False(t, farmacia.Pending)
}

func TestReversedRepaymentDoesNotCount(t *testing.T) {
	data := loadSeed(t)
	txs := append(data.Transactions, domain.Transaction{
		ID: "tx-estorno", Kind: domain.KindReversal, Delta: -15000,
		Date: today, WithdrawalID: "farmacia", ReversesID: "tx-farmacia-repayment-1",
	})
	farmacia := withdrawalByID(t, withdrawalViews(data, txs), "farmacia")
	assert.Equal(t, int64(20000), farmacia.Remaining)
}

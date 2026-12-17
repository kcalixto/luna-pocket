package domain_test

import (
	"fmt"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

func seqIDs() domain.IDFunc {
	n := 0
	return func() string {
		n++
		return fmt.Sprintf("novo-%d", n)
	}
}

func TestReserve(t *testing.T) {
	data := loadSeed(t)
	vs := expenseViews(data, data.Transactions, dec, dec)
	base := domain.Balance(domain.NewLedger(data.Transactions))

	tx, err := domain.Reserve(byKey(t, vs, "luz"), "userA", 21000, today, seqIDs())
	require.NoError(t, err)
	assert.Equal(t, domain.Transaction{
		ID: "novo-1", Kind: domain.KindReservation, Delta: 21000, Date: today, UserID: "userA", ExpenseID: "luz",
	}, tx)

	txs := append(data.Transactions, tx)
	assert.Equal(t, base+21000, domain.Balance(domain.NewLedger(txs)))
	luz := byKey(t, expenseViews(data, txs, dec, dec), "luz")
	assert.Equal(t, domain.StatusReserved, luz.Status)

	_, err = domain.Reserve(byKey(t, vs, "gas"), "userA", 100, today, seqIDs())
	assert.ErrorIs(t, err, domain.ErrNotPending)
	_, err = domain.Reserve(byKey(t, vs, "luz"), "userA", 0, today, seqIDs())
	assert.ErrorIs(t, err, domain.ErrInvalidAmount)
	_, err = domain.Reserve(byKey(t, vs, "luz"), "userA", domain.MaxAmount+1, today, seqIDs())
	assert.ErrorIs(t, err, domain.ErrInvalidAmount, "acima do teto")
	_, err = domain.Reserve(byKey(t, vs, "luz"), "userA", domain.MaxAmount, today, seqIDs())
	assert.NoError(t, err, "o teto vale")
}

func TestPay(t *testing.T) {
	data := loadSeed(t)
	vs := expenseViews(data, data.Transactions, domain.MustMonth("2026-11"), jan)
	base := domain.Balance(domain.NewLedger(data.Transactions))

	// separou 120,00 e pagou 115,00: sobram 5,00
	tx, err := domain.Pay(byKey(t, vs, "internet"), 11500, today, seqIDs())
	require.NoError(t, err)
	assert.Equal(t, int64(-11500), tx.Delta)
	assert.Equal(t, domain.KindPayment, tx.Kind)

	txs := append(data.Transactions, tx)
	assert.Equal(t, base-11500, domain.Balance(domain.NewLedger(txs)))
	after := expenseViews(data, txs, domain.MustMonth("2026-11"), jan)
	assert.Equal(t, int64(3740+500), domain.Composition(after, withdrawalViews(data, txs)).PaidLeftovers)

	// pagar mais do que separou é permitido
	_, err = domain.Pay(byKey(t, vs, "gas"), 999999, today, seqIDs())
	assert.NoError(t, err)

	_, err = domain.Pay(byKey(t, vs, "luz"), 100, today, seqIDs())
	assert.ErrorIs(t, err, domain.ErrNotReserved)
	_, err = domain.Pay(byKey(t, vs, "gas"), -1, today, seqIDs())
	assert.ErrorIs(t, err, domain.ErrInvalidAmount)
	_, err = domain.Pay(byKey(t, vs, "gas"), domain.MaxAmount+1, today, seqIDs())
	assert.ErrorIs(t, err, domain.ErrInvalidAmount, "acima do teto")
}

func TestUndoGoesBackOneStep(t *testing.T) {
	data := loadSeed(t)
	ids := seqIDs()
	txs := data.Transactions

	// paga → separada → pendente, um passo por vez
	tx, err := domain.Undo(byKey(t, expenseViews(data, txs, dec, dec), "aluguel"), today, ids)
	require.NoError(t, err)
	assert.Equal(t, domain.Transaction{
		ID: "novo-1", Kind: domain.KindReversal, Delta: 240000, Date: today, ExpenseID: "aluguel", ReversesID: "tx-aluguel-payment",
	}, tx)
	txs = append(txs, tx)
	assert.Equal(t, domain.StatusReserved, byKey(t, expenseViews(data, txs, dec, dec), "aluguel").Status)

	tx, err = domain.Undo(byKey(t, expenseViews(data, txs, dec, dec), "aluguel"), today, ids)
	require.NoError(t, err)
	txs = append(txs, tx)
	assert.Equal(t, domain.StatusPending, byKey(t, expenseViews(data, txs, dec, dec), "aluguel").Status)

	_, err = domain.Undo(byKey(t, expenseViews(data, txs, dec, dec), "aluguel"), today, ids)
	assert.ErrorIs(t, err, domain.ErrNothingToUndo)
}

func TestUndoReservationReturnsToResponsible(t *testing.T) {
	data := loadSeed(t)
	tx, err := domain.Undo(byKey(t, expenseViews(data, data.Transactions, dec, dec), "gas"), today, seqIDs())
	require.NoError(t, err)
	gas := byKey(t, expenseViews(data, append(data.Transactions, tx), dec, dec), "gas")
	assert.Equal(t, domain.StatusPending, gas.Status)
	assert.Equal(t, "userB", gas.EffectiveUserID)
}

func TestRepay(t *testing.T) {
	data := loadSeed(t)
	ws := withdrawalViews(data, data.Transactions)
	base := domain.Balance(domain.NewLedger(data.Transactions))

	tx, err := domain.Repay(withdrawalByID(t, ws, "farmacia"), 2500, today, seqIDs())
	require.NoError(t, err)
	assert.Equal(t, domain.Transaction{
		ID: "novo-1", Kind: domain.KindRepayment, Delta: 2500, Date: today, UserID: "userA", WithdrawalID: "farmacia",
	}, tx)
	txs := append(data.Transactions, tx)
	assert.Equal(t, int64(2500), withdrawalByID(t, withdrawalViews(data, txs), "farmacia").Remaining)
	assert.Equal(t, base+2500, domain.Balance(domain.NewLedger(txs)))

	_, err = domain.Repay(withdrawalByID(t, ws, "farmacia"), 6000, today, seqIDs())
	assert.ErrorIs(t, err, domain.ErrExceedsRemaining)
	_, err = domain.Repay(withdrawalByID(t, ws, "farmacia"), 0, today, seqIDs())
	assert.ErrorIs(t, err, domain.ErrInvalidAmount)
}

func TestWithdraw(t *testing.T) {
	w := domain.Withdrawal{ID: "w", Date: today, Amount: 10000, ResponsibleUserID: "userB"}
	tx, err := domain.Withdraw(w, seqIDs())
	require.NoError(t, err)
	assert.Equal(t, domain.Transaction{
		ID: "novo-1", Kind: domain.KindWithdrawal, Delta: -10000, Date: today, UserID: "userB", WithdrawalID: "w",
	}, tx)

	w.Amount = 0
	_, err = domain.Withdraw(w, seqIDs())
	assert.ErrorIs(t, err, domain.ErrInvalidAmount)
}

func TestDeleteExpenseReversesActiveMovements(t *testing.T) {
	data := loadSeed(t)
	vs := expenseViews(data, data.Transactions, dec, dec)
	base := domain.Balance(domain.NewLedger(data.Transactions))

	// paga: estorna pagamento e separação; o saldo não muda (separou e pagou 2.400)
	txs := domain.DeleteExpense(byKey(t, vs, "aluguel"), today, seqIDs())
	assert.Len(t, txs, 2)
	assert.Equal(t, base, domain.Balance(domain.NewLedger(append(data.Transactions, txs...))))

	// separada: o dinheiro sai do reservado
	txs = domain.DeleteExpense(byKey(t, vs, "gas"), today, seqIDs())
	assert.Len(t, txs, 1)
	assert.Equal(t, base-13000, domain.Balance(domain.NewLedger(append(data.Transactions, txs...))))

	// pendente: nada a estornar
	assert.Empty(t, domain.DeleteExpense(byKey(t, vs, "luz"), today, seqIDs()))
}

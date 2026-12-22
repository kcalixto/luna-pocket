package domain_test

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

func farmacia(t *testing.T, txs []domain.Transaction) domain.WithdrawalView {
	t.Helper()
	data := loadSeed(t)
	if txs == nil {
		txs = data.Transactions
	}
	return withdrawalByID(t, withdrawalViews(data, txs), "farmacia")
}

func TestWithdrawalViewMovements(t *testing.T) {
	v := farmacia(t, nil)
	assert.Equal(t, "tx-farmacia-withdrawal", v.TxID)
	assert.Equal(t, int64(20000), v.TxAmount)
	assert.Equal(t, []domain.Repayment{{TxID: "tx-farmacia-repayment-1", Amount: 15000, Date: domain.MustDate("2026-12-09")}}, v.Repayments)
	assert.Equal(t, 2, v.NextRepayment)
}

func TestPlanWithdrawal(t *testing.T) {
	in := domain.NewWithdrawal{Date: today, Name: "  Farmácia  ", Description: "  remédios do mês  ", CategoryID: "saude", Amount: 20000, ResponsibleUserID: "userA"}
	w, tx, err := domain.PlanWithdrawal(in, 0, seqIDs())
	require.NoError(t, err)
	assert.Equal(t, domain.Withdrawal{ID: "novo-1", Date: today, Name: "Farmácia", Description: "remédios do mês", CategoryID: "saude", Amount: 20000, ResponsibleUserID: "userA"}, w)
	assert.Equal(t, domain.Transaction{ID: "novo-2", Kind: domain.KindWithdrawal, Delta: -20000, Date: today, UserID: "userA", WithdrawalID: "novo-1"}, tx)

	cases := map[string]struct {
		mut  func(*domain.NewWithdrawal)
		want error
	}{
		"valor zero":      {func(n *domain.NewWithdrawal) { n.Amount = 0 }, domain.ErrInvalidAmount},
		"valor acima":     {func(n *domain.NewWithdrawal) { n.Amount = domain.MaxAmount + 1 }, domain.ErrInvalidAmount},
		"sem data":        {func(n *domain.NewWithdrawal) { n.Date = domain.Date{} }, domain.ErrInvalidDate},
		"sem nome":        {func(n *domain.NewWithdrawal) { n.Name = "   " }, domain.ErrInvalidName},
		"nome longo":      {func(n *domain.NewWithdrawal) { n.Name = strings.Repeat("a", 61) }, domain.ErrInvalidName},
		"descrição longa": {func(n *domain.NewWithdrawal) { n.Description = strings.Repeat("a", 201) }, domain.ErrInvalidDescription},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			bad := in
			c.mut(&bad)
			_, _, err := domain.PlanWithdrawal(bad, 0, seqIDs())
			assert.ErrorIs(t, err, c.want)
		})
	}
}

func TestRepay(t *testing.T) {
	data := loadSeed(t)
	base := domain.Balance(domain.NewLedger(data.Transactions))
	tx, err := domain.Repay(farmacia(t, nil), 2500, today)
	require.NoError(t, err)
	assert.Equal(t, domain.Transaction{
		ID: "rep#farmacia#2", Kind: domain.KindRepayment, Delta: 2500, Date: today, UserID: "userA", WithdrawalID: "farmacia",
	}, tx)
	txs := append(data.Transactions, tx)
	assert.Equal(t, int64(2500), farmacia(t, txs).Remaining)
	assert.Equal(t, base+2500, domain.Balance(domain.NewLedger(txs)), "R$ 862,40")
	assert.Equal(t, int64(86240), domain.Balance(domain.NewLedger(txs)))

	_, err = domain.Repay(farmacia(t, nil), 6000, today)
	assert.ErrorIs(t, err, domain.ErrExceedsRemaining)
	_, err = domain.Repay(farmacia(t, nil), 0, today)
	assert.ErrorIs(t, err, domain.ErrInvalidAmount)
}

// o n conta também as desfeitas: o ID nunca se repete
func TestRepayAfterUndoGetsANewID(t *testing.T) {
	data := loadSeed(t)
	r2, err := domain.Repay(farmacia(t, nil), 2500, today)
	require.NoError(t, err)
	txs := append(append([]domain.Transaction{}, data.Transactions...), r2)
	undo, err := domain.UndoRepayment(farmacia(t, txs), today)
	require.NoError(t, err)
	txs = append(txs, undo)
	r3, err := domain.Repay(farmacia(t, txs), 1000, today)
	require.NoError(t, err)
	assert.Equal(t, "rep#farmacia#3", r3.ID)
}

func TestUndoRepayment(t *testing.T) {
	data := loadSeed(t)
	r2, err := domain.Repay(farmacia(t, nil), 2500, today)
	require.NoError(t, err)
	txs := append(append([]domain.Transaction{}, data.Transactions...), r2)

	undo, err := domain.UndoRepayment(farmacia(t, txs), today)
	require.NoError(t, err)
	assert.Equal(t, domain.Transaction{
		ID: "rev#rep#farmacia#2", Kind: domain.KindReversal, Delta: -2500, Date: today, WithdrawalID: "farmacia", ReversesID: "rep#farmacia#2",
	}, undo)
	txs = append(txs, undo)
	assert.Equal(t, int64(5000), farmacia(t, txs).Remaining)
	assert.Equal(t, int64(83740), domain.Balance(domain.NewLedger(txs)))

	// a seguinte é a do seed; depois dela, nada
	undo2, err := domain.UndoRepayment(farmacia(t, txs), today)
	require.NoError(t, err)
	assert.Equal(t, "tx-farmacia-repayment-1", undo2.ReversesID)
	txs = append(txs, undo2)
	_, err = domain.UndoRepayment(farmacia(t, txs), today)
	assert.ErrorIs(t, err, domain.ErrNothingToUndo)
}

// no mesmo dia, a de n maior é a mais recente (o ID aleatório não ordena)
func TestUndoRepaymentSameDayTakesTheHigherN(t *testing.T) {
	w := domain.Withdrawal{ID: "w", Date: today, Description: "x", Amount: 10000, ResponsibleUserID: "userA"}
	txs := []domain.Transaction{
		{ID: "rep#w#10", Kind: domain.KindRepayment, Delta: 100, Date: today, WithdrawalID: "w"},
		{ID: "rep#w#9", Kind: domain.KindRepayment, Delta: 200, Date: today, WithdrawalID: "w"},
	}
	v := domain.ViewWithdrawal(w, domain.NewLedger(txs))
	assert.Equal(t, "rep#w#9", v.Repayments[0].TxID)
	assert.Equal(t, 11, v.NextRepayment)
	undo, err := domain.UndoRepayment(v, today)
	require.NoError(t, err)
	assert.Equal(t, "rep#w#10", undo.ReversesID)
}

func TestPlanEditWithdrawal(t *testing.T) {
	data := loadSeed(t)
	v := farmacia(t, nil)
	edit := domain.WithdrawalEdit{Date: v.Date, Name: "Remédio", Description: "", CategoryID: "saude", Amount: 20000}

	w, txs, err := domain.PlanEditWithdrawal(v, edit, 0, today, seqIDs())
	require.NoError(t, err)
	assert.Empty(t, txs, "sem mudar o valor, nada no saldo")
	assert.Equal(t, "Remédio", w.Name)
	assert.Empty(t, w.Description, "a descrição é opcional")
	assert.Equal(t, "userA", w.ResponsibleUserID)

	edit.Amount = 30000
	w, txs, err = domain.PlanEditWithdrawal(v, edit, 0, today, seqIDs())
	require.NoError(t, err)
	assert.Equal(t, []domain.Transaction{
		{ID: "rev#tx-farmacia-withdrawal", Kind: domain.KindReversal, Delta: 20000, Date: today, WithdrawalID: "farmacia", ReversesID: "tx-farmacia-withdrawal"},
		{ID: "novo-1", Kind: domain.KindWithdrawal, Delta: -30000, Date: today, UserID: "userA", WithdrawalID: "farmacia"},
	}, txs)
	all := append(append([]domain.Transaction{}, data.Transactions...), txs...)
	assert.Equal(t, int64(73740), domain.Balance(domain.NewLedger(all)), "R$ 737,40")
	after := domain.ViewWithdrawal(w, domain.NewLedger(all))
	assert.Equal(t, int64(15000), after.Remaining)
	assert.Equal(t, "novo-1", after.TxID, "a transação nova é a ativa")

	edit.Amount = 10000
	_, _, err = domain.PlanEditWithdrawal(v, edit, 0, today, seqIDs())
	assert.ErrorIs(t, err, domain.ErrBelowRepaid)
	edit.Amount, edit.Name = 20000, ""
	_, _, err = domain.PlanEditWithdrawal(v, edit, 0, today, seqIDs())
	assert.ErrorIs(t, err, domain.ErrInvalidName)
	edit.Name, edit.Description = "Remédio", strings.Repeat("a", 201)
	_, _, err = domain.PlanEditWithdrawal(v, edit, 0, today, seqIDs())
	assert.ErrorIs(t, err, domain.ErrInvalidDescription)
}

func TestPlanDeleteWithdrawal(t *testing.T) {
	data := loadSeed(t)
	w, txs := domain.PlanDeleteWithdrawal(farmacia(t, nil), today)
	assert.True(t, w.Deleted)
	assert.Equal(t, []domain.Transaction{
		{ID: "rev#tx-farmacia-withdrawal", Kind: domain.KindReversal, Delta: 20000, Date: today, WithdrawalID: "farmacia", ReversesID: "tx-farmacia-withdrawal"},
		{ID: "rev#tx-farmacia-repayment-1", Kind: domain.KindReversal, Delta: -15000, Date: today, WithdrawalID: "farmacia", ReversesID: "tx-farmacia-repayment-1"},
	}, txs)
	all := append(append([]domain.Transaction{}, data.Transactions...), txs...)
	assert.Equal(t, int64(88740), domain.Balance(domain.NewLedger(all)), "sobe o que faltava: R$ 887,40")
}

func TestUsageIgnoresDeletedWithdrawals(t *testing.T) {
	refs := domain.CategoryRefs{Withdrawals: []domain.Withdrawal{
		{ID: "a", CategoryID: "saude"}, {ID: "b", CategoryID: "saude", Deleted: true},
	}}
	assert.Equal(t, 1, refs.Usage("saude"))
	moved, err := refs.Move("saude", "outros")
	require.NoError(t, err)
	assert.Len(t, moved.Withdrawals, 2, "o mover leva os excluídos")
}

package domain_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

// sobras do seed: R$ 37,40 (feature 20)
func seedLeftovers(t *testing.T) (expenses []domain.ExpenseView, ws []domain.WithdrawalView) {
	t.Helper()
	data := loadSeed(t)
	return expenseViews(data, data.Transactions, domain.MustMonth("2026-11"), jan), withdrawalViews(data, data.Transactions)
}

func leftoverIn(amount int64) domain.NewWithdrawal {
	return domain.NewWithdrawal{Date: today, Name: "Pizza", CategoryID: "lazer", Amount: amount, ResponsibleUserID: "userA", FromLeftovers: true}
}

func TestAvailableLeftovers(t *testing.T) {
	vs, ws := seedLeftovers(t)
	assert.Equal(t, int64(3740), domain.AvailableLeftovers(vs, ws))
}

func TestLeftoverWithdrawal(t *testing.T) {
	data := loadSeed(t)
	vs, ws := seedLeftovers(t)

	w, tx, err := domain.PlanWithdrawal(leftoverIn(2000), domain.AvailableLeftovers(vs, ws), seqIDs())
	require.NoError(t, err)
	assert.True(t, w.FromLeftovers)
	assert.Equal(t, domain.Transaction{ID: "novo-2", Kind: domain.KindWithdrawal, Delta: -2000, Date: today, UserID: "userA", WithdrawalID: "novo-1"}, tx)

	txs := append(append([]domain.Transaction{}, data.Transactions...), tx)
	l := domain.NewLedger(txs)
	v := domain.ViewWithdrawal(w, l)
	assert.Equal(t, int64(0), v.Remaining, "não há o que devolver")
	assert.False(t, v.Pending, "fora de Contas a pagar")
	assert.Equal(t, int64(2000), v.TxAmount)

	c := domain.Composition(vs, append(ws, v))
	assert.Equal(t, domain.BalanceComposition{ReservedAwaiting: 115000, WithdrawalsToRepay: 35000, PaidLeftovers: 1740}, c)
	assert.Equal(t, int64(81740), domain.Balance(l), "R$ 817,40")
	assert.Equal(t, domain.Balance(l), c.Total(), "as três linhas somam o saldo")
	assert.Equal(t, int64(1740), domain.AvailableLeftovers(vs, append(ws, v)))

	// excluir devolve às sobras
	_, rev := domain.PlanDeleteWithdrawal(v, today)
	l2 := domain.NewLedger(append(txs, rev...))
	gone := domain.ViewWithdrawal(w, l2)
	assert.Equal(t, int64(0), gone.TxAmount, "sem transação ativa")
	assert.Equal(t, int64(3740), domain.AvailableLeftovers(vs, append(ws, gone)))
	assert.Equal(t, int64(83740), domain.Balance(l2))
}

func TestLeftoverLimit(t *testing.T) {
	cases := map[string]struct {
		amount, available int64
		want              error
	}{
		"exato":              {3740, 3740, nil},
		"um centavo acima":   {3741, 3740, domain.ErrExceedsLeftovers},
		"sem sobras":         {1, 0, domain.ErrExceedsLeftovers},
		"sobras negativas":   {1, -500, domain.ErrExceedsLeftovers},
		"inválido vem antes": {0, 3740, domain.ErrInvalidAmount},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			_, _, err := domain.PlanWithdrawal(leftoverIn(c.amount), c.available, seqIDs())
			if c.want == nil {
				assert.NoError(t, err)
			} else {
				assert.ErrorIs(t, err, c.want)
			}
		})
	}
	// o saque normal não olha as sobras
	normal := leftoverIn(50000)
	normal.FromLeftovers = false
	_, _, err := domain.PlanWithdrawal(normal, 0, seqIDs())
	assert.NoError(t, err)
}

func TestEditLeftoverWithdrawal(t *testing.T) {
	w, tx, err := domain.PlanWithdrawal(leftoverIn(2000), 3740, seqIDs())
	require.NoError(t, err)
	v := domain.ViewWithdrawal(w, domain.NewLedger([]domain.Transaction{tx}))
	edit := domain.WithdrawalEdit{Date: today, Name: "Pizza", CategoryID: "lazer", Amount: 3740}

	// o limite é o disponível (R$ 17,40) mais o valor atual (R$ 20,00)
	got, txs, err := domain.PlanEditWithdrawal(v, edit, 1740, today, seqIDs())
	require.NoError(t, err)
	assert.True(t, got.FromLeftovers, "a marca não muda")
	assert.Len(t, txs, 2)
	edit.Amount = 3741
	_, _, err = domain.PlanEditWithdrawal(v, edit, 1740, today, seqIDs())
	assert.ErrorIs(t, err, domain.ErrExceedsLeftovers)
	// sem mudar o valor, não confere (as sobras podem ter ficado negativas depois)
	edit.Amount, edit.Name = 2000, "Pizza grande"
	_, _, err = domain.PlanEditWithdrawal(v, edit, -9000, today, seqIDs())
	assert.NoError(t, err)
	// diminuir só devolve às sobras: vale mesmo com elas negativas
	edit.Amount = 1000
	_, txs, err = domain.PlanEditWithdrawal(v, edit, -5000, today, seqIDs())
	require.NoError(t, err)
	assert.Len(t, txs, 2)
}

func TestRepayLeftoverWithdrawal(t *testing.T) {
	w, tx, err := domain.PlanWithdrawal(leftoverIn(2000), 3740, seqIDs())
	require.NoError(t, err)
	v := domain.ViewWithdrawal(w, domain.NewLedger([]domain.Transaction{tx}))
	_, err = domain.Repay(v, 100, today)
	assert.ErrorIs(t, err, domain.ErrNotRepayable)
}

package ledger_test

import (
	"context"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/ledger"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

// Feature 20: saque sem devolução, das sobras de contas pagas (R$ 37,40 no seed).
func pizza(amount int64) domain.NewWithdrawal {
	return domain.NewWithdrawal{Date: domain.MustDate("2026-12-16"), Name: "Pizza", CategoryID: "saude", Amount: amount, ResponsibleUserID: "userA", FromLeftovers: true}
}

func leftoversOf(t *testing.T, svc *ledger.Service) int64 {
	t.Helper()
	n, err := svc.Leftovers(context.Background())
	require.NoError(t, err)
	return n
}

func TestLeftovers(t *testing.T) {
	svc, _ := setup(t)
	assert.Equal(t, int64(3740), leftoversOf(t, svc))
}

func TestCreateLeftoverWithdrawal(t *testing.T) {
	svc, f := setup(t)
	ctx := context.Background()
	v, err := svc.CreateWithdrawal(ctx, pizza(2000))
	require.NoError(t, err)
	assert.True(t, v.FromLeftovers)
	assert.Zero(t, v.Remaining)
	assert.Equal(t, int64(81740), balanceOf(t, svc), "R$ 817,40")
	assert.Equal(t, int64(1740), leftoversOf(t, svc))

	require.NotNil(t, f.commits[0].ExpectBalance, "o saldo lido vai na condição")
	assert.Equal(t, int64(83740), *f.commits[0].ExpectBalance)

	mv, err := svc.Month(ctx, dec)
	require.NoError(t, err)
	assert.Equal(t, domain.BalanceComposition{ReservedAwaiting: 115000, WithdrawalsToRepay: 35000, PaidLeftovers: 1740}, mv.Composition)
	assert.Equal(t, mv.Balance, mv.Composition.Total())
	_, wds := billsOf(t, svc, "userA", dec)
	for _, w := range wds {
		assert.NotEqual(t, v.ID, w.ID, "fora de Contas a pagar")
	}

	// excluir devolve às sobras
	require.NoError(t, svc.DeleteWithdrawal(ctx, "userA", v.ID))
	assert.Equal(t, int64(3740), leftoversOf(t, svc))
	assert.Equal(t, int64(83740), balanceOf(t, svc))
}

func TestCreateLeftoverWithdrawalLimit(t *testing.T) {
	svc, f := setup(t)
	ctx := context.Background()
	_, err := svc.CreateWithdrawal(ctx, pizza(3741))
	assert.ErrorIs(t, err, domain.ErrExceedsLeftovers)
	assert.Empty(t, f.commits)
	_, err = svc.CreateWithdrawal(ctx, pizza(3740))
	require.NoError(t, err)
	assert.Zero(t, leftoversOf(t, svc))
	_, err = svc.CreateWithdrawal(ctx, pizza(1))
	assert.ErrorIs(t, err, domain.ErrExceedsLeftovers)
}

// Dois saques sem devolução ao mesmo tempo: o saldo muda no meio e o
// segundo conflita em vez de passar o limite.
func TestLeftoverWithdrawalRace(t *testing.T) {
	svc, f := setup(t)
	f.beforeCommit = func() {
		f.beforeCommit = nil
		f.txs["outra"] = domain.Transaction{ID: "outra", Kind: domain.KindWithdrawal, Delta: -3000, Date: domain.MustDate("2026-12-16")}
		f.order = append(f.order, "outra")
		f.balance -= 3000
	}
	_, err := svc.CreateWithdrawal(context.Background(), pizza(3000))
	assert.ErrorIs(t, err, store.ErrConflict)
}

func TestNormalWithdrawalHasNoBalanceCondition(t *testing.T) {
	svc, f := setup(t)
	in := pizza(50000)
	in.FromLeftovers = false
	_, err := svc.CreateWithdrawal(context.Background(), in)
	require.NoError(t, err)
	assert.Nil(t, f.commits[0].ExpectBalance)
	_, err = svc.EditWithdrawal(context.Background(), "userA", "farmacia", domain.WithdrawalEdit{Date: domain.MustDate("2026-12-02"), Name: "Farmácia", CategoryID: "saude", Amount: 25000})
	require.NoError(t, err)
	assert.Nil(t, f.commits[1].ExpectBalance)
}

func TestEditLeftoverWithdrawal(t *testing.T) {
	svc, f := setup(t)
	ctx := context.Background()
	v, err := svc.CreateWithdrawal(ctx, pizza(2000))
	require.NoError(t, err)
	edit := domain.WithdrawalEdit{Date: v.Date, Name: "Pizza", CategoryID: "saude", Amount: 3741}
	_, err = svc.EditWithdrawal(ctx, "userA", v.ID, edit)
	assert.ErrorIs(t, err, domain.ErrExceedsLeftovers)
	edit.Amount = 3740
	got, err := svc.EditWithdrawal(ctx, "userA", v.ID, edit)
	require.NoError(t, err)
	assert.True(t, got.FromLeftovers)
	assert.Equal(t, int64(80000), balanceOf(t, svc), "andou só a diferença")
	last := f.commits[len(f.commits)-1]
	require.NotNil(t, last.ExpectBalance)
	assert.Equal(t, int64(81740), *last.ExpectBalance)

	// só o nome: sem transação, sem condição
	edit.Name = "Pizza grande"
	_, err = svc.EditWithdrawal(ctx, "userA", v.ID, edit)
	require.NoError(t, err)
	assert.Nil(t, f.commits[len(f.commits)-1].ExpectBalance)
}

func TestRepayLeftoverWithdrawal(t *testing.T) {
	svc, _ := setup(t)
	v, err := svc.CreateWithdrawal(context.Background(), pizza(2000))
	require.NoError(t, err)
	_, err = svc.Repay(context.Background(), "userA", v.ID, 100)
	assert.ErrorIs(t, err, domain.ErrNotRepayable)
}

func TestHistoryMarksLeftoverWithdrawal(t *testing.T) {
	svc, _ := setup(t)
	v, err := svc.CreateWithdrawal(context.Background(), pizza(2000))
	require.NoError(t, err)
	p, err := svc.History(context.Background(), ledger.HistoryFilter{}, "", 100)
	require.NoError(t, err)
	for _, it := range p.Items {
		if it.WithdrawalID == v.ID {
			assert.True(t, it.FromLeftovers)
		} else if it.WithdrawalID != "" {
			assert.False(t, it.FromLeftovers)
		}
	}
	assert.True(t, p.Withdrawals[v.ID].FromLeftovers)
}

// O saldo da condição é lido antes das transações: se fosse depois, um
// movimento entre as duas leituras passaria sem a condição pegar (ADR 0007).
func TestLeftoverReadsBalanceBeforeTransactions(t *testing.T) {
	svc, f := setup(t)
	ctx := context.Background()
	f.calls = nil
	v, err := svc.CreateWithdrawal(ctx, pizza(2000))
	require.NoError(t, err)
	require.Equal(t, []string{"balance", "transactions"}, f.calls[:2], "criar")
	f.calls = nil
	_, err = svc.EditWithdrawal(ctx, "userA", v.ID, domain.WithdrawalEdit{Date: v.Date, Name: "Pizza", CategoryID: "saude", Amount: 1000})
	require.NoError(t, err)
	require.Equal(t, []string{"balance", "transactions"}, f.calls[:2], "editar")
	assert.Nil(t, f.commits[len(f.commits)-1].ExpectBalance, "diminuir não leva condição")
}

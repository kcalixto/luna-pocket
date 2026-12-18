package ledger_test

import (
	"context"
	"sync"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/ledger"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

func billsOf(t *testing.T, svc *ledger.Service, user string, m domain.Month) (expenses int, withdrawals []domain.WithdrawalView) {
	t.Helper()
	bills, err := svc.Bills(context.Background(), user, m)
	require.NoError(t, err)
	for _, b := range bills {
		if b.Withdrawal != nil {
			withdrawals = append(withdrawals, *b.Withdrawal)
		} else {
			expenses++
		}
	}
	return expenses, withdrawals
}

func toRepay(t *testing.T, svc *ledger.Service) int64 {
	t.Helper()
	mv, err := svc.Month(context.Background(), dec)
	require.NoError(t, err)
	return mv.Composition.WithdrawalsToRepay
}

func TestBillsHaveTheWithdrawalLast(t *testing.T) {
	svc, _ := setup(t)
	n, wds := billsOf(t, svc, "userA", dec)
	assert.Equal(t, 5, n)
	require.Len(t, wds, 1)
	assert.Equal(t, "farmacia", wds[0].ID)
	assert.Equal(t, int64(15000), wds[0].Repaid)
	assert.Equal(t, int64(5000), wds[0].Remaining)
}

func TestCreateWithdrawal(t *testing.T) {
	svc, f := setup(t)
	ctx := context.Background()
	v, err := svc.CreateWithdrawal(ctx, domain.NewWithdrawal{
		Date: domain.MustDate("2026-12-16"), Description: "Mercado", CategoryID: "saude", Amount: 20000, ResponsibleUserID: "userA",
	})
	require.NoError(t, err)
	assert.Equal(t, int64(20000), v.Remaining)
	assert.Equal(t, int64(63740), balanceOf(t, svc), "R$ 637,40")
	assert.Equal(t, int64(55000), toRepay(t, svc))
	c := f.commits[0]
	require.Len(t, c.Categories, 1, "a categoria vai travada")
	require.Len(t, c.Withdrawals, 1)
	assert.Zero(t, c.Withdrawals[0].Version)
	require.Len(t, c.Transactions, 1)
	_, wds := billsOf(t, svc, "userA", dec)
	assert.Len(t, wds, 2)
}

func TestCreateWithdrawalRejects(t *testing.T) {
	ok := domain.NewWithdrawal{Date: domain.MustDate("2026-12-16"), Description: "x", CategoryID: "saude", Amount: 100, ResponsibleUserID: "userA"}
	cases := map[string]struct {
		mut  func(*domain.NewWithdrawal)
		want error
	}{
		"responsável": {func(n *domain.NewWithdrawal) { n.ResponsibleUserID = "z" }, ledger.ErrInvalidResponsible},
		"categoria":   {func(n *domain.NewWithdrawal) { n.CategoryID = "nada" }, ledger.ErrInvalidCategory},
		"valor":       {func(n *domain.NewWithdrawal) { n.Amount = 0 }, domain.ErrInvalidAmount},
		"descrição":   {func(n *domain.NewWithdrawal) { n.Description = "" }, domain.ErrInvalidWithdrawalDescription},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			svc, f := setup(t)
			in := ok
			c.mut(&in)
			_, err := svc.CreateWithdrawal(context.Background(), in)
			assert.ErrorIs(t, err, c.want)
			assert.Empty(t, f.commits)
		})
	}
}

func TestRepayWithdrawal(t *testing.T) {
	svc, f := setup(t)
	ctx := context.Background()
	v, err := svc.Repay(ctx, "userA", "farmacia", 2500)
	require.NoError(t, err)
	assert.Equal(t, int64(2500), v.Remaining)
	assert.Equal(t, int64(86240), balanceOf(t, svc))
	require.Len(t, f.commits[0].Withdrawals, 1)
	assert.Equal(t, 1, f.commits[0].Withdrawals[0].Version, "o saque vai com a versão lida")
	assert.Equal(t, "rep#farmacia#2", f.commits[0].Transactions[0].ID)

	_, err = svc.Repay(ctx, "userA", "farmacia", 6000)
	assert.ErrorIs(t, err, domain.ErrExceedsRemaining)

	v, err = svc.Repay(ctx, "userA", "farmacia", 2500)
	require.NoError(t, err)
	assert.False(t, v.Pending)
	assert.Equal(t, int64(88740), balanceOf(t, svc))
	_, wds := billsOf(t, svc, "userA", dec)
	assert.Empty(t, wds, "some da lista quando falta = 0")
}

func TestUndoRepayment(t *testing.T) {
	svc, _ := setup(t)
	ctx := context.Background()
	_, err := svc.Repay(ctx, "userA", "farmacia", 2500)
	require.NoError(t, err)
	v, err := svc.UndoRepayment(ctx, "userA", "farmacia")
	require.NoError(t, err)
	assert.Equal(t, int64(5000), v.Remaining)
	assert.Equal(t, int64(83740), balanceOf(t, svc))

	_, err = svc.UndoRepayment(ctx, "userA", "farmacia") // a do seed
	require.NoError(t, err)
	_, err = svc.UndoRepayment(ctx, "userA", "farmacia")
	assert.ErrorIs(t, err, domain.ErrNothingToUndo)
}

func TestRepayTwiceInParallelConflicts(t *testing.T) {
	svc, f := setup(t)
	ctx := context.Background()
	f.gate = &sync.WaitGroup{}
	f.gate.Add(2)
	errs := make([]error, 2)
	var wg sync.WaitGroup
	for i := range errs {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, errs[i] = svc.Repay(ctx, "userA", "farmacia", 5000)
		}()
	}
	wg.Wait()
	failed := 0
	for _, err := range errs {
		if err != nil {
			failed++
			assert.ErrorIs(t, err, store.ErrConflict)
		}
	}
	assert.Equal(t, 1, failed)
	assert.Equal(t, int64(88740), balanceOf(t, svc), "devolveu uma vez só")
}

func TestEditWithdrawal(t *testing.T) {
	svc, f := setup(t)
	ctx := context.Background()
	edit := domain.WithdrawalEdit{Date: domain.MustDate("2026-12-02"), Description: "Remédio", CategoryID: "saude", Amount: 20000}
	v, err := svc.EditWithdrawal(ctx, "userA", "farmacia", edit)
	require.NoError(t, err)
	assert.Equal(t, "Remédio", v.Description)
	assert.Empty(t, f.commits[0].Transactions, "sem mudar o valor, nada no saldo")
	require.Len(t, f.commits[0].Categories, 1)

	edit.Amount = 30000
	v, err = svc.EditWithdrawal(ctx, "userA", "farmacia", edit)
	require.NoError(t, err)
	assert.Equal(t, int64(15000), v.Remaining)
	assert.Equal(t, int64(73740), balanceOf(t, svc))
	assert.Equal(t, 2, f.commits[1].Withdrawals[0].Version, "a versão gravada pela edição anterior")

	edit.Amount = 10000
	_, err = svc.EditWithdrawal(ctx, "userA", "farmacia", edit)
	assert.ErrorIs(t, err, domain.ErrBelowRepaid)
	edit.Amount, edit.CategoryID = 30000, "nada"
	_, err = svc.EditWithdrawal(ctx, "userA", "farmacia", edit)
	assert.ErrorIs(t, err, ledger.ErrInvalidCategory)
}

func TestDeleteWithdrawal(t *testing.T) {
	svc, f := setup(t)
	ctx := context.Background()
	require.NoError(t, svc.DeleteWithdrawal(ctx, "userA", "farmacia"))
	assert.Equal(t, int64(88740), balanceOf(t, svc))
	assert.True(t, f.commits[0].Withdrawals[0].Withdrawal.Deleted)
	_, wds := billsOf(t, svc, "userA", dec)
	assert.Empty(t, wds)
	mv, err := svc.Month(ctx, dec)
	require.NoError(t, err)
	for _, w := range mv.Withdrawals {
		assert.NotEqual(t, "farmacia", w.ID)
	}
	assert.Equal(t, int64(30000), mv.Composition.WithdrawalsToRepay)

	assert.ErrorIs(t, svc.DeleteWithdrawal(ctx, "userA", "farmacia"), ledger.ErrNotFound)
	_, err = svc.Repay(ctx, "userA", "farmacia", 100)
	assert.ErrorIs(t, err, ledger.ErrNotFound)
}

func TestWithdrawalOfTheOtherPersonIsReadOnly(t *testing.T) {
	ctx := context.Background()
	cases := map[string]func(*ledger.Service) error{
		"restituir": func(s *ledger.Service) error { _, err := s.Repay(ctx, "userA", "presente", 100); return err },
		"desfazer":  func(s *ledger.Service) error { _, err := s.UndoRepayment(ctx, "userA", "presente"); return err },
		"editar": func(s *ledger.Service) error {
			_, err := s.EditWithdrawal(ctx, "userA", "presente", domain.WithdrawalEdit{Date: domain.MustDate("2026-12-06"), Description: "x", CategoryID: "presentes", Amount: 100})
			return err
		},
		"excluir": func(s *ledger.Service) error { return s.DeleteWithdrawal(ctx, "userA", "presente") },
	}
	for name, do := range cases {
		t.Run(name, func(t *testing.T) {
			svc, f := setup(t)
			assert.ErrorIs(t, do(svc), ledger.ErrNotResponsible)
			assert.Empty(t, f.commits)
		})
	}
}

func TestWithdrawalActionsNotFound(t *testing.T) {
	svc, _ := setup(t)
	_, err := svc.Repay(context.Background(), "userA", "luz", 100)
	assert.ErrorIs(t, err, ledger.ErrNotFound, "uma despesa não é saque")
}

// D3: pendente de novembro aparece em dezembro (mês atual), não em janeiro
func TestOldPendingWithdrawalShowsInTheCurrentMonth(t *testing.T) {
	svc, _ := setup(t)
	_, err := svc.CreateWithdrawal(context.Background(), domain.NewWithdrawal{
		Date: domain.MustDate("2026-11-20"), Description: "Velho", CategoryID: "saude", Amount: 1000, ResponsibleUserID: "userA",
	})
	require.NoError(t, err)
	_, wds := billsOf(t, svc, "userA", dec)
	assert.Len(t, wds, 2)
	_, wds = billsOf(t, svc, "userA", jan)
	assert.Empty(t, wds)
}

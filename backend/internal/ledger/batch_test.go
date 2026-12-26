package ledger_test

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/ledger"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

func item(id string, amount int64) ledger.BatchItem {
	return ledger.BatchItem{ID: id, Amount: amount}
}

func statusOf(t *testing.T, svc *ledger.Service, id string) domain.ExpenseView {
	t.Helper()
	m, err := svc.Month(context.Background(), dec)
	require.NoError(t, err)
	for _, v := range m.Expenses {
		if v.ID == id {
			return v
		}
	}
	require.Fail(t, "despesa fora do mês", id)
	return domain.ExpenseView{}
}

// Os três lotes da home de UserA (critério de aceite da 25), cada um numa
// escrita só.
func TestReserveManyInOneCommit(t *testing.T) {
	svc, f := setup(t)
	n, err := svc.ReserveMany(context.Background(), "userB", []ledger.BatchItem{
		item("luz", 21000), item("sofa", 45000), item("streaming@2026-12-18", 5590),
	})
	require.NoError(t, err)
	assert.Equal(t, 3, n)

	require.Len(t, f.commits, 1)
	c := f.commits[0]
	require.Len(t, c.Entries, 3)
	assert.Equal(t, 1, c.Entries[0].Version, "a registrada vai com a versão lida")
	assert.Equal(t, 0, c.Entries[2].Version, "a fantasma é gravada agora")
	assert.Equal(t, "occ#streaming@2026-12-18", c.Entries[2].Entry.ID)
	require.Len(t, c.Recurring, 1, "o modelo da fantasma vai travado")
	require.Len(t, c.Transactions, 3)
	ids := map[string]bool{}
	for _, tx := range c.Transactions {
		assert.Equal(t, domain.KindReservation, tx.Kind)
		assert.Equal(t, "userB", tx.UserID)
		assert.Equal(t, agora, tx.CreatedAt)
		ids[tx.ID] = true
	}
	assert.Len(t, ids, 3)

	assert.Equal(t, int64(155330), balanceOf(t, svc), "R$ 1.553,30")
	for _, id := range []string{"luz", "sofa", "occ#streaming@2026-12-18"} {
		v := statusOf(t, svc, id)
		assert.Equal(t, domain.StatusReserved, v.Status, id)
		assert.Equal(t, "userB", v.EffectiveUserID, "quem separou vale para todas: "+id)
	}
}

func TestPayManyInOneCommit(t *testing.T) {
	svc, f := setup(t)
	n, err := svc.PayMany(context.Background(), []ledger.BatchItem{item("gas", 13000), item("internet", 12000)})
	require.NoError(t, err)
	assert.Equal(t, 2, n)
	require.Len(t, f.commits, 1)
	assert.Len(t, f.commits[0].Transactions, 2)
	assert.Equal(t, int64(58740), balanceOf(t, svc), "R$ 587,40")
	assert.Equal(t, domain.StatusPaid, statusOf(t, svc, "gas").Status)
	assert.Equal(t, domain.StatusPaid, statusOf(t, svc, "internet").Status)
}

func TestRepayManyInOneCommit(t *testing.T) {
	svc, f := setup(t)
	ctx := context.Background()
	outro, err := svc.CreateWithdrawal(ctx, domain.NewWithdrawal{
		Date: domain.MustDate("2026-12-16"), Name: "Feira", CategoryID: "saude", Amount: 3000, ResponsibleUserID: "userA",
	})
	require.NoError(t, err)
	assert.Equal(t, int64(80740), balanceOf(t, svc))

	n, err := svc.RepayMany(ctx, "userA", []ledger.BatchItem{item("farmacia", 5000), item(outro.ID, 3000)})
	require.NoError(t, err)
	assert.Equal(t, 2, n)
	require.Len(t, f.commits, 2)
	c := f.commits[1]
	require.Len(t, c.Withdrawals, 2)
	assert.Equal(t, 1, c.Withdrawals[0].Version, "o saque vai com a versão lida")
	require.Len(t, c.Transactions, 2)
	assert.Equal(t, "rep#farmacia#2", c.Transactions[0].ID)
	assert.Equal(t, "rep#"+outro.ID+"#1", c.Transactions[1].ID)
	assert.Equal(t, int64(88740), balanceOf(t, svc), "R$ 887,40")
	_, wds := billsOf(t, svc, "userA", dec)
	assert.Empty(t, wds)
}

// Duas ocorrências da mesma fixa no lote: o modelo é travado uma vez só (a
// TransactWriteItems recusa o mesmo item duas vezes).
func TestReserveManyLocksTheTemplateOnce(t *testing.T) {
	svc, f := setup(t)
	n, err := svc.ReserveMany(context.Background(), "userA", []ledger.BatchItem{
		item("streaming@2026-12-18", 5590), item("streaming@2027-01-18", 5590),
	})
	require.NoError(t, err)
	assert.Equal(t, 2, n)
	require.Len(t, f.commits, 1)
	assert.Len(t, f.commits[0].Recurring, 1)
	assert.Len(t, f.commits[0].Entries, 2)
}

// Tudo ou nada: qualquer conta recusada recusa o lote, e nada é gravado.
func TestBatchIsAllOrNothing(t *testing.T) {
	ctx := context.Background()
	reserve := func(items ...ledger.BatchItem) func(*ledger.Service) error {
		return func(s *ledger.Service) error { _, err := s.ReserveMany(ctx, "userA", items); return err }
	}
	pay := func(items ...ledger.BatchItem) func(*ledger.Service) error {
		return func(s *ledger.Service) error { _, err := s.PayMany(ctx, items); return err }
	}
	repay := func(items ...ledger.BatchItem) func(*ledger.Service) error {
		return func(s *ledger.Service) error { _, err := s.RepayMany(ctx, "userA", items); return err }
	}
	var many []ledger.BatchItem
	for i := range ledger.MaxBatch + 1 {
		many = append(many, item(fmt.Sprintf("conta-%d", i), 100))
	}
	cases := map[string]struct {
		do   func(*ledger.Service) error
		want error
	}{
		"separar uma já separada":      {reserve(item("luz", 21000), item("gas", 13000)), domain.ErrNotPending},
		"separar uma que não existe":   {reserve(item("luz", 21000), item("nada", 100)), ledger.ErrNotFound},
		"separar por zero":             {reserve(item("luz", 21000), item("sofa", 0)), domain.ErrInvalidAmount},
		"pagar uma pendente":           {pay(item("gas", 13000), item("luz", 21000)), domain.ErrNotReserved},
		"restituir o saque da outra":   {repay(item("farmacia", 5000), item("presente", 30000)), ledger.ErrNotResponsible},
		"restituir acima do que falta": {repay(item("farmacia", 5001)), domain.ErrExceedsRemaining},
		"restituir um que não existe":  {repay(item("farmacia", 5000), item("luz", 100)), ledger.ErrNotFound},
		"separar sem nenhuma":          {reserve(), ledger.ErrInvalidBatch},
		"pagar sem nenhuma":            {pay(), ledger.ErrInvalidBatch},
		"restituir sem nenhum":         {repay(), ledger.ErrInvalidBatch},
		"separar acima do limite":      {reserve(many...), ledger.ErrInvalidBatch},
		"pagar acima do limite":        {pay(many...), ledger.ErrInvalidBatch},
		"restituir acima do limite":    {repay(many...), ledger.ErrInvalidBatch},
		"separar a mesma duas vezes":   {reserve(item("luz", 21000), item("luz", 21000)), ledger.ErrInvalidBatch},
		"pagar a mesma duas vezes":     {pay(item("gas", 13000), item("gas", 13000)), ledger.ErrInvalidBatch},
		"restituir o mesmo duas vezes": {repay(item("farmacia", 2500), item("farmacia", 2500)), ledger.ErrInvalidBatch},
		"separar a mesma fantasma 2x":  {reserve(item("streaming@2026-12-18", 5590), item("streaming@2026-12-18", 5590)), ledger.ErrInvalidBatch},
	}
	for name, c := range cases {
		t.Run(name, func(t *testing.T) {
			svc, f := setup(t)
			assert.ErrorIs(t, c.do(svc), c.want)
			assert.Empty(t, f.commits)
			assert.Equal(t, int64(83740), balanceOf(t, svc))
		})
	}
}

func TestReserveManyRejectsUnknownUser(t *testing.T) {
	svc, f := setup(t)
	_, err := svc.ReserveMany(context.Background(), "userC", []ledger.BatchItem{item("luz", 21000)})
	assert.ErrorIs(t, err, ledger.ErrInvalidUser)
	assert.Empty(t, f.commits)
}

// O ID de fantasma e o da ocorrência já gravada são a mesma conta: a
// repetição é conferida depois de achar a despesa.
func TestBatchSeesTheGhostAndTheRegisteredAsTheSame(t *testing.T) {
	svc, f := setup(t)
	ctx := context.Background()
	_, err := svc.Reserve(ctx, "streaming@2026-12-18", "userA", 5590)
	require.NoError(t, err)

	_, err = svc.PayMany(ctx, []ledger.BatchItem{item("streaming@2026-12-18", 5590), item("occ#streaming@2026-12-18", 5590)})
	assert.ErrorIs(t, err, ledger.ErrInvalidBatch)
	assert.Len(t, f.commits, 1, "só a separação de antes")
}

// Dois lotes ao mesmo tempo com uma conta em comum: um grava inteiro, o outro
// conflita inteiro.
func TestBatchesInParallelConflict(t *testing.T) {
	svc, f := setup(t)
	ctx := context.Background()
	f.gate = &sync.WaitGroup{}
	f.gate.Add(2)

	lotes := [][]ledger.BatchItem{
		{item("luz", 21000), item("sofa", 45000)},
		{item("agua", 9500), item("luz", 21000)},
	}
	errs := make([]error, len(lotes))
	var wg sync.WaitGroup
	for i, l := range lotes {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, errs[i] = svc.ReserveMany(ctx, "userA", l)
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
	require.Len(t, f.commits, 1)
	assert.Len(t, f.commits[0].Transactions, 2)
}

// O saque sem devolução não se restitui (feature 20): no lote, derruba os outros.
func TestRepayManyRejectsFromLeftovers(t *testing.T) {
	svc, f := setup(t)
	ctx := context.Background()
	pizza, err := svc.CreateWithdrawal(ctx, domain.NewWithdrawal{
		Date: domain.MustDate("2026-12-16"), Name: "Pizza", CategoryID: "saude", Amount: 2000, ResponsibleUserID: "userA", FromLeftovers: true,
	})
	require.NoError(t, err)
	_, err = svc.RepayMany(ctx, "userA", []ledger.BatchItem{item("farmacia", 5000), item(pizza.ID, 100)})
	assert.ErrorIs(t, err, domain.ErrNotRepayable)
	assert.Len(t, f.commits, 1, "só o saque de antes")
}

// O pior lote: MaxBatch fantasmas, cada uma com o seu modelo a travar. Tem de
// caber nos 100 itens da TransactWriteItems, com o saldo.
func TestFullBatchFitsInOneTransaction(t *testing.T) {
	svc, f := setup(t)
	ctx := context.Background()
	for i := range ledger.MaxBatch {
		_, err := svc.CreateExpense(ctx, domain.NewExpense{
			Date: domain.MustDate("2026-12-20"), Name: fmt.Sprintf("Fixa %d", i), CategoryID: "contas", Amount: 100,
			ResponsibleUserID: "userA", Frequency: domain.FrequencyFixed,
		})
		require.NoError(t, err)
	}
	m, err := svc.Month(ctx, dec)
	require.NoError(t, err)
	var items []ledger.BatchItem
	for _, v := range m.Expenses {
		if strings.HasPrefix(v.Name, "Fixa ") {
			items = append(items, item(v.ID, 100))
		}
	}
	require.Len(t, items, ledger.MaxBatch)

	n, err := svc.ReserveMany(ctx, "userA", items)
	require.NoError(t, err)
	assert.Equal(t, ledger.MaxBatch, n)
	c := f.commits[len(f.commits)-1]
	assert.Len(t, c.Recurring, ledger.MaxBatch)
	assert.LessOrEqual(t, len(c.Entries)+len(c.Recurring)+len(c.Transactions)+1, 100)
}

package ledger_test

import (
	"context"
	"fmt"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/ledger"
	"github.com/kcalixto/luna-pocket/backend/internal/seed"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

var dec = domain.MustMonth("2026-12")

func setup(t *testing.T) (*ledger.Service, *fakeStore) {
	t.Helper()
	data, err := seed.LoadFile("../../../docs/handoff/mock/seed.json")
	require.NoError(t, err)
	f := newFake(data)
	var n atomic.Int64
	svc := ledger.New(f, ledger.Options{
		Users: []string{"userA", "userB"},
		// 16/12 às 23h em São Paulo (já 17/12 em UTC)
		Now:   func() time.Time { return time.Date(2026, 12, 17, 2, 0, 0, 0, time.UTC) },
		NewID: func() string { return fmt.Sprintf("novo-%d", n.Add(1)) },
	})
	return svc, f
}

func key(v domain.ExpenseView) string {
	if v.IsGhost() {
		return v.RecurringID
	}
	return v.ID
}

func TestMonthOnSeed(t *testing.T) {
	svc, _ := setup(t)
	m, err := svc.Month(context.Background(), dec)
	require.NoError(t, err)

	assert.Equal(t, "2026-12-16", m.Today.String())
	assert.Equal(t, int64(83740), m.Balance)
	assert.Equal(t, domain.BalanceComposition{ReservedAwaiting: 115000, WithdrawalsToRepay: 35000, PaidLeftovers: 3740}, m.Composition)
	assert.Equal(t, map[string]int64{"userA": 25000, "userB": 90000}, m.ReservedByUser)

	var keys []string
	var total int64
	for _, v := range m.Expenses {
		keys = append(keys, key(v))
		total += v.EffectiveAmount
	}
	assert.Len(t, m.Expenses, 10, keys)
	assert.Equal(t, int64(512990), total) // total de despesas da Gestão

	var incomes int64
	for _, e := range m.Incomes {
		incomes += e.Amount
	}
	assert.Equal(t, int64(1250000), incomes)

	var sacado int64
	for _, w := range m.Withdrawals {
		sacado += w.Amount
	}
	assert.Equal(t, int64(50000), sacado)
}

func TestBillsOnSeed(t *testing.T) {
	svc, _ := setup(t)
	bills, err := svc.Bills(context.Background(), "userA", dec)
	require.NoError(t, err)
	var keys []string
	for _, b := range bills {
		if b.Expense != nil {
			keys = append(keys, key(*b.Expense))
		} else {
			keys = append(keys, b.Withdrawal.ID)
		}
	}
	assert.Equal(t, []string{"luz", "gas", "sofa", "streaming", "internet", "farmacia"}, keys)
}

// A home da outra pessoa (feature 12): a lista de UserB, lida por quem quer
// que esteja logado; um id que não é de um dos dois é recusado.
func TestBillsOfTheOtherPerson(t *testing.T) {
	svc, _ := setup(t)
	bills, err := svc.Bills(context.Background(), "userB", dec)
	require.NoError(t, err)
	var keys []string
	for _, b := range bills {
		if b.Expense != nil {
			keys = append(keys, key(*b.Expense))
		} else {
			keys = append(keys, b.Withdrawal.ID)
		}
	}
	assert.Equal(t, []string{"agua", "pet", "mercado", "presente"}, keys)

	_, err = svc.Bills(context.Background(), "fulano", dec)
	assert.ErrorIs(t, err, ledger.ErrInvalidUser)
}

// A Gestão (feature 13): as contas dos dois.
func TestBillsOfEveryone(t *testing.T) {
	svc, _ := setup(t)
	bills, err := svc.Bills(context.Background(), domain.AllUsers, dec)
	require.NoError(t, err)
	var keys []string
	for _, b := range bills {
		if b.Expense != nil {
			keys = append(keys, key(*b.Expense))
		} else {
			keys = append(keys, b.Withdrawal.ID)
		}
	}
	assert.Equal(t, []string{"luz", "gas", "sofa", "streaming", "internet", "agua", "pet", "mercado", "farmacia", "presente"}, keys)
}

func TestReserveGhostMaterializesInSameCommit(t *testing.T) {
	svc, f := setup(t)
	v, err := svc.Reserve(context.Background(), "streaming@2026-12-18", "userA", 5590)
	require.NoError(t, err)

	assert.Equal(t, "occ#streaming@2026-12-18", v.ID)
	assert.Equal(t, domain.StatusReserved, v.Status)
	require.Len(t, f.commits, 1)
	c := f.commits[0]
	require.Len(t, c.Entries, 1)
	assert.Equal(t, 0, c.Entries[0].Version) // materialização: item novo
	assert.Equal(t, "occ#streaming@2026-12-18", c.Entries[0].Entry.ID)
	assert.False(t, c.Entries[0].Entry.IsGhost())
	require.Len(t, c.Transactions, 1)
	assert.Equal(t, domain.Transaction{
		ID: "novo-1", Kind: domain.KindReservation, Delta: 5590, Date: domain.MustDate("2026-12-16"),
		UserID: "userA", ExpenseID: "occ#streaming@2026-12-18", CreatedAt: agora,
	}, c.Transactions[0])

	m, err := svc.Month(context.Background(), dec)
	require.NoError(t, err)
	assert.Equal(t, int64(83740+5590), m.Balance)
	assert.Equal(t, m.Balance, m.Composition.Total())
	assert.Len(t, m.Expenses, 10) // a fantasma foi substituída, não duplicada
}

func TestReserveRegisteredLocksVersion(t *testing.T) {
	svc, f := setup(t)
	v, err := svc.Reserve(context.Background(), "luz", "userA", 21000)
	require.NoError(t, err)
	assert.Equal(t, domain.StatusReserved, v.Status)
	assert.Equal(t, 1, f.commits[0].Entries[0].Version) // relida na versão 1
}

func TestPayAndUndo(t *testing.T) {
	svc, f := setup(t)
	ctx := context.Background()

	v, err := svc.Pay(ctx, "internet", 11500)
	require.NoError(t, err)
	assert.Equal(t, domain.StatusPaid, v.Status)

	v, err = svc.Undo(ctx, "internet")
	require.NoError(t, err)
	assert.Equal(t, domain.StatusReserved, v.Status)
	rev := f.commits[1].Transactions[0]
	assert.Equal(t, "rev#"+rev.ReversesID, rev.ID)
	assert.Equal(t, int64(11500), rev.Delta)

	m, err := svc.Month(ctx, dec)
	require.NoError(t, err)
	assert.Equal(t, int64(83740), m.Balance)
}

func TestUndoTwiceInParallelConflicts(t *testing.T) {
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
			_, errs[i] = svc.Undo(ctx, "aluguel")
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
	require.Len(t, f.commits, 1) // um estorno só
	m, err := svc.Month(ctx, dec)
	require.NoError(t, err)
	assert.Equal(t, int64(83740+240000), m.Balance)
}

// Duas separações da mesma fantasma ao mesmo tempo: as duas escritas criam
// o item (versão 0), e só o ID determinístico occ#... faz uma delas falhar.
func TestReserveGhostTwiceInParallelConflicts(t *testing.T) {
	svc, f := setup(t)
	ctx := context.Background()
	f.gate = &sync.WaitGroup{}
	f.gate.Add(2)

	errs := make([]error, 2)
	var wg sync.WaitGroup
	for i, user := range []string{"userA", "userB"} {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, errs[i] = svc.Reserve(ctx, "streaming@2026-12-18", user, 5590)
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
	assert.Equal(t, 0, f.commits[0].Entries[0].Version)
}

func TestUndoLocksVersionAndUsesDeterministicReversalID(t *testing.T) {
	svc, f := setup(t)
	_, err := svc.Undo(context.Background(), "aluguel")
	require.NoError(t, err)
	c := f.commits[0]
	require.Len(t, c.Entries, 1)
	assert.Equal(t, "aluguel", c.Entries[0].Entry.ID)
	assert.Equal(t, 1, c.Entries[0].Version)
	assert.Equal(t, "rev#tx-aluguel-payment", c.Transactions[0].ID)
}

func TestErrors(t *testing.T) {
	svc, _ := setup(t)
	ctx := context.Background()
	_, err := svc.Reserve(ctx, "nao-existe", "userA", 100)
	assert.ErrorIs(t, err, ledger.ErrNotFound)
	_, err = svc.Reserve(ctx, "streaming@2026-12-19", "userA", 100) // data fora da regra
	assert.ErrorIs(t, err, ledger.ErrNotFound)
	_, err = svc.Pay(ctx, "luz", 100) // pendente
	assert.ErrorIs(t, err, domain.ErrNotReserved)
	_, err = svc.Undo(ctx, "streaming@2026-12-18") // fantasma é sempre pendente
	assert.ErrorIs(t, err, domain.ErrNothingToUndo)
}

// Os números de 07-aceite.md (Regras) pela porta do serviço.
func TestAcceptanceReservePayUndo(t *testing.T) {
	svc, _ := setup(t)
	ctx := context.Background()
	balance := func() int64 {
		t.Helper()
		b, err := svc.Balance(ctx)
		require.NoError(t, err)
		return b
	}
	assert.Equal(t, int64(83740), balance())

	// separar a Luz por 210,00 leva a 1.047,40; desfazer volta a 837,40
	v, err := svc.Reserve(ctx, "luz", "userA", 21000)
	require.NoError(t, err)
	assert.Equal(t, int64(104740), balance())
	assert.Equal(t, "userA", v.EffectiveUserID)
	v, err = svc.Undo(ctx, "luz")
	require.NoError(t, err)
	assert.Equal(t, domain.StatusPending, v.Status)
	assert.Equal(t, int64(83740), balance())
	_, err = svc.Undo(ctx, "luz")
	assert.ErrorIs(t, err, domain.ErrNothingToUndo, "pendente não tem desfazer")

	// pagar a Internet por 115,00 (separada 120,00) deixa 5,00 de sobra
	v, err = svc.Pay(ctx, "internet", 11500)
	require.NoError(t, err)
	assert.Equal(t, domain.StatusPaid, v.Status)
	require.NotNil(t, v.Payment)
	assert.Equal(t, int64(11500), v.Payment.Amount)
	m, err := svc.Month(ctx, dec)
	require.NoError(t, err)
	assert.Equal(t, int64(3740+500), m.Composition.PaidLeftovers)

	// desfazer um passo por vez: paga → separada → pendente
	v, err = svc.Undo(ctx, "internet")
	require.NoError(t, err)
	assert.Equal(t, domain.StatusReserved, v.Status)
	v, err = svc.Undo(ctx, "internet")
	require.NoError(t, err)
	assert.Equal(t, domain.StatusPending, v.Status)
	assert.Equal(t, int64(83740-12000), balance())

	// o Gás é de UserB e foi separado por UserA; pagar mais que o separado vale
	v, err = svc.Pay(ctx, "gas", 15000)
	require.NoError(t, err)
	assert.Equal(t, domain.StatusPaid, v.Status)
	assert.Equal(t, "userA", v.EffectiveUserID)
}

// O outro já separou a fantasma (gravada como occ#): agir pelo ID antigo acha
// a registrada e responde com o estado dela, não "não encontrada".
func TestGhostIDFindsTheRegisteredOccurrence(t *testing.T) {
	svc, _ := setup(t)
	ctx := context.Background()
	_, err := svc.Reserve(ctx, "streaming@2026-12-18", "userB", 5590)
	require.NoError(t, err)

	_, err = svc.Reserve(ctx, "streaming@2026-12-18", "userA", 5590)
	assert.ErrorIs(t, err, domain.ErrNotPending)

	v, err := svc.Pay(ctx, "streaming@2026-12-18", 5590)
	require.NoError(t, err)
	assert.Equal(t, "occ#streaming@2026-12-18", v.ID)
	assert.Equal(t, domain.StatusPaid, v.Status)
}

func TestReserveRejectsUnknownUser(t *testing.T) {
	svc, f := setup(t)
	_, err := svc.Reserve(context.Background(), "luz", "userC", 21000)
	assert.ErrorIs(t, err, ledger.ErrInvalidUser)
	assert.Empty(t, f.commits)
}

func TestBalance(t *testing.T) {
	svc, _ := setup(t)
	b, err := svc.Balance(context.Background())
	require.NoError(t, err)
	assert.Equal(t, int64(83740), b)
}

func newExpense() domain.NewExpense {
	return domain.NewExpense{
		Frequency: domain.FrequencySingle, Amount: 12000, Date: domain.MustDate("2026-12-20"),
		Name: "Mercado", CategoryID: "mercado", ResponsibleUserID: "userB",
	}
}

func TestCreateExpenseSingle(t *testing.T) {
	svc, f := setup(t)
	n, err := svc.CreateExpense(context.Background(), newExpense())
	require.NoError(t, err)
	assert.Equal(t, 1, n)
	require.Len(t, f.commits, 1)
	c := f.commits[0]
	assert.Empty(t, c.Transactions, "lançar não mexe no saldo")
	assert.Empty(t, c.Recurring)
	require.Len(t, c.Entries, 1)
	w := c.Entries[0]
	assert.Equal(t, store.KindExpense, w.Kind)
	assert.Equal(t, 0, w.Version, "criação: attribute_not_exists")
	assert.Equal(t, "Mercado", w.Entry.Name)
	assert.Equal(t, domain.MustDate("2026-12-16"), w.Entry.CreatedAt, "o hoje de São Paulo")
	// a categoria vai junto com a versão lida: uma exclusão no meio conflita
	require.Len(t, c.Categories, 1)
	assert.Equal(t, "mercado", c.Categories[0].Category.ID)
	assert.Equal(t, 1, c.Categories[0].Version)
	assert.False(t, c.Categories[0].Category.Deleted)

	// aparece nas contas a pagar de quem é responsável
	bills, err := svc.Bills(context.Background(), "userB", dec)
	require.NoError(t, err)
	var names []string
	for _, b := range bills {
		if b.Expense != nil {
			names = append(names, b.Expense.Name)
		}
	}
	assert.Contains(t, names, "Mercado")
}

func TestCreateExpenseFixedWritesOnlyTheModel(t *testing.T) {
	svc, f := setup(t)
	in := newExpense()
	in.Frequency = domain.FrequencyFixed
	n, err := svc.CreateExpense(context.Background(), in)
	require.NoError(t, err)
	assert.Equal(t, 1, n)
	c := f.commits[0]
	assert.Empty(t, c.Entries)
	assert.Empty(t, c.Transactions)
	require.Len(t, c.Recurring, 1)
	assert.Equal(t, store.KindExpense, c.Recurring[0].Kind)
	assert.Equal(t, 0, c.Recurring[0].Version)

	// a fantasma de janeiro existe sem nada gravado
	m, err := svc.Month(context.Background(), domain.MustMonth("2027-01"))
	require.NoError(t, err)
	var ghost bool
	for _, v := range m.Expenses {
		if v.Name == "Mercado" && v.IsGhost() && v.Date.String() == "2027-01-20" {
			ghost = true
		}
	}
	assert.True(t, ghost)
}

func TestCreateExpenseInstallmentInOneCommit(t *testing.T) {
	svc, f := setup(t)
	in := newExpense()
	in.Frequency = domain.FrequencyInstallment
	in.Amount = 480000
	in.Installments = 48
	n, err := svc.CreateExpense(context.Background(), in)
	require.NoError(t, err)
	assert.Equal(t, 48, n)
	require.Len(t, f.commits, 1)
	assert.Len(t, f.commits[0].Entries, 48)
	assert.Empty(t, f.commits[0].Transactions)
}

func TestCreateExpenseRejects(t *testing.T) {
	data, err := seed.LoadFile("../../../docs/handoff/mock/seed.json")
	require.NoError(t, err)
	tests := []struct {
		name   string
		change func(*domain.NewExpense)
		want   error
	}{
		{"categoria inexistente", func(in *domain.NewExpense) { in.CategoryID = "nao-existe" }, ledger.ErrInvalidCategory},
		{"categoria vazia", func(in *domain.NewExpense) { in.CategoryID = "" }, ledger.ErrInvalidCategory},
		{"categoria excluída", func(in *domain.NewExpense) { in.CategoryID = "apagada" }, ledger.ErrInvalidCategory},
		{"responsável de fora", func(in *domain.NewExpense) { in.ResponsibleUserID = "userC" }, ledger.ErrInvalidResponsible},
		{"responsável vazio", func(in *domain.NewExpense) { in.ResponsibleUserID = "" }, ledger.ErrInvalidResponsible},
		{"regra do domínio", func(in *domain.NewExpense) { in.Amount = 0 }, domain.ErrInvalidAmount},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			svc, f := setup(t)
			f.cats = append(append([]domain.Category{}, data.Categories...), domain.Category{ID: "apagada", Name: "Apagada", Deleted: true})
			in := newExpense()
			tt.change(&in)
			_, err := svc.CreateExpense(context.Background(), in)
			assert.ErrorIs(t, err, tt.want)
			assert.Empty(t, f.commits, "nada é gravado")
		})
	}
}

func TestCreateExpenseConflictsWithCategoryDeletedMeanwhile(t *testing.T) {
	svc, f := setup(t)
	// a exclusão grava a categoria entre a leitura e o Commit da criação
	f.beforeCommit = func() {
		for i, c := range f.cats {
			if c.ID == "mercado" {
				f.cats[i].Deleted = true
				f.catVersion["mercado"] = 2
			}
		}
	}
	_, err := svc.CreateExpense(context.Background(), newExpense())
	assert.ErrorIs(t, err, store.ErrConflict)
	assert.Empty(t, f.commits)
}

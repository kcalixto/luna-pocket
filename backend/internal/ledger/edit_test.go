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

var (
	jan = domain.MustMonth("2027-01")
	feb = domain.MustMonth("2027-02")
)

// streaming devolve o valor do Streaming no mês (0 = não aparece).
func streaming(t *testing.T, svc *ledger.Service, m domain.Month) int64 {
	t.Helper()
	mv, err := svc.Month(context.Background(), m)
	require.NoError(t, err)
	var total int64
	for _, v := range mv.Expenses {
		if v.Name == "Streaming" {
			total += v.Amount
		}
	}
	return total
}

func streamingEdit(amount int64, date string) domain.ExpenseEdit {
	return domain.ExpenseEdit{
		Amount: amount, Date: domain.MustDate(date), Name: "Streaming",
		CategoryID: "lazer", ResponsibleUserID: "userA",
	}
}

// --- excluir ---

func TestDeleteStreamingThisAndFollowing(t *testing.T) {
	svc, f := setup(t)
	require.NoError(t, svc.DeleteExpense(context.Background(), "streaming@2026-12-18", domain.ScopeThisAndFollowing))

	require.Len(t, f.commits, 1)
	c := f.commits[0]
	require.Len(t, c.Recurring, 1)
	assert.Equal(t, "streaming", c.Recurring[0].Recurring.ID)
	assert.Equal(t, "2026-12-17", c.Recurring[0].Recurring.EndDate.String())
	assert.Equal(t, 1, c.Recurring[0].Version, "o modelo vai com a versão lida")
	assert.Empty(t, c.Transactions)

	// 07-aceite: dezembro e janeiro somem
	assert.Zero(t, streaming(t, svc, dec))
	assert.Zero(t, streaming(t, svc, jan))
}

func TestDeleteOnlyThisGhostWritesTheException(t *testing.T) {
	svc, f := setup(t)
	require.NoError(t, svc.DeleteExpense(context.Background(), "streaming@2026-12-18", domain.ScopeOnlyThis))

	c := f.commits[0]
	require.Len(t, c.Entries, 1)
	assert.Equal(t, "occ#streaming@2026-12-18", c.Entries[0].Entry.ID)
	assert.True(t, c.Entries[0].Entry.Deleted)
	assert.Equal(t, 0, c.Entries[0].Version, "a exceção é item novo")
	require.Len(t, c.Recurring, 1, "o modelo vai só travado")
	assert.True(t, c.Recurring[0].Recurring.EndDate.IsZero())

	assert.Zero(t, streaming(t, svc, dec))
	assert.Equal(t, int64(5590), streaming(t, svc, jan))
}

func TestDeleteReservedExpenseReversesIntoTheBalance(t *testing.T) {
	svc, f := setup(t)
	require.Equal(t, int64(83740), f.balance)
	require.NoError(t, svc.DeleteExpense(context.Background(), "gas", ""))

	assert.Equal(t, int64(70740), f.balance) // R$ 837,40 → R$ 707,40
	c := f.commits[0]
	require.Len(t, c.Entries, 1)
	assert.True(t, c.Entries[0].Entry.Deleted)
	assert.Equal(t, 1, c.Entries[0].Version)
	require.Len(t, c.Transactions, 1)
	tx := c.Transactions[0]
	assert.Equal(t, "rev#tx-gas-reservation", tx.ID, "ID determinístico: excluir duas vezes conflita")
	assert.Equal(t, int64(-13000), tx.Delta)
	assert.Equal(t, domain.KindReversal, tx.Kind)

	bills, err := svc.Bills(context.Background(), "userA", dec)
	require.NoError(t, err)
	for _, b := range bills {
		if b.Expense != nil {
			assert.NotEqual(t, "gas", b.Expense.ID)
		}
	}
}

func TestDeletePaidExpenseReversesBothMovements(t *testing.T) {
	svc, f := setup(t)
	before := f.balance
	require.NoError(t, svc.DeleteExpense(context.Background(), "luz-nov", ""))
	c := f.commits[0]
	require.Len(t, c.Transactions, 2)
	var delta int64
	for _, tx := range c.Transactions {
		delta += tx.Delta
	}
	// estorna o pago (+) e o separado (−)
	assert.Equal(t, before+delta, f.balance)
	assert.Equal(t, 20000-f.txs["tx-luz-nov-reservation"].Delta, delta)
}

func TestDeleteInstallmentsThisAndFollowing(t *testing.T) {
	svc, f := setup(t)
	require.NoError(t, svc.DeleteExpense(context.Background(), "sofa", domain.ScopeThisAndFollowing))
	var ids []string
	for _, w := range f.commits[0].Entries {
		assert.True(t, w.Entry.Deleted)
		ids = append(ids, w.Entry.ID)
	}
	assert.ElementsMatch(t, []string{"sofa", "sofa-4"}, ids)
}

func TestDeleteRejects(t *testing.T) {
	tests := []struct {
		name  string
		id    string
		scope domain.Scope
		want  error
	}{
		{"fixa sem alcance", "streaming@2026-12-18", "", domain.ErrInvalidScope},
		{"parcelada com alcance estranho", "sofa", "tudo", domain.ErrInvalidScope},
		{"não existe", "nao-existe", "", ledger.ErrNotFound},
		{"fantasma fora da regra", "streaming@2026-12-19", domain.ScopeOnlyThis, ledger.ErrNotFound},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			svc, f := setup(t)
			err := svc.DeleteExpense(context.Background(), tt.id, tt.scope)
			assert.ErrorIs(t, err, tt.want)
			assert.Empty(t, f.commits)
		})
	}
}

func TestDeleteTwiceIsNotFound(t *testing.T) {
	svc, _ := setup(t)
	require.NoError(t, svc.DeleteExpense(context.Background(), "luz", ""))
	assert.ErrorIs(t, svc.DeleteExpense(context.Background(), "luz", ""), ledger.ErrNotFound)
}

// --- editar ---

func TestEditOnlyThisGhost(t *testing.T) {
	svc, f := setup(t)
	before := f.balance
	v, err := svc.EditExpense(context.Background(), "streaming@2026-12-18", domain.ScopeOnlyThis, streamingEdit(6000, "2026-12-18"))
	require.NoError(t, err)
	assert.Equal(t, "occ#streaming@2026-12-18", v.ID)
	assert.Equal(t, int64(6000), v.Amount)
	assert.Equal(t, int64(6000), v.EffectiveAmount)

	c := f.commits[0]
	assert.Empty(t, c.Transactions, "editar não mexe no saldo")
	assert.Equal(t, before, f.balance)
	require.Len(t, c.Entries, 1)
	assert.Equal(t, 0, c.Entries[0].Version)
	require.Len(t, c.Categories, 1, "a categoria vai travada")
	assert.Equal(t, "lazer", c.Categories[0].Category.ID)

	assert.Equal(t, int64(6000), streaming(t, svc, dec))
	assert.Equal(t, int64(5590), streaming(t, svc, jan))
}

func TestEditFollowingOnTheFirstOccurrence(t *testing.T) {
	svc, f := setup(t)
	_, err := svc.EditExpense(context.Background(), "streaming@2026-12-18", domain.ScopeThisAndFollowing, streamingEdit(6000, "2026-12-18"))
	require.NoError(t, err)
	c := f.commits[0]
	require.Len(t, c.Recurring, 1)
	assert.Equal(t, 1, c.Recurring[0].Version)
	assert.Equal(t, int64(6000), streaming(t, svc, dec))
	assert.Equal(t, int64(6000), streaming(t, svc, jan))
}

func TestEditFollowingSplitsTheTemplate(t *testing.T) {
	svc, f := setup(t)
	v, err := svc.EditExpense(context.Background(), "streaming@2027-01-18", domain.ScopeThisAndFollowing, streamingEdit(6000, "2027-01-18"))
	require.NoError(t, err)
	assert.Equal(t, "novo-1@2027-01-18", v.ID)

	c := f.commits[0]
	require.Len(t, c.Recurring, 2)
	assert.Equal(t, "2027-01-17", c.Recurring[0].Recurring.EndDate.String())
	assert.Equal(t, 1, c.Recurring[0].Version)
	assert.Equal(t, 0, c.Recurring[1].Version)

	assert.Equal(t, int64(5590), streaming(t, svc, dec))
	assert.Equal(t, int64(6000), streaming(t, svc, jan))
	assert.Equal(t, int64(6000), streaming(t, svc, feb))

	// o modelo novo também se edita (a versão dele foi gravada)
	_, err = svc.EditExpense(context.Background(), "novo-1@2027-02-18", domain.ScopeOnlyThis, streamingEdit(7000, "2027-02-18"))
	require.NoError(t, err)
	assert.Equal(t, int64(7000), streaming(t, svc, feb))
}

func TestEditInstallmentsFollowing(t *testing.T) {
	svc, f := setup(t)
	in := domain.ExpenseEdit{Amount: 40000, Date: domain.MustDate("2026-12-15"), Name: "Sofá", CategoryID: "moveis", ResponsibleUserID: "userA"}
	_, err := svc.EditExpense(context.Background(), "sofa", domain.ScopeThisAndFollowing, in)
	require.NoError(t, err)
	c := f.commits[0]
	require.Len(t, c.Entries, 2)
	for _, w := range c.Entries {
		assert.Equal(t, int64(40000), w.Entry.Amount)
		assert.Equal(t, 1, w.Version)
	}
}

func TestEditFortyEightInstallmentsFitInOneCommit(t *testing.T) {
	svc, f := setup(t)
	in := newExpense()
	in.Frequency = domain.FrequencyInstallment
	in.Amount = 480000
	in.Installments = 48
	_, err := svc.CreateExpense(context.Background(), in)
	require.NoError(t, err)
	var first string
	for _, w := range f.commits[0].Entries {
		if w.Entry.Installment.N == 1 {
			first = w.Entry.ID
		}
	}
	edit := domain.ExpenseEdit{Amount: 9000, Date: in.Date, Name: "Mercado", CategoryID: "mercado", ResponsibleUserID: "userB"}
	_, err = svc.EditExpense(context.Background(), first, domain.ScopeThisAndFollowing, edit)
	require.NoError(t, err)
	c := f.commits[1]
	assert.Len(t, c.Entries, 48)
	assert.LessOrEqual(t, len(c.Entries)+len(c.Categories)+len(c.Recurring), 100)
}

func TestEditRejects(t *testing.T) {
	tests := []struct {
		name   string
		id     string
		change func(*domain.ExpenseEdit)
		want   error
	}{
		{"categoria inexistente", "luz", func(in *domain.ExpenseEdit) { in.CategoryID = "nao-existe" }, ledger.ErrInvalidCategory},
		{"responsável de fora", "luz", func(in *domain.ExpenseEdit) { in.ResponsibleUserID = "userC" }, ledger.ErrInvalidResponsible},
		{"regra do domínio", "luz", func(in *domain.ExpenseEdit) { in.Amount = 0 }, domain.ErrInvalidAmount},
		{"não existe", "nao-existe", func(*domain.ExpenseEdit) {}, ledger.ErrNotFound},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			svc, f := setup(t)
			in := domain.ExpenseEdit{Amount: 21000, Date: domain.MustDate("2026-12-10"), Name: "Luz", CategoryID: "contas", ResponsibleUserID: "userB"}
			tt.change(&in)
			_, err := svc.EditExpense(context.Background(), tt.id, "", in)
			assert.ErrorIs(t, err, tt.want)
			assert.Empty(t, f.commits)
		})
	}
}

func TestEditConflictsWhenTheTemplateChangedMeanwhile(t *testing.T) {
	svc, f := setup(t)
	f.beforeCommit = func() { f.recVersion["streaming"] = 2 }
	_, err := svc.EditExpense(context.Background(), "streaming@2027-01-18", domain.ScopeThisAndFollowing, streamingEdit(6000, "2027-01-18"))
	assert.ErrorIs(t, err, store.ErrConflict)
	assert.Empty(t, f.commits)
}

// Achado da revisão: gravar uma fantasma (separar, editar ou excluir "só esta")
// trava a versão do modelo. Um "esta e as próximas" simultâneo reponta as
// registradas; sem a trava, a gravada ficaria no modelo antigo ao lado da
// fantasma do novo (o mês duplicaria).
func TestWritingAGhostLocksTheTemplate(t *testing.T) {
	cases := map[string]func(*ledger.Service) error{
		"separar": func(s *ledger.Service) error {
			_, err := s.Reserve(context.Background(), "streaming@2027-01-18", "userA", 5590)
			return err
		},
		"editar só esta": func(s *ledger.Service) error {
			_, err := s.EditExpense(context.Background(), "streaming@2027-01-18", domain.ScopeOnlyThis, streamingEdit(6000, "2027-01-18"))
			return err
		},
		"excluir só esta": func(s *ledger.Service) error {
			return s.DeleteExpense(context.Background(), "streaming@2027-01-18", domain.ScopeOnlyThis)
		},
	}
	for name, do := range cases {
		t.Run(name, func(t *testing.T) {
			svc, f := setup(t)
			require.NoError(t, do(svc))
			require.Len(t, f.commits[0].Recurring, 1)
			w := f.commits[0].Recurring[0]
			assert.Equal(t, "streaming", w.Recurring.ID)
			assert.Equal(t, 1, w.Version)
			assert.True(t, w.Recurring.EndDate.IsZero(), "o modelo vai igual, só a versão sobe")

			// o modelo mudou entre a leitura e a gravação: conflito
			svc, f = setup(t)
			f.beforeCommit = func() { f.recVersion["streaming"] = 2 }
			assert.ErrorIs(t, do(svc), store.ErrConflict)
		})
	}
}

func TestEditFollowingKeepsTheReservationOfTheMovedOnes(t *testing.T) {
	svc, _ := setup(t)
	_, err := svc.Reserve(context.Background(), "streaming@2027-02-18", "userB", 5000)
	require.NoError(t, err)
	_, err = svc.EditExpense(context.Background(), "streaming@2027-01-18", domain.ScopeThisAndFollowing, streamingEdit(6000, "2027-01-20"))
	require.NoError(t, err)

	mv, err := svc.Month(context.Background(), feb)
	require.NoError(t, err)
	var got []domain.ExpenseView
	for _, v := range mv.Expenses {
		if v.Name == "Streaming" {
			got = append(got, v)
		}
	}
	require.Len(t, got, 1, "fevereiro aparece uma vez só")
	assert.Equal(t, "occ#streaming@2027-02-18", got[0].ID)
	assert.Equal(t, domain.StatusReserved, got[0].Status)
	assert.Equal(t, int64(5000), got[0].EffectiveAmount, "o separado continua valendo")
	assert.Equal(t, int64(6000), got[0].Amount)
	assert.Equal(t, "userB", got[0].EffectiveUserID)
	assert.Equal(t, "2027-02-20", got[0].Date.String())
}

func TestEditRejectsDeletedCategory(t *testing.T) {
	svc, f := setup(t)
	for i := range f.cats {
		if f.cats[i].ID == "lazer" {
			f.cats[i].Deleted = true
		}
	}
	_, err := svc.EditExpense(context.Background(), "streaming@2026-12-18", domain.ScopeOnlyThis, streamingEdit(6000, "2026-12-18"))
	assert.ErrorIs(t, err, ledger.ErrInvalidCategory)
	assert.Empty(t, f.commits)
}

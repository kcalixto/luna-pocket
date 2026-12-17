package category_test

import (
	"context"
	"fmt"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/category"
	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/seed"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

var ctx = context.Background()

func loadSeed(t *testing.T) seed.Data {
	t.Helper()
	data, err := seed.LoadFile("../../../docs/handoff/mock/seed.json")
	require.NoError(t, err)
	return data
}

func newService(f *fakeStore) *category.Service {
	n := 0
	return category.New(f, func() string { n++; return fmt.Sprintf("cat%d", n) })
}

func countOf(t *testing.T, vs []category.View, id string) int {
	t.Helper()
	for _, v := range vs {
		if v.ID == id {
			return v.Count
		}
	}
	t.Fatalf("categoria %q fora da lista", id)
	return 0
}

func TestListCountsAndHidesDeleted(t *testing.T) {
	d := loadSeed(t)
	f := newFake(d)
	f.cats[0].Value.Deleted = true
	refs := domain.CategoryRefs{
		Entries:     append(append([]domain.Entry{}, d.Expenses...), d.Incomes...),
		Recurring:   append(append([]domain.Recurring{}, d.ExpenseRecurring...), d.IncomeRecurring...),
		Withdrawals: d.Withdrawals,
	}

	got, err := newService(f).List(ctx)
	require.NoError(t, err)
	assert.Len(t, got, len(d.Categories)-1)
	for _, v := range got {
		assert.NotEqual(t, d.Categories[0].ID, v.ID)
		assert.Equal(t, refs.Usage(v.ID), v.Count, v.ID)
	}
	// fixado pelo seed.json: sofá (parcela 3/10) e sofa-4
	assert.Equal(t, 2, countOf(t, got, "moveis"))
}

func TestCreateValidates(t *testing.T) {
	ok := category.Input{Name: "Carro", Color: "#7C9CFF", Icon: "car"}
	tests := []struct {
		name string
		in   category.Input
		want error
	}{
		{"nome vazio", category.Input{Name: "", Color: ok.Color, Icon: ok.Icon}, category.ErrInvalidName},
		{"só espaços", category.Input{Name: "   ", Color: ok.Color, Icon: ok.Icon}, category.ErrInvalidName},
		{"nome com 41", category.Input{Name: strings.Repeat("a", 41), Color: ok.Color, Icon: ok.Icon}, category.ErrInvalidName},
		{"nome repetido em outra caixa", category.Input{Name: " móveis ", Color: ok.Color, Icon: ok.Icon}, category.ErrNameTaken},
		{"cor fora da paleta", category.Input{Name: "Carro", Color: "#000000", Icon: ok.Icon}, category.ErrInvalidColor},
		{"ícone fora da lista", category.Input{Name: "Carro", Color: ok.Color, Icon: "skull"}, category.ErrInvalidIcon},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := newFake(loadSeed(t))
			_, err := newService(f).Create(ctx, tt.in)
			require.ErrorIs(t, err, tt.want)
			assert.Empty(t, f.commits)
		})
	}
}

func TestCreateTrimsAndAllowsNameOfDeleted(t *testing.T) {
	f := newFake(loadSeed(t))
	f.cats[3].Value.Deleted = true // Móveis excluída: o nome volta a ficar livre
	got, err := newService(f).Create(ctx, category.Input{Name: "  Móveis  ", Color: "#C79BFF", Icon: "sofa"})
	require.NoError(t, err)
	assert.Equal(t, domain.Category{ID: "cat1", Name: "Móveis", Color: "#C79BFF", Icon: "sofa"}, got)
	require.Len(t, f.commits, 1)
	assert.Equal(t, []store.CategoryWrite{{Category: got}}, f.commits[0].Categories)
}

func TestUpdate(t *testing.T) {
	f := newFake(loadSeed(t))
	s := newService(f)

	got, err := s.Update(ctx, "moveis", category.Input{Name: "Casa e móveis", Color: "#7C9CFF", Icon: "house"})
	require.NoError(t, err)
	assert.Equal(t, domain.Category{ID: "moveis", Name: "Casa e móveis", Color: "#7C9CFF", Icon: "house"}, got)
	assert.Equal(t, []store.CategoryWrite{{Category: got, Version: 1}}, f.commits[0].Categories)

	// manter o próprio nome (mudando só a caixa) não é repetido
	_, err = s.Update(ctx, "moveis", category.Input{Name: "CASA E MÓVEIS", Color: "#7C9CFF", Icon: "house"})
	require.NoError(t, err)

	_, err = s.Update(ctx, "moveis", category.Input{Name: "Moradia", Color: "#7C9CFF", Icon: "house"})
	assert.ErrorIs(t, err, category.ErrNameTaken)
	_, err = s.Update(ctx, "nao-existe", category.Input{Name: "X", Color: "#7C9CFF", Icon: "house"})
	assert.ErrorIs(t, err, category.ErrNotFound)
	f.cats[0].Value.Deleted = true
	_, err = s.Update(ctx, f.cats[0].Value.ID, category.Input{Name: "X", Color: "#7C9CFF", Icon: "house"})
	assert.ErrorIs(t, err, category.ErrNotFound, "excluída não se edita")
}

// Oráculo (07-aceite.md): "Móveis" não pode ser excluída; depois de mover
// para "Moradia", pode.
func TestDeleteBlockedThenMoveThenDelete(t *testing.T) {
	f := newFake(loadSeed(t))
	s := newService(f)
	before, err := s.List(ctx)
	require.NoError(t, err)
	moveis, moradia := countOf(t, before, "moveis"), countOf(t, before, "moradia")

	err = s.Delete(ctx, "moveis")
	var inUse *category.InUseError
	require.ErrorAs(t, err, &inUse)
	assert.Equal(t, moveis, inUse.Count)
	assert.Empty(t, f.commits)

	moved, err := s.Move(ctx, "moveis", "moradia")
	require.NoError(t, err)
	assert.Equal(t, moveis, moved)
	require.NoError(t, s.Delete(ctx, "moveis"))

	after, err := s.List(ctx)
	require.NoError(t, err)
	assert.Equal(t, moradia+moveis, countOf(t, after, "moradia"))
	for _, v := range after {
		assert.NotEqual(t, "moveis", v.ID)
	}
	// exclusão lógica: o item fica, marcado
	last := f.commits[len(f.commits)-1].Categories
	require.Len(t, last, 1)
	assert.True(t, last[0].Category.Deleted)
	assert.Equal(t, "moveis", last[0].Category.ID)
}

func TestDeleteMissingIsNotFound(t *testing.T) {
	f := newFake(loadSeed(t))
	assert.ErrorIs(t, newService(f).Delete(ctx, "nao-existe"), category.ErrNotFound)
}

func TestMoveTakesDeletedEntriesAndKeepsKind(t *testing.T) {
	f := newFake(seed.Data{Categories: []domain.Category{{ID: "a", Name: "A"}, {ID: "b", Name: "B"}}})
	f.entries[store.KindExpense] = []store.Versioned[domain.Entry]{
		{Value: domain.Entry{ID: "e1", CategoryID: "a"}, Version: 2},
		{Value: domain.Entry{ID: "e2", CategoryID: "a", Deleted: true}, Version: 5},
		{Value: domain.Entry{ID: "e3", CategoryID: "b"}, Version: 1},
	}
	f.entries[store.KindIncome] = []store.Versioned[domain.Entry]{{Value: domain.Entry{ID: "i1", CategoryID: "a"}, Version: 1}}
	f.recurring[store.KindIncome] = []store.Versioned[domain.Recurring]{{Value: domain.Recurring{ID: "r1", CategoryID: "a"}, Version: 3}}
	f.wds = []store.Versioned[domain.Withdrawal]{{Value: domain.Withdrawal{ID: "w1", CategoryID: "a"}, Version: 1}}

	moved, err := newService(f).Move(ctx, "a", "b")
	require.NoError(t, err)
	assert.Equal(t, 4, moved, "conta o que a tela contava: e1, i1, r1, w1")
	require.Len(t, f.commits, 1)
	c := f.commits[0]
	assert.ElementsMatch(t, []store.EntryWrite{
		{Kind: store.KindExpense, Entry: domain.Entry{ID: "e1", CategoryID: "b"}, Version: 2},
		{Kind: store.KindExpense, Entry: domain.Entry{ID: "e2", CategoryID: "b", Deleted: true}, Version: 5},
		{Kind: store.KindIncome, Entry: domain.Entry{ID: "i1", CategoryID: "b"}, Version: 1},
	}, c.Entries)
	assert.Equal(t, []store.RecurringWrite{{Kind: store.KindIncome, Recurring: domain.Recurring{ID: "r1", CategoryID: "b"}, Version: 3}}, c.Recurring)
	assert.Equal(t, []store.WithdrawalWrite{{Withdrawal: domain.Withdrawal{ID: "w1", CategoryID: "b"}, Version: 1}}, c.Withdrawals)
	assert.Empty(t, c.Transactions, "mover não mexe em dinheiro")
}

func TestMoveSplitsIntoCommitsOfAtMost100(t *testing.T) {
	f := newFake(seed.Data{Categories: []domain.Category{{ID: "a", Name: "A"}, {ID: "b", Name: "B"}}})
	for i := range 230 {
		f.entries[store.KindExpense] = append(f.entries[store.KindExpense], store.Versioned[domain.Entry]{Value: domain.Entry{ID: fmt.Sprintf("e%03d", i), CategoryID: "a"}, Version: 1})
	}
	moved, err := newService(f).Move(ctx, "a", "b")
	require.NoError(t, err)
	assert.Equal(t, 230, moved)
	require.Len(t, f.commits, 3)
	assert.Len(t, f.commits[0].Entries, 100)
	assert.Len(t, f.commits[2].Entries, 30)
}

// Conflito no meio: o que já foi gravado fica; repetir termina o serviço
// (só pega o que ainda está na origem).
func TestMoveConflictThenRetryFinishes(t *testing.T) {
	f := newFake(seed.Data{Categories: []domain.Category{{ID: "a", Name: "A"}, {ID: "b", Name: "B"}}})
	for i := range 150 {
		f.entries[store.KindExpense] = append(f.entries[store.KindExpense], store.Versioned[domain.Entry]{Value: domain.Entry{ID: fmt.Sprintf("e%03d", i), CategoryID: "a"}, Version: 1})
	}
	f.conflictOn = 2
	s := newService(f)
	_, err := s.Move(ctx, "a", "b")
	require.ErrorIs(t, err, store.ErrConflict)

	f.conflictOn = 0
	moved, err := s.Move(ctx, "a", "b")
	require.NoError(t, err)
	assert.Equal(t, 50, moved)
	require.NoError(t, s.Delete(ctx, "a"))
}

func TestMoveErrors(t *testing.T) {
	f := newFake(loadSeed(t))
	s := newService(f)
	_, err := s.Move(ctx, "moveis", "moveis")
	assert.ErrorIs(t, err, domain.ErrSameCategory)
	_, err = s.Move(ctx, "nao-existe", "moradia")
	assert.ErrorIs(t, err, category.ErrNotFound)
	_, err = s.Move(ctx, "moveis", "nao-existe")
	assert.ErrorIs(t, err, category.ErrNotFound)
	f.cats[0].Value.Deleted = true // moradia
	_, err = s.Move(ctx, "moveis", "moradia")
	assert.ErrorIs(t, err, category.ErrNotFound, "destino excluído")
	assert.Empty(t, f.commits)
}

func TestOptionsAreTheCanonicalLists(t *testing.T) {
	o := category.Options()
	assert.Len(t, o.Colors, 10)
	assert.Contains(t, o.Icons, "sofa")
	// toda categoria do seed cabe nas listas
	for _, c := range loadSeed(t).Categories {
		assert.Contains(t, o.Colors, c.Color, c.ID)
		assert.Contains(t, o.Icons, c.Icon, c.ID)
	}
}

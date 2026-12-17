package domain_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/seed"
)

func refsOf(data seed.Data) domain.CategoryRefs {
	return domain.CategoryRefs{
		Entries:     append(append([]domain.Entry{}, data.Expenses...), data.Incomes...),
		Recurring:   append(append([]domain.Recurring{}, data.ExpenseRecurring...), data.IncomeRecurring...),
		Withdrawals: data.Withdrawals,
	}
}

// Oráculo (dominio.test.mjs, 07-aceite.md): "Móveis" não pode ser excluída;
// depois de mover para "Moradia", pode, e Moradia soma as duas.
func TestMoveCategoryOracle(t *testing.T) {
	refs := refsOf(loadSeed(t))
	moveis, moradia := refs.Usage("moveis"), refs.Usage("moradia")
	require.Positive(t, moveis)
	assert.False(t, refs.CanDelete("moveis"))

	moved, err := refs.Move("moveis", "moradia")
	require.NoError(t, err)
	after := apply(refs, moved)
	assert.True(t, after.CanDelete("moveis"))
	assert.Equal(t, moradia+moveis, after.Usage("moradia"))
}

func TestMoveCategoryToItselfIsAnError(t *testing.T) {
	_, err := refsOf(loadSeed(t)).Move("moveis", "moveis")
	assert.ErrorIs(t, err, domain.ErrSameCategory)
}

// A contagem é o que a tela mostra: registradas não excluídas (cada parcela e
// ocorrência materializada), saques e modelos fixos (1 cada). Fantasma não
// conta: é infinita e herda do modelo.
func TestCategoryUsageCounts(t *testing.T) {
	refs := domain.CategoryRefs{
		Entries: []domain.Entry{
			{ID: "a", CategoryID: "c"},
			{ID: "b", CategoryID: "c", Installment: &domain.Installment{N: 1, Of: 2}},
			{ID: "occ#r@2026-12-10", CategoryID: "c", RecurringID: "r"},
			{ID: "x", CategoryID: "c", Deleted: true},
			{ID: "y", CategoryID: "outra"},
		},
		Recurring:   []domain.Recurring{{ID: "r", CategoryID: "c"}},
		Withdrawals: []domain.Withdrawal{{ID: "s", CategoryID: "c"}},
	}
	assert.Equal(t, 5, refs.Usage("c"))
	assert.Equal(t, 1, refs.Usage("outra"))
	assert.Equal(t, 0, refs.Usage("vazia"))
}

// Achado da revisão da 09: excluir "esta e as próximas" na 1ª ocorrência
// encerra o modelo antes de ele começar; ele não tem lançamento nenhum.
func TestCategoryUsageIgnoresTemplateEndedBeforeStarting(t *testing.T) {
	refs := domain.CategoryRefs{Recurring: []domain.Recurring{
		{ID: "vazio", CategoryID: "c", StartDate: domain.MustDate("2026-12-18"), EndDate: domain.MustDate("2026-12-17")},
		{ID: "um-mes", CategoryID: "c", StartDate: domain.MustDate("2026-12-18"), EndDate: domain.MustDate("2026-12-18")},
	}}
	assert.Equal(t, 1, refs.Usage("c"))
	assert.True(t, refs.CanDelete("outra"))
}

// Mover leva tudo, inclusive os excluídos, para não sobrar referência; e só
// devolve o que mudou, já na categoria nova.
func TestMoveCategoryTakesDeletedTooAndReturnsOnlyChanged(t *testing.T) {
	refs := domain.CategoryRefs{
		Entries:     []domain.Entry{{ID: "a", CategoryID: "c"}, {ID: "x", CategoryID: "c", Deleted: true}, {ID: "y", CategoryID: "outra"}},
		Recurring:   []domain.Recurring{{ID: "r", CategoryID: "c"}},
		Withdrawals: []domain.Withdrawal{{ID: "s", CategoryID: "outra"}},
	}
	moved, err := refs.Move("c", "d")
	require.NoError(t, err)
	assert.Equal(t, []domain.Entry{{ID: "a", CategoryID: "d"}, {ID: "x", CategoryID: "d", Deleted: true}}, moved.Entries)
	assert.Equal(t, []domain.Recurring{{ID: "r", CategoryID: "d"}}, moved.Recurring)
	assert.Empty(t, moved.Withdrawals)
	assert.Equal(t, 3, moved.Len())
	assert.Equal(t, "c", refs.Entries[0].CategoryID, "não mexe no original")
}

// apply troca, pelo ID, os itens movidos (o que o store faria ao gravar).
func apply(r, changed domain.CategoryRefs) domain.CategoryRefs {
	out := domain.CategoryRefs{Recurring: r.Recurring, Withdrawals: r.Withdrawals}
	byID := map[string]domain.Entry{}
	for _, e := range changed.Entries {
		byID[e.ID] = e
	}
	for _, e := range r.Entries {
		if c, ok := byID[e.ID]; ok {
			e = c
		}
		out.Entries = append(out.Entries, e)
	}
	recByID := map[string]domain.Recurring{}
	for _, m := range changed.Recurring {
		recByID[m.ID] = m
	}
	out.Recurring = nil
	for _, m := range r.Recurring {
		if c, ok := recByID[m.ID]; ok {
			m = c
		}
		out.Recurring = append(out.Recurring, m)
	}
	wByID := map[string]domain.Withdrawal{}
	for _, w := range changed.Withdrawals {
		wByID[w.ID] = w
	}
	out.Withdrawals = nil
	for _, w := range r.Withdrawals {
		if c, ok := wByID[w.ID]; ok {
			w = c
		}
		out.Withdrawals = append(out.Withdrawals, w)
	}
	return out
}

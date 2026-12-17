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
	after := refs.Apply(moved)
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

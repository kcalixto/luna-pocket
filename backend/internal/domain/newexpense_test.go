package domain_test

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

func validNewExpense() domain.NewExpense {
	return domain.NewExpense{
		Frequency:         domain.FrequencySingle,
		Amount:            21000,
		Date:              domain.MustDate("2026-12-18"),
		Name:              "  Luz  ",
		Description:       "Conta de luz",
		CategoryID:        "casa",
		ResponsibleUserID: "userA",
	}
}

func TestPlanExpenseSingle(t *testing.T) {
	plan, err := domain.PlanExpense(validNewExpense(), today, seqIDs())
	require.NoError(t, err)
	assert.Nil(t, plan.Recurring)
	assert.Equal(t, []domain.Entry{{
		ID: "novo-1", Date: domain.MustDate("2026-12-18"), Name: "Luz", Description: "Conta de luz",
		Frequency: domain.FrequencySingle, CategoryID: "casa", Amount: 21000, ResponsibleUserID: "userA",
		CreatedAt: today,
	}}, plan.Entries)
}

func TestPlanExpenseSingleIgnoresInstallments(t *testing.T) {
	in := validNewExpense()
	in.Installments = 99
	plan, err := domain.PlanExpense(in, today, seqIDs())
	require.NoError(t, err)
	require.Len(t, plan.Entries, 1)
	assert.Nil(t, plan.Entries[0].Installment)
}

func TestPlanExpenseFixed(t *testing.T) {
	in := validNewExpense()
	in.Frequency = domain.FrequencyFixed
	plan, err := domain.PlanExpense(in, today, seqIDs())
	require.NoError(t, err)
	assert.Empty(t, plan.Entries)
	assert.Equal(t, &domain.Recurring{
		ID: "novo-1", Name: "Luz", Description: "Conta de luz", CategoryID: "casa", Amount: 21000,
		ResponsibleUserID: "userA", StartDate: domain.MustDate("2026-12-18"),
	}, plan.Recurring)
}

func TestPlanExpenseInstallmentSplitsTheTotal(t *testing.T) {
	in := validNewExpense()
	in.Frequency = domain.FrequencyInstallment
	in.Amount = 10000
	in.Installments = 3
	in.Date = domain.MustDate("2026-12-15")
	plan, err := domain.PlanExpense(in, today, seqIDs())
	require.NoError(t, err)
	assert.Nil(t, plan.Recurring)
	require.Len(t, plan.Entries, 3)

	wantAmounts := []int64{3333, 3333, 3334}
	wantDates := []string{"2026-12-15", "2027-01-15", "2027-02-15"}
	series := plan.Entries[0].SeriesID
	assert.NotEmpty(t, series)
	ids := map[string]bool{series: true}
	for i, e := range plan.Entries {
		assert.Equal(t, wantAmounts[i], e.Amount, "parcela %d", i+1)
		assert.Equal(t, wantDates[i], e.Date.String(), "parcela %d", i+1)
		assert.Equal(t, &domain.Installment{N: i + 1, Of: 3}, e.Installment)
		assert.Equal(t, series, e.SeriesID)
		assert.Equal(t, domain.FrequencyInstallment, e.Frequency)
		assert.Equal(t, "Luz", e.Name)
		assert.Equal(t, "casa", e.CategoryID)
		assert.Equal(t, "userA", e.ResponsibleUserID)
		assert.Equal(t, today, e.CreatedAt, "toda parcela nasce hoje")
		assert.False(t, ids[e.ID], "ID repetido: %s", e.ID)
		ids[e.ID] = true
	}
}

func TestPlanExpenseInstallmentAnchorsOnTheDay(t *testing.T) {
	in := validNewExpense()
	in.Frequency = domain.FrequencyInstallment
	in.Installments = 4
	in.Date = domain.MustDate("2027-01-31")
	plan, err := domain.PlanExpense(in, today, seqIDs())
	require.NoError(t, err)
	var got []string
	for _, e := range plan.Entries {
		got = append(got, e.Date.String())
	}
	assert.Equal(t, []string{"2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"}, got)
}

func TestPlanExpenseInstallmentLimits(t *testing.T) {
	for _, n := range []int{2, 48} {
		in := validNewExpense()
		in.Frequency = domain.FrequencyInstallment
		in.Amount = 100000
		in.Installments = n
		plan, err := domain.PlanExpense(in, today, seqIDs())
		require.NoError(t, err, "%d parcelas", n)
		assert.Len(t, plan.Entries, n)
	}
}

func TestPlanExpenseRejectsInvalid(t *testing.T) {
	tests := []struct {
		name   string
		change func(*domain.NewExpense)
		want   error
	}{
		{"frequência vazia", func(in *domain.NewExpense) { in.Frequency = "" }, domain.ErrInvalidFrequency},
		{"frequência desconhecida", func(in *domain.NewExpense) { in.Frequency = "weekly" }, domain.ErrInvalidFrequency},
		{"valor zero", func(in *domain.NewExpense) { in.Amount = 0 }, domain.ErrInvalidAmount},
		{"valor negativo", func(in *domain.NewExpense) { in.Amount = -1 }, domain.ErrInvalidAmount},
		{"valor acima do teto", func(in *domain.NewExpense) { in.Amount = domain.MaxAmount + 1 }, domain.ErrInvalidAmount},
		{"data vazia", func(in *domain.NewExpense) { in.Date = domain.Date{} }, domain.ErrInvalidDate},
		{"nome vazio", func(in *domain.NewExpense) { in.Name = "" }, domain.ErrInvalidName},
		{"nome só de espaços", func(in *domain.NewExpense) { in.Name = "   " }, domain.ErrInvalidName},
		{"nome longo", func(in *domain.NewExpense) { in.Name = strings.Repeat("á", 61) }, domain.ErrInvalidName},
		{"descrição longa", func(in *domain.NewExpense) { in.Description = strings.Repeat("é", 201) }, domain.ErrInvalidDescription},
		{"uma parcela", func(in *domain.NewExpense) {
			in.Frequency = domain.FrequencyInstallment
			in.Installments = 1
		}, domain.ErrInvalidInstallments},
		{"49 parcelas", func(in *domain.NewExpense) {
			in.Frequency = domain.FrequencyInstallment
			in.Installments = 49
		}, domain.ErrInvalidInstallments},
		{"parcelada sem parcelas", func(in *domain.NewExpense) { in.Frequency = domain.FrequencyInstallment }, domain.ErrInvalidInstallments},
		{"parcelada com total menor que as parcelas", func(in *domain.NewExpense) {
			in.Frequency = domain.FrequencyInstallment
			in.Amount = 2
			in.Installments = 3
		}, domain.ErrInvalidAmount},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			in := validNewExpense()
			tt.change(&in)
			_, err := domain.PlanExpense(in, today, seqIDs())
			assert.ErrorIs(t, err, tt.want)
		})
	}
}

func TestPlanExpenseAcceptsTheLimits(t *testing.T) {
	in := validNewExpense()
	in.Amount = domain.MaxAmount
	in.Name = strings.Repeat("á", 60)
	in.Description = strings.Repeat("é", 200)
	_, err := domain.PlanExpense(in, today, seqIDs())
	assert.NoError(t, err)
}

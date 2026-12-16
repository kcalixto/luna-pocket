package domain_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

func keys(es []domain.Entry) []string {
	out := make([]string, len(es))
	for i, e := range es {
		if e.IsGhost() {
			out[i] = e.RecurringID + "@" + e.OccurrenceDate.String()
		} else {
			out[i] = e.ID
		}
	}
	return out
}

func TestOccurrencesInMonthMergesGhostsAndRegistered(t *testing.T) {
	data := loadSeed(t)

	got := domain.OccurrencesInMonth(data.ExpenseRecurring, data.Expenses, dec)
	assert.ElementsMatch(t, []string{
		"luz", "sofa", "gas", "streaming@2026-12-18", "internet", "agua", "pet", "mercado", "aluguel", "condominio",
	}, keys(got))

	gotJan := domain.OccurrencesInMonth(data.ExpenseRecurring, data.Expenses, jan)
	assert.ElementsMatch(t, []string{
		"streaming@2027-01-18", "internet@2027-01-20", "aluguel@2027-01-05", "condominio@2027-01-08", "sofa-4",
	}, keys(gotJan))
}

func TestGhostCarriesTemplateData(t *testing.T) {
	data := loadSeed(t)
	got := domain.OccurrencesInMonth(data.ExpenseRecurring, data.Expenses, jan)

	var streaming domain.Entry
	for _, e := range got {
		if e.RecurringID == "streaming" {
			streaming = e
		}
	}
	require.True(t, streaming.IsGhost())
	assert.Equal(t, domain.GhostID("streaming", domain.MustDate("2027-01-18")), streaming.ID)
	assert.Equal(t, "2027-01-18", streaming.Date.String())
	assert.Equal(t, int64(5590), streaming.Amount)
	assert.Equal(t, domain.FrequencyFixed, streaming.Frequency)
	assert.Equal(t, "lazer", streaming.CategoryID)
	assert.Equal(t, "userA", streaming.ResponsibleUserID)
}

func TestOccurrencesAreSortedByDate(t *testing.T) {
	data := loadSeed(t)
	got := domain.OccurrencesInMonth(data.ExpenseRecurring, data.Expenses, dec)
	for i := 1; i < len(got); i++ {
		assert.False(t, got[i].Date.Before(got[i-1].Date), "%s antes de %s", got[i].ID, got[i-1].ID)
	}
}

func TestFixedOnDay31ClampsToShortMonths(t *testing.T) {
	tpl := domain.Recurring{ID: "r", Amount: 100, StartDate: domain.MustDate("2027-01-31")}
	got := domain.OccurrencesBetween([]domain.Recurring{tpl}, nil, domain.MustMonth("2027-01"), domain.MustMonth("2027-04"))
	assert.Equal(t, []string{"r@2027-01-31", "r@2027-02-28", "r@2027-03-31", "r@2027-04-30"}, keys(got))
}

func TestRecurringRespectsStartAndEnd(t *testing.T) {
	tpl := domain.Recurring{
		ID: "r", Amount: 100, StartDate: domain.MustDate("2026-12-10"), EndDate: domain.MustDate("2027-01-31"),
	}
	got := domain.OccurrencesBetween([]domain.Recurring{tpl}, nil, domain.MustMonth("2026-11"), domain.MustMonth("2027-03"))
	assert.Equal(t, []string{"r@2026-12-10", "r@2027-01-10"}, keys(got))
}

func TestDeletedOccurrenceSuppressesGhost(t *testing.T) {
	tpl := domain.Recurring{ID: "r", Amount: 100, StartDate: domain.MustDate("2026-12-10")}
	deleted := domain.Entry{
		ID: "x", RecurringID: "r", OccurrenceDate: domain.MustDate("2027-01-10"),
		Date: domain.MustDate("2027-01-10"), Deleted: true,
	}
	got := domain.OccurrencesBetween([]domain.Recurring{tpl}, []domain.Entry{deleted}, dec, domain.MustMonth("2027-02"))
	assert.Equal(t, []string{"r@2026-12-10", "r@2027-02-10"}, keys(got))
}

func TestMovedOccurrenceAppearsInItsNewMonth(t *testing.T) {
	tpl := domain.Recurring{ID: "r", Amount: 100, StartDate: domain.MustDate("2026-12-10")}
	// a ocorrência de 10/12 foi editada para 05/01: some de dezembro, aparece em janeiro
	moved := domain.Entry{
		ID: "m", RecurringID: "r", OccurrenceDate: domain.MustDate("2026-12-10"), Date: domain.MustDate("2027-01-05"),
	}
	assert.Empty(t, domain.OccurrencesInMonth([]domain.Recurring{tpl}, []domain.Entry{moved}, dec))
	assert.Equal(t, []string{"m", "r@2027-01-10"},
		keys(domain.OccurrencesInMonth([]domain.Recurring{tpl}, []domain.Entry{moved}, jan)))
}

func TestIncomeGhosts(t *testing.T) {
	data := loadSeed(t)
	got := domain.OccurrencesInMonth(data.IncomeRecurring, data.Incomes, dec)
	assert.ElementsMatch(t, []string{"sal-A@2026-12-05", "sal-B@2026-12-05", "rec-2"}, keys(got))
}

package domain_test

import (
	"strconv"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/seed"
)

var feb = domain.MustMonth("2027-02")

func newIDs() domain.IDFunc {
	n := 0
	return func() string {
		n++
		return "new-" + strconv.Itoa(n)
	}
}

// applyEdit aplica o plano como o store fará: troca (ou cria) as registradas
// e os modelos pelo ID.
func applyEdit(data seed.Data, plan domain.EditPlan) seed.Data {
	out := data
	out.Expenses = append([]domain.Entry(nil), data.Expenses...)
	out.ExpenseRecurring = append([]domain.Recurring(nil), data.ExpenseRecurring...)
	for _, e := range plan.Entries {
		found := false
		for i := range out.Expenses {
			if out.Expenses[i].ID == e.ID {
				out.Expenses[i], found = e, true
			}
		}
		if !found {
			out.Expenses = append(out.Expenses, e)
		}
	}
	for _, r := range plan.Recurring {
		found := false
		for i := range out.ExpenseRecurring {
			if out.ExpenseRecurring[i].ID == r.ID {
				out.ExpenseRecurring[i], found = r, true
			}
		}
		if !found {
			out.ExpenseRecurring = append(out.ExpenseRecurring, r)
		}
	}
	return out
}

func editOf(e domain.Entry) domain.ExpenseEdit {
	return domain.ExpenseEdit{
		Amount: e.Amount, Date: e.Date, Name: e.Name, Description: e.Description,
		CategoryID: e.CategoryID, ResponsibleUserID: e.ResponsibleUserID,
	}
}

// streamingByMonth: "AAAA-MM" → valor das ocorrências do Streaming (qualquer modelo).
func streamingByMonth(data seed.Data, from, to domain.Month) map[string]int64 {
	out := map[string]int64{}
	for _, v := range expenseViews(data, nil, from, to) {
		if v.Name == "Streaming" {
			out[v.Date.Month().String()] += v.Amount
		}
	}
	return out
}

func ghostIn(t *testing.T, data seed.Data, recurringID string, m domain.Month) domain.Entry {
	t.Helper()
	for _, v := range expenseViews(data, nil, m, m) {
		if v.IsGhost() && v.RecurringID == recurringID {
			return v.Entry
		}
	}
	t.Fatalf("fantasma de %s em %s não encontrada", recurringID, m)
	return domain.Entry{}
}

func TestEditOnlyThisGhostMaterializes(t *testing.T) {
	data := loadSeed(t)
	dez := ghostIn(t, data, "streaming", dec)
	in := editOf(dez)
	in.Amount = 6000

	plan, err := domain.PlanEditExpense(dez, domain.ScopeOnlyThis, recurringByID(t, data, "streaming"), data.Expenses, in, newIDs())
	require.NoError(t, err)
	require.Len(t, plan.Entries, 1)
	assert.Empty(t, plan.Recurring)
	assert.Equal(t, "occ#streaming@2026-12-18", plan.Entries[0].ID)
	assert.Equal(t, "2026-12-18", plan.Entries[0].OccurrenceDate.String())
	assert.Equal(t, plan.Entries[0], plan.Target)

	got := streamingByMonth(applyEdit(data, plan), dec, jan)
	assert.Equal(t, map[string]int64{"2026-12": 6000, "2027-01": 5590}, got)
}

func TestEditOnlyThisKeepsOccurrenceDateWhenTheDateMoves(t *testing.T) {
	data := loadSeed(t)
	dez := ghostIn(t, data, "streaming", dec)
	in := editOf(dez)
	in.Date = domain.MustDate("2026-12-22")

	plan, err := domain.PlanEditExpense(dez, domain.ScopeOnlyThis, recurringByID(t, data, "streaming"), data.Expenses, in, newIDs())
	require.NoError(t, err)
	assert.Equal(t, "2026-12-22", plan.Target.Date.String())
	assert.Equal(t, "2026-12-18", plan.Target.OccurrenceDate.String()) // a fantasma do dia 18 continua suprimida
	assert.Len(t, streamingByMonth(applyEdit(data, plan), dec, dec), 1)
}

func TestEditFollowingOnTheFirstOccurrenceEditsTheTemplateInPlace(t *testing.T) {
	data := loadSeed(t)
	dez := ghostIn(t, data, "streaming", dec)
	in := editOf(dez)
	in.Amount = 6000

	plan, err := domain.PlanEditExpense(dez, domain.ScopeThisAndFollowing, recurringByID(t, data, "streaming"), data.Expenses, in, newIDs())
	require.NoError(t, err)
	assert.Empty(t, plan.Entries)
	require.Len(t, plan.Recurring, 1)
	assert.Equal(t, "streaming", plan.Recurring[0].ID)
	assert.Equal(t, int64(6000), plan.Recurring[0].Amount)
	assert.True(t, plan.Target.IsGhost())
	assert.Equal(t, "streaming@2026-12-18", plan.Target.ID)
	assert.Equal(t, int64(6000), plan.Target.Amount)

	got := streamingByMonth(applyEdit(data, plan), dec, jan)
	assert.Equal(t, map[string]int64{"2026-12": 6000, "2027-01": 6000}, got)
}

func TestEditFollowingSplitsTheTemplate(t *testing.T) {
	data := loadSeed(t)
	jan := ghostIn(t, data, "streaming", jan)
	in := editOf(jan)
	in.Amount = 6000

	plan, err := domain.PlanEditExpense(jan, domain.ScopeThisAndFollowing, recurringByID(t, data, "streaming"), data.Expenses, in, newIDs())
	require.NoError(t, err)
	require.Len(t, plan.Recurring, 2)
	assert.Equal(t, "streaming", plan.Recurring[0].ID)
	assert.Equal(t, "2027-01-17", plan.Recurring[0].EndDate.String())
	assert.Equal(t, int64(5590), plan.Recurring[0].Amount)
	assert.Equal(t, "new-1", plan.Recurring[1].ID)
	assert.Equal(t, "2027-01-18", plan.Recurring[1].StartDate.String())
	assert.True(t, plan.Recurring[1].EndDate.IsZero())
	assert.Equal(t, "new-1@2027-01-18", plan.Target.ID)

	got := streamingByMonth(applyEdit(data, plan), dec, feb)
	assert.Equal(t, map[string]int64{"2026-12": 5590, "2027-01": 6000, "2027-02": 6000}, got)
}

func TestEditFollowingMovesTheRegisteredOnesToTheNewTemplate(t *testing.T) {
	data := loadSeed(t)
	// fevereiro já separado (registrado) e março excluído (exceção)
	data.Expenses = append(data.Expenses,
		domain.Entry{ID: "occ#streaming@2027-02-18", RecurringID: "streaming", OccurrenceDate: domain.MustDate("2027-02-18"),
			Date: domain.MustDate("2027-02-18"), Name: "Streaming", Amount: 5590, ResponsibleUserID: "userA", Frequency: domain.FrequencyFixed},
		domain.Entry{ID: "occ#streaming@2027-03-18", RecurringID: "streaming", OccurrenceDate: domain.MustDate("2027-03-18"),
			Date: domain.MustDate("2027-03-18"), Name: "Streaming", Amount: 5590, ResponsibleUserID: "userA", Frequency: domain.FrequencyFixed, Deleted: true},
	)
	jan := ghostIn(t, data, "streaming", jan)
	in := editOf(jan)
	in.Amount = 6000
	in.Date = domain.MustDate("2027-01-20")

	plan, err := domain.PlanEditExpense(jan, domain.ScopeThisAndFollowing, recurringByID(t, data, "streaming"), data.Expenses, in, newIDs())
	require.NoError(t, err)
	require.Len(t, plan.Entries, 2)
	for _, e := range plan.Entries {
		assert.Equal(t, "new-1", e.RecurringID)
		assert.Equal(t, 20, e.OccurrenceDate.Day())
		assert.Equal(t, e.OccurrenceDate, e.Date)
		assert.Equal(t, int64(6000), e.Amount)
		assert.True(t, strings.HasPrefix(e.ID, "occ#streaming@"), "o ID da registrada não muda")
	}

	after := applyEdit(data, plan)
	got := streamingByMonth(after, dec, domain.MustMonth("2027-04"))
	// fevereiro aparece uma vez só (a registrada), março continua excluído
	assert.Equal(t, map[string]int64{"2026-12": 5590, "2027-01": 6000, "2027-02": 6000, "2027-04": 6000}, got)
}

func TestEditInstallments(t *testing.T) {
	data := loadSeed(t)
	sofa := byKey(t, expenseViews(data, data.Transactions, dec, dec), "sofa").Entry
	in := editOf(sofa)
	in.Amount = 40000
	in.Date = domain.MustDate("2026-12-31")

	only, err := domain.PlanEditExpense(sofa, domain.ScopeOnlyThis, nil, data.Expenses, in, newIDs())
	require.NoError(t, err)
	require.Len(t, only.Entries, 1)
	assert.Equal(t, "sofa", only.Entries[0].ID)

	following, err := domain.PlanEditExpense(sofa, domain.ScopeThisAndFollowing, nil, data.Expenses, in, newIDs())
	require.NoError(t, err)
	require.Len(t, following.Entries, 2)
	assert.Equal(t, "sofa", following.Entries[0].ID)
	assert.Equal(t, "2026-12-31", following.Entries[0].Date.String())
	assert.Equal(t, "sofa-4", following.Entries[1].ID)
	assert.Equal(t, "2027-01-31", following.Entries[1].Date.String())
	for _, e := range following.Entries {
		assert.Equal(t, int64(40000), e.Amount)
		assert.Equal(t, "sofa", e.SeriesID)
	}
	assert.Equal(t, 4, following.Entries[1].Installment.N)
}

func TestEditKeepsFrequencyAndCreatedAt(t *testing.T) {
	data := loadSeed(t)
	luz := byKey(t, expenseViews(data, data.Transactions, dec, dec), "luz").Entry
	luz.CreatedAt = domain.MustDate("2026-12-01")
	in := editOf(luz)
	in.Name = "  Energia  "

	plan, err := domain.PlanEditExpense(luz, "", nil, data.Expenses, in, newIDs()) // única: o alcance não importa
	require.NoError(t, err)
	require.Len(t, plan.Entries, 1)
	assert.Equal(t, "Energia", plan.Entries[0].Name)
	assert.Equal(t, domain.FrequencySingle, plan.Entries[0].Frequency)
	assert.Equal(t, "2026-12-01", plan.Entries[0].CreatedAt.String())
}

func TestEditValidation(t *testing.T) {
	data := loadSeed(t)
	luz := byKey(t, expenseViews(data, data.Transactions, dec, dec), "luz").Entry
	dez := ghostIn(t, data, "streaming", dec)
	tpl := recurringByID(t, data, "streaming")

	cases := []struct {
		name   string
		target domain.Entry
		scope  domain.Scope
		tpl    *domain.Recurring
		change func(*domain.ExpenseEdit)
		want   error
	}{
		{"valor zero", luz, "", nil, func(in *domain.ExpenseEdit) { in.Amount = 0 }, domain.ErrInvalidAmount},
		{"valor acima do teto", luz, "", nil, func(in *domain.ExpenseEdit) { in.Amount = domain.MaxAmount + 1 }, domain.ErrInvalidAmount},
		{"sem data", luz, "", nil, func(in *domain.ExpenseEdit) { in.Date = domain.Date{} }, domain.ErrInvalidDate},
		{"nome vazio", luz, "", nil, func(in *domain.ExpenseEdit) { in.Name = "   " }, domain.ErrInvalidName},
		{"nome longo", luz, "", nil, func(in *domain.ExpenseEdit) { in.Name = strings.Repeat("a", 61) }, domain.ErrInvalidName},
		{"descrição longa", luz, "", nil, func(in *domain.ExpenseEdit) { in.Description = strings.Repeat("a", 201) }, domain.ErrInvalidDescription},
		{"fixa sem alcance", dez, "", tpl, func(*domain.ExpenseEdit) {}, domain.ErrInvalidScope},
		{"fixa com alcance estranho", dez, "all", tpl, func(*domain.ExpenseEdit) {}, domain.ErrInvalidScope},
		{"fixa sem modelo", dez, domain.ScopeThisAndFollowing, nil, func(*domain.ExpenseEdit) {}, domain.ErrMissingRecurring},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			in := editOf(c.target)
			c.change(&in)
			_, err := domain.PlanEditExpense(c.target, c.scope, c.tpl, data.Expenses, in, newIDs())
			assert.ErrorIs(t, err, c.want)
		})
	}
}

// Achado da revisão: na fixa, "esta e as próximas" muda o dia, nunca o mês
// (com o mês mudando, a série duplicava num mês e, na edição no lugar, o ID
// de uma ocorrência passava a apontar para a do mês seguinte).
func TestEditFollowingFixedKeepsTheMonth(t *testing.T) {
	data := loadSeed(t)
	tpl := recurringByID(t, data, "streaming")
	for _, c := range []struct {
		name   string
		target domain.Entry
		date   string
	}{
		{"janeiro para dezembro", ghostIn(t, data, "streaming", jan), "2026-12-25"},
		{"janeiro para fevereiro", ghostIn(t, data, "streaming", jan), "2027-02-05"},
		{"1ª ocorrência para o mês seguinte", ghostIn(t, data, "streaming", dec), "2027-01-18"},
	} {
		t.Run(c.name, func(t *testing.T) {
			in := editOf(c.target)
			in.Date = domain.MustDate(c.date)
			_, err := domain.PlanEditExpense(c.target, domain.ScopeThisAndFollowing, tpl, data.Expenses, in, newIDs())
			assert.ErrorIs(t, err, domain.ErrDateOutsideMonth)
		})
	}

	// só esta pode mudar de mês; e esta e as próximas pode mudar o dia
	jan := ghostIn(t, data, "streaming", jan)
	in := editOf(jan)
	in.Date = domain.MustDate("2027-02-05")
	_, err := domain.PlanEditExpense(jan, domain.ScopeOnlyThis, tpl, data.Expenses, in, newIDs())
	require.NoError(t, err)
	in.Date = domain.MustDate("2027-01-25")
	plan, err := domain.PlanEditExpense(jan, domain.ScopeThisAndFollowing, tpl, data.Expenses, in, newIDs())
	require.NoError(t, err)
	assert.Equal(t, "2027-01-25", plan.Recurring[1].StartDate.String())
}

// Achado da revisão: a data vem preenchida; sem mudar, ela não reancora a série.
func TestEditFollowingWithTheSameDateKeepsTheRule(t *testing.T) {
	data := loadSeed(t)
	// janeiro foi movido antes ("só esta") para 02/02
	data.Expenses = append(data.Expenses, domain.Entry{
		ID: "occ#streaming@2027-01-18", RecurringID: "streaming", OccurrenceDate: domain.MustDate("2027-01-18"),
		Date: domain.MustDate("2027-02-02"), Name: "Streaming", CategoryID: "lazer", Amount: 5590, ResponsibleUserID: "userA", Frequency: domain.FrequencyFixed,
	})
	var moved domain.Entry
	for _, e := range data.Expenses {
		if e.ID == "occ#streaming@2027-01-18" {
			moved = e
		}
	}
	in := editOf(moved)
	in.Amount = 6000

	plan, err := domain.PlanEditExpense(moved, domain.ScopeThisAndFollowing, recurringByID(t, data, "streaming"), data.Expenses, in, newIDs())
	require.NoError(t, err)
	assert.Equal(t, "2027-01-18", plan.Recurring[1].StartDate.String(), "a regra continua no dia 18")
	assert.Equal(t, "2027-02-02", plan.Target.Date.String(), "a data movida fica")
	assert.Equal(t, "2027-01-18", plan.Target.OccurrenceDate.String())

	var feb, mar []string
	for _, v := range expenseViews(applyEdit(data, plan), nil, feb2(), feb2()) {
		if v.Name == "Streaming" {
			feb = append(feb, v.Date.String())
		}
	}
	for _, v := range expenseViews(applyEdit(data, plan), nil, domain.MustMonth("2027-03"), domain.MustMonth("2027-03")) {
		if v.Name == "Streaming" {
			mar = append(mar, v.Date.String())
		}
	}
	assert.ElementsMatch(t, []string{"2027-02-02", "2027-02-18"}, feb, "nenhuma conta some")
	assert.Equal(t, []string{"2027-03-18"}, mar)
}

func feb2() domain.Month { return domain.MustMonth("2027-02") }

func TestEditFollowingInstallmentsWithTheSameDateKeepsTheirDates(t *testing.T) {
	data := loadSeed(t)
	for i := range data.Expenses {
		if data.Expenses[i].ID == "sofa-4" {
			data.Expenses[i].Date = domain.MustDate("2027-01-20") // movida antes
		}
	}
	sofa := byKey(t, expenseViews(data, data.Transactions, dec, dec), "sofa").Entry
	in := editOf(sofa)
	in.Amount = 40000
	plan, err := domain.PlanEditExpense(sofa, domain.ScopeThisAndFollowing, nil, data.Expenses, in, newIDs())
	require.NoError(t, err)
	require.Len(t, plan.Entries, 2)
	assert.Equal(t, "2027-01-20", plan.Entries[1].Date.String())
	assert.Equal(t, int64(40000), plan.Entries[1].Amount)
}

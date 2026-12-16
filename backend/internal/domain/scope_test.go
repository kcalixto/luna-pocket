package domain_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/seed"
)

// applyDelete aplica o plano como o store fará: marca as registradas como
// excluídas, grava a exceção da fantasma e troca o modelo encerrado.
func applyDelete(data seed.Data, plan domain.DeletePlan) seed.Data {
	out := data
	out.Expenses = append([]domain.Entry(nil), data.Expenses...)
	del := map[string]bool{}
	for _, id := range plan.DeleteIDs {
		del[id] = true
	}
	for i := range out.Expenses {
		if del[out.Expenses[i].ID] {
			out.Expenses[i].Deleted = true
		}
	}
	if plan.Exception != nil {
		out.Expenses = append(out.Expenses, *plan.Exception)
	}
	if plan.Close != nil {
		out.ExpenseRecurring = append([]domain.Recurring(nil), data.ExpenseRecurring...)
		for i := range out.ExpenseRecurring {
			if out.ExpenseRecurring[i].ID == plan.Close.ID {
				out.ExpenseRecurring[i] = *plan.Close
			}
		}
	}
	return out
}

func recurringByID(t *testing.T, data seed.Data, id string) *domain.Recurring {
	t.Helper()
	for _, r := range data.ExpenseRecurring {
		if r.ID == id {
			return &r
		}
	}
	t.Fatalf("modelo %q não encontrado", id)
	return nil
}

func streamingKeys(data seed.Data) []string {
	var out []string
	for _, v := range expenseViews(data, data.Transactions, dec, jan) {
		if v.RecurringID == "streaming" {
			out = append(out, v.Date.String())
		}
	}
	return out
}

func TestSplitRecurringClosesTheDayBefore(t *testing.T) {
	tpl := domain.Recurring{ID: "r", StartDate: domain.MustDate("2026-10-05")}
	closed := domain.SplitRecurring(tpl, domain.MustDate("2026-12-05"))
	assert.Equal(t, "2026-12-04", closed.EndDate.String())
	assert.Equal(t, "2026-10-05", closed.StartDate.String())
}

func TestDeleteOnlyThisGhostKeepsTheRest(t *testing.T) {
	data := loadSeed(t)
	streaming := byKey(t, expenseViews(data, data.Transactions, dec, dec), "streaming")

	plan, err := domain.PlanDeleteExpense(streaming, domain.ScopeOnlyThis, recurringByID(t, data, "streaming"), nil, seqIDs())
	require.NoError(t, err)
	require.NotNil(t, plan.Exception)
	assert.True(t, plan.Exception.Deleted)
	assert.Nil(t, plan.Close)

	assert.Equal(t, []string{"2027-01-18"}, streamingKeys(applyDelete(data, plan)))
}

func TestDeleteThisAndFollowingClosesTheTemplate(t *testing.T) {
	data := loadSeed(t)
	streaming := byKey(t, expenseViews(data, data.Transactions, dec, dec), "streaming")

	plan, err := domain.PlanDeleteExpense(streaming, domain.ScopeThisAndFollowing, recurringByID(t, data, "streaming"), nil, seqIDs())
	require.NoError(t, err)
	require.NotNil(t, plan.Close)
	assert.Equal(t, "2026-12-17", plan.Close.EndDate.String())

	assert.Empty(t, streamingKeys(applyDelete(data, plan))) // dezembro e janeiro somem
}

func TestDeleteThisAndFollowingKeepsReservedAndPaid(t *testing.T) {
	data := loadSeed(t)
	// janeiro do streaming já foi registrado (editado, pendente); fevereiro, separado
	data.Expenses = append(data.Expenses,
		domain.Entry{ID: "s-jan", RecurringID: "streaming", OccurrenceDate: domain.MustDate("2027-01-18"),
			Date: domain.MustDate("2027-01-18"), Amount: 6000, ResponsibleUserID: "userA", Frequency: domain.FrequencyFixed},
		domain.Entry{ID: "s-fev", RecurringID: "streaming", OccurrenceDate: domain.MustDate("2027-02-18"),
			Date: domain.MustDate("2027-02-18"), Amount: 5590, ResponsibleUserID: "userA", Frequency: domain.FrequencyFixed},
	)
	data.Transactions = append(data.Transactions, domain.Transaction{
		ID: "tx-s-fev", Kind: domain.KindReservation, Delta: 5590, Date: today, UserID: "userA", ExpenseID: "s-fev",
	})
	vs := expenseViews(data, data.Transactions, dec, domain.MustMonth("2027-02"))

	plan, err := domain.PlanDeleteExpense(byKey(t, vs, "streaming"), domain.ScopeThisAndFollowing,
		recurringByID(t, data, "streaming"), vs, seqIDs())
	require.NoError(t, err)
	assert.Equal(t, []string{"s-jan"}, plan.DeleteIDs) // s-fev está separada: fica
}

func TestDeleteRegisteredOnlyThis(t *testing.T) {
	data := loadSeed(t)
	aluguel := byKey(t, expenseViews(data, data.Transactions, dec, dec), "aluguel")
	plan, err := domain.PlanDeleteExpense(aluguel, domain.ScopeOnlyThis, recurringByID(t, data, "aluguel"), nil, seqIDs())
	require.NoError(t, err)
	assert.Equal(t, []string{"aluguel"}, plan.DeleteIDs)
	assert.Nil(t, plan.Exception)
	assert.Nil(t, plan.Close)
}

func TestDeleteInstallmentsThisAndFollowing(t *testing.T) {
	data := loadSeed(t)
	vs := expenseViews(data, data.Transactions, dec, jan)
	plan, err := domain.PlanDeleteExpense(byKey(t, vs, "sofa"), domain.ScopeThisAndFollowing, nil, vs, seqIDs())
	require.NoError(t, err)
	assert.Equal(t, []string{"sofa", "sofa-4"}, plan.DeleteIDs)

	// parcela seguinte separada não sai
	data.Transactions = append(data.Transactions, domain.Transaction{
		ID: "tx-sofa-4", Kind: domain.KindReservation, Delta: 45000, Date: today, UserID: "userA", ExpenseID: "sofa-4",
	})
	vs = expenseViews(data, data.Transactions, dec, jan)
	plan, err = domain.PlanDeleteExpense(byKey(t, vs, "sofa"), domain.ScopeThisAndFollowing, nil, vs, seqIDs())
	require.NoError(t, err)
	assert.Equal(t, []string{"sofa"}, plan.DeleteIDs)
}

func TestDeleteSingleIgnoresScope(t *testing.T) {
	data := loadSeed(t)
	vs := expenseViews(data, data.Transactions, dec, dec)
	plan, err := domain.PlanDeleteExpense(byKey(t, vs, "luz"), domain.ScopeThisAndFollowing, nil, vs, seqIDs())
	require.NoError(t, err)
	assert.Equal(t, []string{"luz"}, plan.DeleteIDs)
}

func TestFollowingInstallments(t *testing.T) {
	data := loadSeed(t)
	vs := expenseViews(data, data.Transactions, dec, jan)
	assert.Equal(t, []string{"sofa", "sofa-4"}, domain.FollowingInstallments(byKey(t, vs, "sofa"), vs))
	assert.Equal(t, []string{"sofa-4"}, domain.FollowingInstallments(byKey(t, vs, "sofa-4"), vs))
}

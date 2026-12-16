package domain_test

import (
	"encoding/json"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

// A ocorrência fantasma é materializada com ID determinístico
// (occ#<recurring_id>@<data>) antes de qualquer ação: duas materializações
// simultâneas da mesma ocorrência batem na mesma chave.
func TestOccurrenceID(t *testing.T) {
	assert.Equal(t, "occ#streaming@2026-12-18", domain.OccurrenceID("streaming", domain.MustDate("2026-12-18")))
}

func TestMaterializeGivesOwnIDAndReplacesGhost(t *testing.T) {
	data := loadSeed(t)
	ghost := byKey(t, expenseViews(data, data.Transactions, dec, dec), "streaming")
	require.True(t, ghost.IsGhost())

	reg := domain.Materialize(ghost.Entry)
	assert.Equal(t, "occ#streaming@2026-12-18", reg.ID)
	assert.False(t, reg.IsGhost())
	assert.Equal(t, "streaming", reg.RecurringID)
	assert.Equal(t, "2026-12-18", reg.OccurrenceDate.String())

	data.Expenses = append(data.Expenses, reg)
	got := domain.OccurrencesInMonth(data.ExpenseRecurring, data.Expenses, dec)
	n := 0
	for _, e := range got {
		if e.RecurringID == "streaming" {
			n++
			assert.Equal(t, "occ#streaming@2026-12-18", e.ID)
		}
	}
	assert.Equal(t, 1, n)
}

func TestActionsRefuseGhosts(t *testing.T) {
	data := loadSeed(t)
	ghost := byKey(t, expenseViews(data, data.Transactions, dec, dec), "streaming")

	_, err := domain.Reserve(ghost, "userA", 5590, today, seqIDs())
	assert.ErrorIs(t, err, domain.ErrGhostNotMaterialized)
}

// Fantasma materializada, separada e depois excluída: o alvo sempre sai e a
// separação é estornada (com "só esta" e com "esta e as próximas").
func TestMaterializedReservedThenDeleted(t *testing.T) {
	for _, scope := range []domain.Scope{domain.ScopeOnlyThis, domain.ScopeThisAndFollowing} {
		t.Run(string(scope), func(t *testing.T) {
			data := loadSeed(t)
			ghost := byKey(t, expenseViews(data, data.Transactions, dec, dec), "streaming")
			reg := domain.Materialize(ghost.Entry)
			data.Expenses = append(data.Expenses, reg)

			v := byKey(t, expenseViews(data, data.Transactions, dec, dec), "occ#streaming@2026-12-18")
			tx, err := domain.Reserve(v, "userA", 5590, today, seqIDs())
			require.NoError(t, err)
			data.Transactions = append(data.Transactions, tx)
			base := domain.Balance(domain.NewLedger(data.Transactions))

			vs := expenseViews(data, data.Transactions, dec, jan)
			target := byKey(t, vs, "occ#streaming@2026-12-18")
			plan, err := domain.PlanDeleteExpense(target, scope, recurringByID(t, data, "streaming"), vs)
			require.NoError(t, err)
			assert.Contains(t, plan.DeleteIDs, "occ#streaming@2026-12-18")
			assert.Nil(t, plan.Exception)

			rev := domain.DeleteExpense(target, today, seqIDs())
			require.Len(t, rev, 1)
			assert.Equal(t, base-5590, domain.Balance(domain.NewLedger(append(data.Transactions, rev...))))
		})
	}
}

func TestPlanDeleteNeverListsGhostIDs(t *testing.T) {
	data := loadSeed(t)
	vs := expenseViews(data, data.Transactions, dec, jan) // inclui a fantasma de janeiro
	plan, err := domain.PlanDeleteExpense(byKey(t, vs, "streaming"), domain.ScopeThisAndFollowing,
		recurringByID(t, data, "streaming"), vs)
	require.NoError(t, err)
	assert.Empty(t, plan.DeleteIDs)
}

func TestPlanDeleteGhostOnlyThisExceptionIsRegistered(t *testing.T) {
	data := loadSeed(t)
	ghost := byKey(t, expenseViews(data, data.Transactions, dec, dec), "streaming")
	plan, err := domain.PlanDeleteExpense(ghost, domain.ScopeOnlyThis, recurringByID(t, data, "streaming"), nil)
	require.NoError(t, err)
	require.NotNil(t, plan.Exception)
	assert.Equal(t, "occ#streaming@2026-12-18", plan.Exception.ID)
	assert.False(t, plan.Exception.IsGhost())
	assert.True(t, plan.Exception.Deleted)
}

func TestPlanDeleteFixedWithoutTemplateFails(t *testing.T) {
	data := loadSeed(t)
	vs := expenseViews(data, data.Transactions, dec, dec)
	_, err := domain.PlanDeleteExpense(byKey(t, vs, "internet"), domain.ScopeThisAndFollowing, nil, vs)
	assert.ErrorIs(t, err, domain.ErrMissingRecurring)
}

// "Esta e as próximas" numa parcelada segue o número da parcela, não a data.
func TestFollowingInstallmentsByNumber(t *testing.T) {
	data := loadSeed(t)
	for i := range data.Expenses {
		if data.Expenses[i].ID == "sofa-4" {
			data.Expenses[i].Date = domain.MustDate("2026-12-01") // parcela 4 editada para antes da 3
		}
	}
	vs := expenseViews(data, data.Transactions, dec, jan)
	assert.Equal(t, []string{"sofa", "sofa-4"}, domain.FollowingInstallments(byKey(t, vs, "sofa"), vs))
}

func TestZeroDateRoundTripsThroughJSON(t *testing.T) {
	in := domain.Recurring{ID: "r", StartDate: domain.MustDate("2026-12-01")}
	b, err := json.Marshal(in)
	require.NoError(t, err)
	var out domain.Recurring
	require.NoError(t, json.Unmarshal(b, &out))
	assert.True(t, out.EndDate.IsZero())
	assert.Equal(t, in, out)
}

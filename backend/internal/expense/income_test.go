package expense_test

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/ledger"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

// Month monta a visão do mês do seed com as mesmas funções do ledger.
func (s *stubService) Month(_ context.Context, m domain.Month) (ledger.MonthView, error) {
	s.monthAsked = m
	if s.actErr != nil {
		return ledger.MonthView{}, s.actErr
	}
	l := domain.NewLedger(s.data.Transactions)
	v := ledger.MonthView{Month: m, Today: today}
	for _, e := range domain.OccurrencesInMonth(s.data.ExpenseRecurring, s.data.Expenses, m) {
		v.Expenses = append(v.Expenses, domain.ViewExpense(e, l, today))
	}
	v.Incomes = domain.OccurrencesInMonth(s.data.IncomeRecurring, s.data.Incomes, m)
	var registered []domain.ExpenseView
	for _, e := range s.data.Expenses {
		registered = append(registered, domain.ViewExpense(e, l, today))
	}
	var all []domain.WithdrawalView
	for _, w := range s.data.Withdrawals {
		wv := domain.ViewWithdrawal(w, l)
		all = append(all, wv)
		if m.Contains(w.Date) {
			v.Withdrawals = append(v.Withdrawals, wv)
		}
	}
	v.Balance = domain.Balance(l)
	v.Composition = domain.Composition(registered, all)
	v.ReservedByUser = domain.ReservedByUser([]string{"userA", "userB"}, registered)
	return v, nil
}

func (s *stubService) CreateIncome(_ context.Context, in domain.NewExpense) (int, error) {
	if s.createErr != nil {
		return 0, s.createErr
	}
	s.createdIncomes = append(s.createdIncomes, in)
	return 1, nil
}

func (s *stubService) EditIncome(_ context.Context, id string, scope domain.Scope, in domain.ExpenseEdit) (domain.Entry, error) {
	s.incomeEdits = append(s.incomeEdits, editCall{id, scope, in})
	if s.actErr != nil {
		return domain.Entry{}, s.actErr
	}
	for _, e := range domain.OccurrencesInMonth(s.data.IncomeRecurring, s.data.Incomes, in.Date.Month()) {
		if e.ID == id {
			e.Amount, e.Date, e.Name, e.Description = in.Amount, in.Date, in.Name, in.Description
			e.CategoryID, e.ResponsibleUserID = in.CategoryID, in.ResponsibleUserID
			return domain.Materialize(e), nil
		}
	}
	return domain.Entry{}, ledger.ErrNotFound
}

func (s *stubService) DeleteIncome(_ context.Context, id string, scope domain.Scope) error {
	s.incomeDeletes = append(s.incomeDeletes, id+":"+string(scope))
	return s.actErr
}

func TestMonth(t *testing.T) {
	r, svc := setup(t)
	w := do(r, http.MethodGet, "/api/month?month=2026-12", "")
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	assert.Equal(t, domain.MustMonth("2026-12"), svc.monthAsked)

	var body struct {
		Month    string           `json:"month"`
		Expenses []map[string]any `json:"expenses"`
		Incomes  []map[string]any `json:"incomes"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &body))
	assert.Equal(t, "2026-12", body.Month)

	// a soma que o front faz: A pagar e A receber de UserA (07-aceite)
	var toPay, toReceive, all float64
	for _, e := range body.Expenses {
		if e["effective_user_id"] == "userA" {
			toPay += e["effective_amount"].(float64)
		}
	}
	for _, i := range body.Incomes {
		all += i["amount"].(float64)
		if i["responsible_user_id"] == "userA" {
			toReceive += i["amount"].(float64)
		}
	}
	assert.InDelta(t, 336590, toPay, 0)
	assert.InDelta(t, 650000, toReceive, 0)
	assert.InDelta(t, 1250000, all, 0)

	require.Len(t, body.Incomes, 3)
	var salary map[string]any
	for _, i := range body.Incomes {
		if i["id"] == "sal-A@2026-12-05" {
			salary = i
		}
	}
	require.NotNil(t, salary, "a fantasma vem com o ID <modelo>@<data>")
	assert.Equal(t, "Salário", salary["name"])
	assert.Equal(t, "fixed", salary["frequency"])
	assert.Equal(t, "salario", salary["category_id"])
	assert.Equal(t, "2026-12-05", salary["date"])
	assert.NotContains(t, salary, "status", "receita não tem estado")
	assert.NotContains(t, salary, "installment")
}

func TestMonthHasTheBalanceAndItsComposition(t *testing.T) {
	r, _ := setup(t)
	w := do(r, http.MethodGet, "/api/month?month=2026-12", "")
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())

	var body struct {
		Balance        int64            `json:"balance"`
		Composition    map[string]int64 `json:"composition"`
		ReservedByUser map[string]int64 `json:"reserved_by_user"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &body))
	// 07-aceite (Gestão): R$ 837,40 = 1.150,00 − 350,00 + 37,40; UserA 250,00 · UserB 900,00
	assert.Equal(t, int64(83740), body.Balance)
	assert.Equal(t, map[string]int64{"reserved_awaiting": 115000, "withdrawals_to_repay": 35000, "paid_leftovers": 3740}, body.Composition)
	assert.Equal(t, map[string]int64{"userA": 25000, "userB": 90000}, body.ReservedByUser)
}

func TestMonthErrors(t *testing.T) {
	r, svc := setup(t)
	w := do(r, http.MethodGet, "/api/month?month=12-2026", "")
	assert.Equal(t, http.StatusBadRequest, w.Code)
	assert.JSONEq(t, `{"error":"invalid_month"}`, w.Body.String())

	svc.actErr = assert.AnError
	w = do(r, http.MethodGet, "/api/month?month=2026-12", "")
	assert.Equal(t, http.StatusInternalServerError, w.Code)
}

func TestCreateIncome(t *testing.T) {
	r, svc := setup(t)
	w := do(r, http.MethodPost, "/api/incomes", `{"frequency":"single","amount":30000,"date":"2026-12-20",`+
		`"name":"Bico","description":"site","category_id":"freela","responsible_user_id":"userA"}`)
	require.Equal(t, http.StatusCreated, w.Code, w.Body.String())
	assert.JSONEq(t, `{"count":1}`, w.Body.String())
	require.Len(t, svc.createdIncomes, 1)
	assert.Equal(t, domain.NewExpense{
		Frequency: domain.FrequencySingle, Amount: 30000, Date: domain.MustDate("2026-12-20"),
		Name: "Bico", Description: "site", CategoryID: "freela", ResponsibleUserID: "userA",
	}, svc.createdIncomes[0])
	assert.Empty(t, svc.created, "não vira despesa")
}

func TestCreateIncomeErrors(t *testing.T) {
	tests := []struct {
		name   string
		body   string
		err    error
		status int
		code   string
	}{
		{"data inválida", `{"date":"20/12/2026"}`, nil, http.StatusBadRequest, "invalid_date"},
		{"sem JSON", "", nil, http.StatusUnsupportedMediaType, "unsupported_media_type"},
		{"valor", `{}`, domain.ErrInvalidAmount, http.StatusBadRequest, "invalid_amount"},
		{"categoria", `{}`, ledger.ErrInvalidCategory, http.StatusBadRequest, "invalid_category"},
		{"conflito", `{}`, store.ErrConflict, http.StatusConflict, "conflict"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			r, svc := setup(t)
			svc.createErr = tc.err
			w := do(r, http.MethodPost, "/api/incomes", tc.body)
			assert.Equal(t, tc.status, w.Code)
			assert.JSONEq(t, `{"error":"`+tc.code+`"}`, w.Body.String())
		})
	}
}

func TestEditIncome(t *testing.T) {
	r, svc := setup(t)
	w := do(r, http.MethodPut, "/api/incomes", `{"id":"sal-A@2026-12-05","scope":"this_and_following","amount":700000,`+
		`"date":"2026-12-05","name":"Salário novo","category_id":"salario","responsible_user_id":"userA"}`)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	require.Len(t, svc.incomeEdits, 1)
	e := svc.incomeEdits[0]
	assert.Equal(t, "sal-A@2026-12-05", e.id)
	assert.Equal(t, domain.ScopeThisAndFollowing, e.scope)
	assert.Equal(t, int64(700000), e.in.Amount)
	assert.Empty(t, svc.edits, "não vira edição de despesa")

	var body struct {
		Income map[string]any `json:"income"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &body))
	assert.Equal(t, "occ#sal-A@2026-12-05", body.Income["id"])
	assert.Equal(t, "Salário novo", body.Income["name"])
	assert.InDelta(t, 700000, body.Income["amount"], 0)
}

func TestEditIncomeErrors(t *testing.T) {
	valid := `{"id":"sal-A@2026-12-05","scope":"only_this","amount":1,"date":"2026-12-05","name":"S","category_id":"salario","responsible_user_id":"userA"}`
	tests := []struct {
		name   string
		body   string
		err    error
		status int
		code   string
	}{
		{"data inválida", `{"id":"x","date":"5/12"}`, nil, http.StatusBadRequest, "invalid_date"},
		{"alcance", valid, domain.ErrInvalidScope, http.StatusBadRequest, "invalid_scope"},
		{"data em outro mês", valid, domain.ErrDateOutsideMonth, http.StatusBadRequest, "date_outside_month"},
		{"não existe", valid, ledger.ErrNotFound, http.StatusNotFound, "not_found"},
		{"conflito", valid, store.ErrConflict, http.StatusConflict, "conflict"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			r, svc := setup(t)
			svc.actErr = tc.err
			w := do(r, http.MethodPut, "/api/incomes", tc.body)
			assert.Equal(t, tc.status, w.Code)
			assert.JSONEq(t, `{"error":"`+tc.code+`"}`, w.Body.String())
		})
	}
}

func TestDeleteIncome(t *testing.T) {
	r, svc := setup(t)
	w := do(r, http.MethodPost, "/api/incomes/delete", `{"id":"rec-2","scope":"only_this"}`)
	assert.Equal(t, http.StatusNoContent, w.Code)
	assert.Empty(t, w.Body.String())
	assert.Equal(t, []string{"rec-2:only_this"}, svc.incomeDeletes)
	assert.Empty(t, svc.deletes)

	for _, tc := range []struct {
		err    error
		status int
		code   string
	}{
		{domain.ErrInvalidScope, http.StatusBadRequest, "invalid_scope"},
		{ledger.ErrNotFound, http.StatusNotFound, "not_found"},
		{store.ErrConflict, http.StatusConflict, "conflict"},
	} {
		svc.actErr = tc.err
		w = do(r, http.MethodPost, "/api/incomes/delete", `{"id":"rec-2","scope":"x"}`)
		assert.Equal(t, tc.status, w.Code)
		assert.JSONEq(t, `{"error":"`+tc.code+`"}`, w.Body.String())
	}
}

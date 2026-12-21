package expense_test

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/ledger"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

// farmacia devolve o saque do seed como o ledger devolveria.
func (s *stubService) farmacia() domain.WithdrawalView {
	for _, w := range s.data.Withdrawals {
		if w.ID == "farmacia" {
			return domain.ViewWithdrawal(w, domain.NewLedger(s.data.Transactions))
		}
	}
	panic("sem farmacia no seed")
}

func (s *stubService) CreateWithdrawal(_ context.Context, in domain.NewWithdrawal) (domain.WithdrawalView, error) {
	s.wdCalls = append(s.wdCalls, fmt.Sprintf("create:%s:%s", in.Name, in.ResponsibleUserID))
	s.wdCreate = in
	if s.createErr != nil {
		return domain.WithdrawalView{}, s.createErr
	}
	w := domain.Withdrawal{ID: "novo", Date: in.Date, Name: in.Name, Description: in.Description, CategoryID: in.CategoryID, Amount: in.Amount, ResponsibleUserID: in.ResponsibleUserID, FromLeftovers: in.FromLeftovers}
	return domain.ViewWithdrawal(w, domain.NewLedger(nil)), nil
}

func (s *stubService) Repay(_ context.Context, userID, id string, amount int64) (domain.WithdrawalView, error) {
	s.wdCalls = append(s.wdCalls, fmt.Sprintf("repay:%s:%s:%d", userID, id, amount))
	return s.farmacia(), s.actErr
}

func (s *stubService) UndoRepayment(_ context.Context, userID, id string) (domain.WithdrawalView, error) {
	s.wdCalls = append(s.wdCalls, fmt.Sprintf("undo:%s:%s", userID, id))
	return s.farmacia(), s.actErr
}

func (s *stubService) EditWithdrawal(_ context.Context, userID, id string, in domain.WithdrawalEdit) (domain.WithdrawalView, error) {
	s.wdCalls = append(s.wdCalls, fmt.Sprintf("edit:%s:%s:%d", userID, id, in.Amount))
	s.wdEdit = in
	return s.farmacia(), s.actErr
}

func (s *stubService) DeleteWithdrawal(_ context.Context, userID, id string) error {
	s.wdCalls = append(s.wdCalls, fmt.Sprintf("delete:%s:%s", userID, id))
	return s.actErr
}

func withdrawalOf(t *testing.T, body []byte) map[string]any {
	t.Helper()
	var out struct {
		Withdrawal map[string]any `json:"withdrawal"`
	}
	require.NoError(t, json.Unmarshal(body, &out))
	require.NotNil(t, out.Withdrawal)
	return out.Withdrawal
}

func TestCreateWithdrawal(t *testing.T) {
	r, svc := setup(t)
	w := do(r, http.MethodPost, "/api/withdrawals",
		`{"date":"2026-12-16","name":"Mercado","description":"da semana","category_id":"saude","amount":20000,"responsible_user_id":"userB"}`)
	require.Equal(t, http.StatusCreated, w.Code, w.Body.String())
	assert.Equal(t, domain.NewWithdrawal{Date: today, Name: "Mercado", Description: "da semana", CategoryID: "saude", Amount: 20000, ResponsibleUserID: "userB"}, svc.wdCreate)
	got := withdrawalOf(t, w.Body.Bytes())
	assert.Equal(t, "novo", got["id"])
	assert.Equal(t, "Mercado", got["name"])
	assert.Equal(t, "da semana", got["description"])
	assert.Equal(t, float64(20000), got["remaining"])
	assert.Equal(t, []any{}, got["repayments"])
}

func TestCreateWithdrawalErrors(t *testing.T) {
	cases := map[error]string{
		domain.ErrInvalidAmount:      "invalid_amount",
		domain.ErrInvalidDate:        "invalid_date",
		domain.ErrInvalidName:        "invalid_name",
		domain.ErrInvalidDescription: "invalid_description",
		ledger.ErrInvalidCategory:    "invalid_category",
		ledger.ErrInvalidResponsible: "invalid_responsible",
	}
	for err, code := range cases {
		t.Run(code, func(t *testing.T) {
			r, svc := setup(t)
			svc.createErr = fmt.Errorf("novo saque: %w", err)
			w := do(r, http.MethodPost, "/api/withdrawals", `{"date":"2026-12-16","name":"x","category_id":"saude","amount":1,"responsible_user_id":"userA"}`)
			assert.Equal(t, http.StatusBadRequest, w.Code)
			assert.JSONEq(t, `{"error":"`+code+`"}`, w.Body.String())
		})
	}
	r, _ := setup(t)
	w := do(r, http.MethodPost, "/api/withdrawals", `{"date":"16/12/2026"}`)
	assert.JSONEq(t, `{"error":"invalid_date"}`, w.Body.String())
}

func TestWithdrawalActionsUseTheSessionUser(t *testing.T) {
	r, svc := setup(t)
	w := do(r, http.MethodPost, "/api/withdrawals/repay", `{"id":"farmacia","amount":2500}`)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	got := withdrawalOf(t, w.Body.Bytes())
	assert.Equal(t, float64(15000), got["repaid"])
	assert.Equal(t, float64(5000), got["remaining"])
	assert.Equal(t, []any{map[string]any{"amount": float64(15000), "date": "2026-12-09"}}, got["repayments"])

	w = do(r, http.MethodPost, "/api/withdrawals/undo", `{"id":"farmacia"}`)
	require.Equal(t, http.StatusOK, w.Code)
	w = do(r, http.MethodPut, "/api/withdrawals", `{"id":"farmacia","date":"2026-12-02","name":"Remédio","description":"","category_id":"saude","amount":30000,"responsible_user_id":"userB"}`)
	require.Equal(t, http.StatusOK, w.Code)
	assert.Equal(t, domain.WithdrawalEdit{Date: domain.MustDate("2026-12-02"), Name: "Remédio", CategoryID: "saude", Amount: 30000}, svc.wdEdit)
	w = do(r, http.MethodPost, "/api/withdrawals/delete", `{"id":"farmacia"}`)
	require.Equal(t, http.StatusNoContent, w.Code)

	assert.Equal(t, []string{
		"repay:userA:farmacia:2500", "undo:userA:farmacia", "edit:userA:farmacia:30000", "delete:userA:farmacia",
	}, svc.wdCalls)
}

func TestWithdrawalActionErrors(t *testing.T) {
	cases := []struct {
		err    error
		status int
		code   string
	}{
		{ledger.ErrNotResponsible, http.StatusForbidden, "not_responsible"},
		{ledger.ErrNotFound, http.StatusNotFound, "not_found"},
		{store.ErrConflict, http.StatusConflict, "conflict"},
		{domain.ErrNothingToUndo, http.StatusConflict, "nothing_to_undo"},
		{domain.ErrExceedsRemaining, http.StatusBadRequest, "exceeds_remaining"},
		{domain.ErrBelowRepaid, http.StatusBadRequest, "below_repaid"},
		{domain.ErrInvalidAmount, http.StatusBadRequest, "invalid_amount"},
	}
	routes := []struct{ method, path, body string }{
		{http.MethodPost, "/api/withdrawals/repay", `{"id":"farmacia","amount":1}`},
		{http.MethodPost, "/api/withdrawals/undo", `{"id":"farmacia"}`},
		{http.MethodPut, "/api/withdrawals", `{"id":"farmacia","date":"2026-12-02","name":"x","category_id":"saude","amount":1}`},
		{http.MethodPost, "/api/withdrawals/delete", `{"id":"farmacia"}`},
	}
	for _, c := range cases {
		for _, rt := range routes {
			t.Run(c.code+" "+rt.path, func(t *testing.T) {
				r, svc := setup(t)
				svc.actErr = fmt.Errorf("saque farmacia: %w", c.err)
				w := do(r, rt.method, rt.path, rt.body)
				assert.Equal(t, c.status, w.Code)
				assert.JSONEq(t, `{"error":"`+c.code+`"}`, w.Body.String())
			})
		}
	}
}

func TestMonthHasWithdrawals(t *testing.T) {
	r, _ := setup(t)
	w := do(r, http.MethodGet, "/api/month?month=2026-12", "")
	require.Equal(t, http.StatusOK, w.Code)
	var body struct {
		Withdrawals []map[string]any `json:"withdrawals"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &body))
	require.Len(t, body.Withdrawals, 2)
	var total, remaining float64
	for _, wd := range body.Withdrawals {
		total += wd["amount"].(float64)
		remaining += wd["remaining"].(float64)
	}
	assert.Equal(t, float64(50000), total, "Saques R$ 500,00 (07-aceite, Gestão)")
	assert.Equal(t, float64(35000), remaining, "falta R$ 350,00")

	w = do(r, http.MethodGet, "/api/month?month=2027-01", "")
	assert.Contains(t, w.Body.String(), `"withdrawals":[]`)
}

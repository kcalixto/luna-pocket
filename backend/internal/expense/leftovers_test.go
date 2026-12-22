package expense_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/ledger"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

func (s *stubService) Leftovers(context.Context) (int64, error) {
	return s.leftovers, s.leftoversErr
}

// Feature 20: saque sem devolução.
func TestCreateLeftoverWithdrawal(t *testing.T) {
	r, svc := setup(t)
	w := do(r, http.MethodPost, "/api/withdrawals",
		`{"date":"2026-12-16","name":"Pizza","description":"","category_id":"lazer","amount":2000,"responsible_user_id":"userA","from_leftovers":true}`)
	require.Equal(t, http.StatusCreated, w.Code, w.Body.String())
	assert.True(t, svc.wdCreate.FromLeftovers)
	got := withdrawalOf(t, w.Body.Bytes())
	assert.Equal(t, true, got["from_leftovers"])
	assert.Equal(t, float64(0), got["remaining"])

	// sem o campo, é o saque normal
	w = do(r, http.MethodPost, "/api/withdrawals", `{"date":"2026-12-16","name":"x","category_id":"saude","amount":1,"responsible_user_id":"userA"}`)
	require.Equal(t, http.StatusCreated, w.Code)
	assert.False(t, svc.wdCreate.FromLeftovers)
	assert.Equal(t, false, withdrawalOf(t, w.Body.Bytes())["from_leftovers"])
}

func TestLeftoverWithdrawalErrors(t *testing.T) {
	r, svc := setup(t)
	svc.createErr = fmt.Errorf("novo saque: %w", domain.ErrExceedsLeftovers)
	w := do(r, http.MethodPost, "/api/withdrawals", `{"date":"2026-12-16","name":"x","category_id":"saude","amount":3741,"responsible_user_id":"userA","from_leftovers":true}`)
	assert.Equal(t, http.StatusBadRequest, w.Code)
	assert.JSONEq(t, `{"error":"exceeds_leftovers"}`, w.Body.String())

	svc.createErr = fmt.Errorf("novo saque: %w", store.ErrConflict)
	w = do(r, http.MethodPost, "/api/withdrawals", `{"date":"2026-12-16","name":"x","category_id":"saude","amount":1,"responsible_user_id":"userA","from_leftovers":true}`)
	assert.Equal(t, http.StatusConflict, w.Code, "o saldo mudou no meio")

	svc.actErr = fmt.Errorf("saque x: %w", domain.ErrNotRepayable)
	w = do(r, http.MethodPost, "/api/withdrawals/repay", `{"id":"pizza","amount":100}`)
	assert.Equal(t, http.StatusBadRequest, w.Code)
	assert.JSONEq(t, `{"error":"not_repayable"}`, w.Body.String())

	svc.actErr = fmt.Errorf("saque x: %w", domain.ErrExceedsLeftovers)
	w = do(r, http.MethodPut, "/api/withdrawals", `{"id":"pizza","date":"2026-12-16","name":"x","category_id":"saude","amount":5000,"from_leftovers":false}`)
	assert.JSONEq(t, `{"error":"exceeds_leftovers"}`, w.Body.String())
}

func TestLeftovers(t *testing.T) {
	r, svc := setup(t)
	svc.leftovers = 3740
	w := do(r, http.MethodGet, "/api/leftovers", "")
	require.Equal(t, http.StatusOK, w.Code)
	assert.JSONEq(t, `{"available":3740}`, w.Body.String())

	svc.leftovers = -500
	w = do(r, http.MethodGet, "/api/leftovers", "")
	assert.JSONEq(t, `{"available":-500}`, w.Body.String(), "pode ser negativo")

	svc.leftoversErr = errors.New("dynamo")
	w = do(r, http.MethodGet, "/api/leftovers", "")
	assert.Equal(t, http.StatusInternalServerError, w.Code)
}

func TestHistoryItemFromLeftovers(t *testing.T) {
	r, svc := setup(t)
	svc.historyPage = ledger.HistoryPage{Items: []ledger.HistoryLine{{
		HistoryItem: domain.HistoryItem{
			Transaction: domain.Transaction{ID: "t", Kind: domain.KindWithdrawal, Delta: -2000, Date: today, UserID: "userA", WithdrawalID: "pizza"},
			PersonID:    "userA",
		},
		Name: "Pizza", CategoryID: "lazer", Deleted: true, FromLeftovers: true,
	}}}
	w := do(r, http.MethodGet, "/api/history", "")
	require.Equal(t, http.StatusOK, w.Code)
	var got struct {
		Items []map[string]any `json:"items"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &got))
	assert.Equal(t, true, got.Items[0]["from_leftovers"])
}

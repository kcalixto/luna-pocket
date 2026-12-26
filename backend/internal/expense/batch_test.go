package expense_test

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/ledger"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

func (s *stubService) batch(call string, items []ledger.BatchItem) (int, error) {
	for _, it := range items {
		call += fmt.Sprintf(" %s=%d", it.ID, it.Amount)
	}
	s.batches = append(s.batches, call)
	if s.actErr != nil {
		return 0, s.actErr
	}
	return len(items), nil
}

func (s *stubService) ReserveMany(_ context.Context, userID string, items []ledger.BatchItem) (int, error) {
	return s.batch("reserve:"+userID, items)
}

func (s *stubService) PayMany(_ context.Context, items []ledger.BatchItem) (int, error) {
	return s.batch("pay", items)
}

func (s *stubService) RepayMany(_ context.Context, userID string, items []ledger.BatchItem) (int, error) {
	return s.batch("repay:"+userID, items)
}

// Os lotes (feature 25): quem separa vem no corpo; quem restitui, da sessão.
func TestBatchRoutes(t *testing.T) {
	tests := []struct {
		path, body, want string
	}{
		{"/api/expenses/reserve/batch", `{"user_id":"userB","items":[{"id":"luz","amount":21000},{"id":"streaming@2026-12-18","amount":5590}]}`, "reserve:userB luz=21000 streaming@2026-12-18=5590"},
		{"/api/expenses/pay/batch", `{"items":[{"id":"gas","amount":13000},{"id":"internet","amount":12000}]}`, "pay gas=13000 internet=12000"},
		{"/api/withdrawals/repay/batch", `{"user_id":"userB","items":[{"id":"farmacia","amount":5000},{"id":"feira","amount":1}]}`, "repay:userA farmacia=5000 feira=1"},
	}
	for _, tt := range tests {
		t.Run(tt.path, func(t *testing.T) {
			r, svc := setup(t)
			w := do(r, http.MethodPost, tt.path, tt.body)
			require.Equal(t, http.StatusOK, w.Code, w.Body.String())
			assert.JSONEq(t, `{"count":2}`, w.Body.String())
			assert.Equal(t, []string{tt.want}, svc.batches)
		})
	}
}

func TestBatchErrors(t *testing.T) {
	cases := []struct {
		err    error
		status int
		code   string
	}{
		{ledger.ErrInvalidBatch, http.StatusBadRequest, "invalid_batch"},
		{ledger.ErrInvalidUser, http.StatusBadRequest, "invalid_user"},
		{domain.ErrInvalidAmount, http.StatusBadRequest, "invalid_amount"},
		{domain.ErrExceedsRemaining, http.StatusBadRequest, "exceeds_remaining"},
		{domain.ErrNotRepayable, http.StatusBadRequest, "not_repayable"},
		{ledger.ErrNotResponsible, http.StatusForbidden, "not_responsible"},
		{ledger.ErrNotFound, http.StatusNotFound, "not_found"},
		{domain.ErrNotPending, http.StatusConflict, "not_pending"},
		{domain.ErrNotReserved, http.StatusConflict, "not_reserved"},
		{store.ErrConflict, http.StatusConflict, "conflict"},
		{fmt.Errorf("dynamo caiu"), http.StatusInternalServerError, "internal"},
	}
	for _, path := range []string{"/api/expenses/reserve/batch", "/api/expenses/pay/batch", "/api/withdrawals/repay/batch"} {
		for _, c := range cases {
			t.Run(c.code+" "+path, func(t *testing.T) {
				r, svc := setup(t)
				svc.actErr = fmt.Errorf("lote: %w", c.err)
				w := do(r, http.MethodPost, path, `{"items":[{"id":"x","amount":1}]}`)
				assert.Equal(t, c.status, w.Code)
				assert.JSONEq(t, `{"error":"`+c.code+`"}`, w.Body.String())
			})
		}
		t.Run("sem JSON "+path, func(t *testing.T) {
			r, svc := setup(t)
			assert.Equal(t, http.StatusUnsupportedMediaType, do(r, http.MethodPost, path, "").Code)
			assert.Equal(t, http.StatusBadRequest, do(r, http.MethodPost, path, `{`).Code)
			assert.Empty(t, svc.batches)
		})
	}
}

// Um lote cheio, com os IDs mais longos (ocorrência gravada de uma fixa) e o
// valor no teto, cabe no limite do corpo.
func TestFullBatchFitsTheBody(t *testing.T) {
	r, svc := setup(t)
	items := make([]string, ledger.MaxBatch)
	for i := range items {
		items[i] = fmt.Sprintf(`{"id":"occ#%026d@2026-12-18","amount":%d}`, i, domain.MaxAmount)
	}
	w := do(r, http.MethodPost, "/api/expenses/reserve/batch", `{"user_id":"userA","items":[`+strings.Join(items, ",")+`]}`)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	assert.JSONEq(t, `{"count":30}`, w.Body.String())
	assert.Len(t, svc.batches, 1)
}

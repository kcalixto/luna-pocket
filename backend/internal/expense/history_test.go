package expense_test

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/ledger"
)

type historyCall struct {
	filter ledger.HistoryFilter
	cursor string
	limit  int
}

// History guarda o pedido e devolve a página montada no teste (a regra está
// testada no domínio e no ledger).
func (s *stubService) History(_ context.Context, f ledger.HistoryFilter, cursor string, limit int) (ledger.HistoryPage, error) {
	s.historyCalls = append(s.historyCalls, historyCall{f, cursor, limit})
	return s.historyPage, s.historyErr
}

func TestHistory(t *testing.T) {
	r, svc := setup(t)
	l := domain.NewLedger(svc.data.Transactions)
	var gas domain.Entry
	for _, e := range svc.data.Expenses {
		if e.ID == "gas" {
			gas = e
		}
	}
	far := domain.ViewWithdrawal(svc.data.Withdrawals[0], l)
	at := time.Date(2026, 12, 17, 2, 0, 0, 123, time.UTC)
	svc.historyPage = ledger.HistoryPage{
		Items: []ledger.HistoryLine{
			{
				HistoryItem: domain.HistoryItem{
					Transaction: domain.Transaction{ID: "rev#tx-gas-reservation", Kind: domain.KindReversal, Delta: -13000, Date: today, CreatedAt: at, ExpenseID: "gas", ReversesID: "tx-gas-reservation"},
					PersonID:    "userA", ReversesKind: domain.KindReservation,
				},
				Name: "Gás", CategoryID: "contas", Installment: &domain.Installment{N: 4, Of: 10},
			},
			{
				HistoryItem: domain.HistoryItem{
					Transaction: domain.Transaction{ID: "tx-farmacia-withdrawal", Kind: domain.KindWithdrawal, Delta: -20000, Date: domain.MustDate("2026-12-02"), UserID: "userA", WithdrawalID: "farmacia"},
					PersonID:    "userA", Reversed: true,
				},
				Name: "Farmácia", CategoryID: "saude", Deleted: true,
			},
		},
		Expenses:    map[string]domain.ExpenseView{"gas": domain.ViewExpense(gas, l, today)},
		Withdrawals: map[string]domain.WithdrawalView{"farmacia": far},
		NextCursor:  "tx-farmacia-withdrawal",
	}

	w := do(r, http.MethodGet, "/api/history", "")
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	assert.Equal(t, []historyCall{{limit: 50}}, svc.historyCalls)

	var got struct {
		Items       []map[string]any          `json:"items"`
		Expenses    map[string]map[string]any `json:"expenses"`
		Withdrawals map[string]map[string]any `json:"withdrawals"`
		NextCursor  string                    `json:"next_cursor"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &got))
	require.Len(t, got.Items, 2)
	assert.Equal(t, map[string]any{
		"id": "rev#tx-gas-reservation", "kind": "reversal", "amount": float64(-13000), "date": "2026-12-16",
		"created_at": "2026-12-17T02:00:00.000000123Z", "user_id": "userA", "expense_id": "gas",
		"reverses_id": "tx-gas-reservation", "reverses_kind": "reservation", "reversed": false,
		"name": "Gás", "installment": map[string]any{"n": float64(4), "of": float64(10)}, "category_id": "contas", "deleted": false,
	}, got.Items[0])
	assert.Equal(t, map[string]any{
		"id": "tx-farmacia-withdrawal", "kind": "withdrawal", "amount": float64(-20000), "date": "2026-12-02",
		"user_id": "userA", "withdrawal_id": "farmacia", "reversed": true,
		"name": "Farmácia", "category_id": "saude", "deleted": true,
	}, got.Items[1])
	assert.Equal(t, "reserved", got.Expenses["gas"]["status"])
	assert.Equal(t, "userA", got.Expenses["gas"]["effective_user_id"])
	assert.Equal(t, float64(15000), got.Withdrawals["farmacia"]["repaid"])
	assert.Equal(t, "tx-farmacia-withdrawal", got.NextCursor)
}

func TestHistoryEmptyPage(t *testing.T) {
	r, svc := setup(t)
	svc.historyPage = ledger.HistoryPage{}
	w := do(r, http.MethodGet, "/api/history", "")
	require.Equal(t, http.StatusOK, w.Code)
	assert.JSONEq(t, `{"items":[],"expenses":{},"withdrawals":{},"next_cursor":""}`, w.Body.String())
}

func TestHistoryQuery(t *testing.T) {
	r, svc := setup(t)
	w := do(r, http.MethodGet, "/api/history?kind=reversal&user=userB&cursor=rev%23tx-x&limit=10", "")
	require.Equal(t, http.StatusOK, w.Code)
	assert.Equal(t, []historyCall{{filter: ledger.HistoryFilter{Kind: domain.KindReversal, UserID: "userB"}, cursor: "rev#tx-x", limit: 10}}, svc.historyCalls)
}

func TestHistoryErrors(t *testing.T) {
	tests := []struct {
		name  string
		query string
		err   error
		code  string
	}{
		{"tipo desconhecido", "?kind=income", nil, "invalid_kind"},
		{"limite zero", "?limit=0", nil, "invalid_limit"},
		{"limite acima de 100", "?limit=101", nil, "invalid_limit"},
		{"limite não numérico", "?limit=x", nil, "invalid_limit"},
		{"cursor desconhecido", "?cursor=nao-existe", ledger.ErrInvalidCursor, "invalid_cursor"},
		{"pessoa desconhecida", "?user=userC", ledger.ErrInvalidUser, "invalid_user"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r, svc := setup(t)
			svc.historyErr = tt.err
			w := do(r, http.MethodGet, "/api/history"+tt.query, "")
			require.Equal(t, http.StatusBadRequest, w.Code)
			assert.JSONEq(t, `{"error":"`+tt.code+`"}`, w.Body.String())
			if tt.err == nil {
				assert.Empty(t, svc.historyCalls, "não chega ao serviço")
			}
		})
	}
}

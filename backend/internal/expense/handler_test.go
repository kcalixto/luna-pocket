package expense_test

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/expense"
	"github.com/kcalixto/luna-pocket/backend/internal/ledger"
	"github.com/kcalixto/luna-pocket/backend/internal/seed"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

var today = domain.MustDate("2026-12-16")

// stubService guarda o que chegou e monta as contas a pagar direto do seed,
// com as mesmas funções do domínio que o ledger usa.
type stubService struct {
	data      seed.Data
	created   []domain.NewExpense
	createErr error
	billsUser string
}

func (s *stubService) CreateExpense(_ context.Context, in domain.NewExpense) (int, error) {
	if s.createErr != nil {
		return 0, s.createErr
	}
	s.created = append(s.created, in)
	if in.Frequency == domain.FrequencyInstallment {
		return in.Installments, nil
	}
	return 1, nil
}

func (s *stubService) Bills(_ context.Context, userID string, m domain.Month) ([]domain.Bill, error) {
	s.billsUser = userID
	l := domain.NewLedger(s.data.Transactions)
	var views []domain.ExpenseView
	for _, e := range domain.OccurrencesBetween(s.data.ExpenseRecurring, s.data.Expenses, domain.MustMonth("2026-01"), m) {
		views = append(views, domain.ViewExpense(e, l, today))
	}
	var wds []domain.WithdrawalView
	for _, w := range s.data.Withdrawals {
		wds = append(wds, domain.ViewWithdrawal(w, l))
	}
	return domain.BillsToPay(userID, m, today, views, wds), nil
}

func setup(t *testing.T) (*gin.Engine, *stubService) {
	t.Helper()
	data, err := seed.LoadFile("../../../docs/handoff/mock/seed.json")
	require.NoError(t, err)
	svc := &stubService{data: data}
	gin.SetMode(gin.TestMode)
	h := expense.NewHandler(svc, func(*gin.Context) string { return "userA" })
	r := gin.New()
	r.POST("/api/expenses", h.Create)
	r.GET("/api/bills", h.Bills)
	return r, svc
}

func do(r *gin.Engine, method, path, body string) *httptest.ResponseRecorder {
	var req *http.Request
	if body == "" {
		req = httptest.NewRequest(method, path, nil)
	} else {
		req = httptest.NewRequest(method, path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
	}
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func TestCreate(t *testing.T) {
	r, svc := setup(t)
	w := do(r, http.MethodPost, "/api/expenses", `{"frequency":"installment","amount":450000,"date":"2026-12-15",
		"name":"Sofá","description":"da sala","category_id":"moveis","responsible_user_id":"userB","installments":10}`)
	require.Equal(t, http.StatusCreated, w.Code, w.Body.String())
	assert.JSONEq(t, `{"count":10}`, w.Body.String())
	assert.Equal(t, []domain.NewExpense{{
		Frequency: domain.FrequencyInstallment, Amount: 450000, Date: domain.MustDate("2026-12-15"),
		Name: "Sofá", Description: "da sala", CategoryID: "moveis", ResponsibleUserID: "userB", Installments: 10,
	}}, svc.created)
}

func TestCreateErrors(t *testing.T) {
	body := `{"frequency":"single","amount":100,"date":"2026-12-15","name":"X","category_id":"moveis","responsible_user_id":"userA"}`
	tests := []struct {
		name     string
		body     string
		err      error
		want     int
		wantBody string
	}{
		{"sem JSON", "", nil, http.StatusUnsupportedMediaType, `{"error":"unsupported_media_type"}`},
		{"JSON quebrado", `{`, nil, http.StatusBadRequest, `{"error":"invalid_body"}`},
		{"valor quebrado", strings.Replace(body, `100`, `1.5`, 1), nil, http.StatusBadRequest, `{"error":"invalid_body"}`},
		{"data inválida", strings.Replace(body, `2026-12-15`, `2026-02-30`, 1), nil, http.StatusBadRequest, `{"error":"invalid_date"}`},
		{"data vazia", strings.Replace(body, `2026-12-15`, ``, 1), domain.ErrInvalidDate, http.StatusBadRequest, `{"error":"invalid_date"}`},
		{"frequência", body, domain.ErrInvalidFrequency, http.StatusBadRequest, `{"error":"invalid_frequency"}`},
		{"valor", body, domain.ErrInvalidAmount, http.StatusBadRequest, `{"error":"invalid_amount"}`},
		{"nome", body, domain.ErrInvalidName, http.StatusBadRequest, `{"error":"invalid_name"}`},
		{"descrição", body, domain.ErrInvalidDescription, http.StatusBadRequest, `{"error":"invalid_description"}`},
		{"parcelas", body, domain.ErrInvalidInstallments, http.StatusBadRequest, `{"error":"invalid_installments"}`},
		{"responsável", body, ledger.ErrInvalidResponsible, http.StatusBadRequest, `{"error":"invalid_responsible"}`},
		{"categoria", body, fmt.Errorf("nova despesa: %w", ledger.ErrInvalidCategory), http.StatusBadRequest, `{"error":"invalid_category"}`},
		{"conflito", body, store.ErrConflict, http.StatusConflict, `{"error":"conflict"}`},
		{"falha", body, fmt.Errorf("dynamo caiu"), http.StatusInternalServerError, `{"error":"internal"}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r, svc := setup(t)
			svc.createErr = tt.err
			w := do(r, http.MethodPost, "/api/expenses", tt.body)
			assert.Equal(t, tt.want, w.Code)
			assert.JSONEq(t, tt.wantBody, w.Body.String())
		})
	}
}

func TestBillsOnSeed(t *testing.T) {
	r, svc := setup(t)
	w := do(r, http.MethodGet, "/api/bills?month=2026-12", "")
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	assert.Equal(t, "userA", svc.billsUser)

	var raw []struct {
		Kind       string         `json:"kind"`
		Expense    map[string]any `json:"expense"`
		Withdrawal map[string]any `json:"withdrawal"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &raw))
	got := make([]map[string]map[string]any, len(raw))
	var names []string
	for i, b := range raw {
		got[i] = map[string]map[string]any{"expense": b.Expense, "withdrawal": b.Withdrawal}
		switch b.Kind {
		case "expense":
			assert.Nil(t, b.Withdrawal)
			names = append(names, b.Expense["name"].(string))
		case "withdrawal":
			assert.Nil(t, b.Expense)
			names = append(names, "saque:"+b.Withdrawal["description"].(string))
		default:
			t.Fatalf("kind inesperado: %v", b.Kind)
		}
	}
	require.Len(t, names, 6)
	assert.Equal(t, []string{"Luz", "Gás", "Sofá", "Streaming", "Internet"}, names[:5])
	assert.True(t, strings.HasPrefix(names[5], "saque:"), names[5])

	for i, name := range []string{"Luz", "Gás", "Sofá"} {
		assert.Equal(t, true, got[i]["expense"]["overdue"], name)
	}
	assert.Equal(t, false, got[3]["expense"]["overdue"])

	gas, _ := json.Marshal(got[1]["expense"])
	assert.JSONEq(t, `{"id":"gas","name":"Gás","description":"","date":"2026-12-14","frequency":"single",
		"category_id":"contas","amount":13000,"responsible_user_id":"userB","status":"reserved","overdue":true,
		"effective_user_id":"userA","effective_amount":13000}`, string(gas))

	sofa := got[2]["expense"]
	assert.Equal(t, map[string]any{"n": float64(3), "of": float64(10)}, sofa["installment"])
	assert.Equal(t, "pending", sofa["status"])

	wd, _ := json.Marshal(got[5]["withdrawal"])
	assert.NotContains(t, string(wd), "pending")
	for _, k := range []string{"id", "date", "description", "category_id", "amount", "responsible_user_id", "repaid", "remaining"} {
		assert.Contains(t, got[5]["withdrawal"], k)
	}
}

func TestBillsInvalidMonth(t *testing.T) {
	for _, q := range []string{"", "?month=2026-13", "?month=dez"} {
		r, _ := setup(t)
		w := do(r, http.MethodGet, "/api/bills"+q, "")
		assert.Equal(t, http.StatusBadRequest, w.Code, q)
		assert.JSONEq(t, `{"error":"invalid_month"}`, w.Body.String(), q)
	}
}

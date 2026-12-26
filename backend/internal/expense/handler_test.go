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
	actErr    error
	actions   []string // "reserve:<id>:<user>:<amount>", "pay:<id>:<amount>", "undo:<id>"
	balance   int64
	edits     []editCall
	deletes   []string // "<id>:<scope>"
	// receita
	createdIncomes []domain.NewExpense
	incomeEdits    []editCall
	incomeDeletes  []string
	monthAsked     domain.Month
	// saque
	wdCalls  []string // "create:<desc>:<user>", "repay:<user>:<id>:<amount>", "undo:<user>:<id>", "edit:<user>:<id>:<amount>", "delete:<user>:<id>"
	wdCreate domain.NewWithdrawal
	wdEdit   domain.WithdrawalEdit
	// histórico
	historyCalls []historyCall
	historyPage  ledger.HistoryPage
	historyErr   error
	// sobras (feature 20)
	leftovers    int64
	leftoversErr error
	// lotes (feature 25): "reserve:<user> <id>=<amount> ...", "pay ...", "repay:<user> ..."
	batches []string
}

type editCall struct {
	id    string
	scope domain.Scope
	in    domain.ExpenseEdit
}

// EditExpense devolve a despesa do seed com os campos novos (a regra da
// edição está testada no domínio e no ledger).
func (s *stubService) EditExpense(_ context.Context, id string, scope domain.Scope, in domain.ExpenseEdit) (domain.ExpenseView, error) {
	s.edits = append(s.edits, editCall{id, scope, in})
	if s.actErr != nil {
		return domain.ExpenseView{}, s.actErr
	}
	for _, e := range s.data.Expenses {
		if e.ID == id {
			e.Amount, e.Date, e.Name, e.Description = in.Amount, in.Date, in.Name, in.Description
			e.CategoryID, e.ResponsibleUserID = in.CategoryID, in.ResponsibleUserID
			return domain.ViewExpense(e, domain.NewLedger(s.data.Transactions), today), nil
		}
	}
	return domain.ExpenseView{}, ledger.ErrNotFound
}

func (s *stubService) DeleteExpense(_ context.Context, id string, scope domain.Scope) error {
	s.deletes = append(s.deletes, id+":"+string(scope))
	return s.actErr
}

// act aplica a ação do domínio sobre o seed, como o ledger faz (fantasma
// gravada com o ID occ#...), e devolve a despesa depois dela.
func (s *stubService) act(id string, do func(domain.ExpenseView) (domain.Transaction, error)) (domain.ExpenseView, error) {
	if s.actErr != nil {
		return domain.ExpenseView{}, s.actErr
	}
	all := domain.OccurrencesBetween(s.data.ExpenseRecurring, s.data.Expenses, domain.MustMonth("2026-01"), domain.MustMonth("2027-12"))
	for _, e := range all {
		if e.ID != id {
			continue
		}
		if e.IsGhost() {
			e = domain.Materialize(e)
		}
		tx, err := do(domain.ViewExpense(e, domain.NewLedger(s.data.Transactions), today))
		if err != nil {
			return domain.ExpenseView{}, err
		}
		if e.ID != id { // fantasma gravada agora
			s.data.Expenses = append(s.data.Expenses, e)
		}
		s.data.Transactions = append(s.data.Transactions, tx)
		return domain.ViewExpense(e, domain.NewLedger(s.data.Transactions), today), nil
	}
	return domain.ExpenseView{}, ledger.ErrNotFound
}

func (s *stubService) Reserve(_ context.Context, id, userID string, amount int64) (domain.ExpenseView, error) {
	s.actions = append(s.actions, fmt.Sprintf("reserve:%s:%s:%d", id, userID, amount))
	return s.act(id, func(v domain.ExpenseView) (domain.Transaction, error) {
		return domain.Reserve(v, userID, amount, today, func() string { return "tx-novo-r" })
	})
}

func (s *stubService) Pay(_ context.Context, id string, amount int64) (domain.ExpenseView, error) {
	s.actions = append(s.actions, fmt.Sprintf("pay:%s:%d", id, amount))
	return s.act(id, func(v domain.ExpenseView) (domain.Transaction, error) {
		return domain.Pay(v, amount, today, func() string { return "tx-novo-p" })
	})
}

func (s *stubService) Undo(_ context.Context, id string) (domain.ExpenseView, error) {
	s.actions = append(s.actions, "undo:"+id)
	return s.act(id, func(v domain.ExpenseView) (domain.Transaction, error) {
		return domain.Undo(v, today, func() string { return "tx-novo-u" })
	})
}

func (s *stubService) Balance(context.Context) (int64, error) {
	if s.actErr != nil {
		return 0, s.actErr
	}
	return s.balance, nil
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
	if userID != "userA" && userID != "userB" && userID != domain.AllUsers {
		return nil, ledger.ErrInvalidUser
	}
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
	r.POST("/api/expenses/reserve", h.Reserve)
	r.POST("/api/expenses/pay", h.Pay)
	r.POST("/api/expenses/undo", h.Undo)
	r.GET("/api/balance", h.Balance)
	r.PUT("/api/expenses", h.Edit)
	r.GET("/api/month", h.Month)
	r.POST("/api/incomes", h.CreateIncome)
	r.PUT("/api/incomes", h.EditIncome)
	r.POST("/api/incomes/delete", h.DeleteIncome)
	r.POST("/api/expenses/delete", h.Delete)
	r.POST("/api/withdrawals", h.CreateWithdrawal)
	r.PUT("/api/withdrawals", h.EditWithdrawal)
	r.POST("/api/withdrawals/delete", h.DeleteWithdrawal)
	r.POST("/api/withdrawals/repay", h.Repay)
	r.POST("/api/withdrawals/undo", h.UndoRepayment)
	r.GET("/api/history", h.History)
	r.GET("/api/leftovers", h.Leftovers)
	r.POST("/api/expenses/reserve/batch", h.ReserveMany)
	r.POST("/api/expenses/pay/batch", h.PayMany)
	r.POST("/api/withdrawals/repay/batch", h.RepayMany)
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
			names = append(names, "saque:"+b.Withdrawal["name"].(string))
		default:
			t.Fatalf("kind inesperado: %v", b.Kind)
		}
	}
	require.Len(t, names, 6)
	assert.Equal(t, []string{"Luz", "Gás", "Sofá", "Streaming", "Internet"}, names[:5])
	assert.Equal(t, "saque:Farmácia", names[5])

	for i, name := range []string{"Luz", "Gás", "Sofá"} {
		assert.Equal(t, true, got[i]["expense"]["overdue"], name)
	}
	assert.Equal(t, false, got[3]["expense"]["overdue"])

	gas, _ := json.Marshal(got[1]["expense"])
	assert.JSONEq(t, `{"id":"gas","name":"Gás","description":"","date":"2026-12-14","frequency":"single",
		"category_id":"contas","amount":13000,"responsible_user_id":"userB","status":"reserved","overdue":true,
		"effective_user_id":"userA","effective_amount":13000,
		"reservation":{"user_id":"userA","amount":13000,"date":"2026-12-13"}}`, string(gas))

	sofa := got[2]["expense"]
	assert.Equal(t, map[string]any{"n": float64(3), "of": float64(10)}, sofa["installment"])
	assert.Equal(t, "pending", sofa["status"])

	wd, _ := json.Marshal(got[5]["withdrawal"])
	assert.NotContains(t, string(wd), "pending")
	for _, k := range []string{"id", "date", "name", "description", "category_id", "amount", "responsible_user_id", "repaid", "remaining"} {
		assert.Contains(t, got[5]["withdrawal"], k)
	}
}

func TestBillsOfAnotherUser(t *testing.T) {
	r, svc := setup(t)
	w := do(r, http.MethodGet, "/api/bills?month=2026-12&user=userB", "")
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	assert.Equal(t, "userB", svc.billsUser, "a home de UserB, vista por UserA")

	w = do(r, http.MethodGet, "/api/bills?month=2026-12&user=fulano", "")
	assert.Equal(t, http.StatusBadRequest, w.Code)
	assert.JSONEq(t, `{"error":"invalid_user"}`, w.Body.String())
}

// A Gestão (feature 13): ?user=all são as contas dos dois.
func TestBillsOfEveryone(t *testing.T) {
	r, svc := setup(t)
	w := do(r, http.MethodGet, "/api/bills?month=2026-12&user=all", "")
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	assert.Equal(t, domain.AllUsers, svc.billsUser)
	var raw []struct {
		Kind string `json:"kind"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &raw))
	assert.Len(t, raw, 10, "8 despesas dos dois e 2 saques")
}

func TestBillsInvalidMonth(t *testing.T) {
	for _, q := range []string{"", "?month=2026-13", "?month=dez"} {
		r, _ := setup(t)
		w := do(r, http.MethodGet, "/api/bills"+q, "")
		assert.Equal(t, http.StatusBadRequest, w.Code, q)
		assert.JSONEq(t, `{"error":"invalid_month"}`, w.Body.String(), q)
	}
}

// expenseOf lê o {expense} da resposta das ações.
func expenseOf(t *testing.T, w *httptest.ResponseRecorder) map[string]any {
	t.Helper()
	var out struct {
		Expense map[string]any `json:"expense"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &out), w.Body.String())
	require.NotNil(t, out.Expense, w.Body.String())
	return out.Expense
}

func TestReserve(t *testing.T) {
	r, svc := setup(t)
	w := do(r, http.MethodPost, "/api/expenses/reserve", `{"id":"luz","amount":21000,"user_id":"userB"}`)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	assert.Equal(t, []string{"reserve:luz:userB:21000"}, svc.actions)
	e := expenseOf(t, w)
	assert.Equal(t, "reserved", e["status"])
	assert.Equal(t, "userB", e["effective_user_id"], "a pessoa efetiva é quem separou")
	assert.Equal(t, map[string]any{"user_id": "userB", "amount": float64(21000), "date": "2026-12-16"}, e["reservation"])
	assert.NotContains(t, e, "payment")
}

// A fantasma vem com o ID da lista e volta gravada como occ#.
func TestReserveGhost(t *testing.T) {
	r, svc := setup(t)
	w := do(r, http.MethodPost, "/api/expenses/reserve", `{"id":"streaming@2026-12-18","amount":5590,"user_id":"userA"}`)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	assert.Equal(t, []string{"reserve:streaming@2026-12-18:userA:5590"}, svc.actions)
	assert.Equal(t, "occ#streaming@2026-12-18", expenseOf(t, w)["id"])

	// e o occ# serve para pagar depois
	w = do(r, http.MethodPost, "/api/expenses/pay", `{"id":"occ#streaming@2026-12-18","amount":5590}`)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	assert.Equal(t, "pay:occ#streaming@2026-12-18:5590", svc.actions[1])
}

func TestPayAndUndo(t *testing.T) {
	r, svc := setup(t)
	// o Gás é de UserB, separado por UserA: UserA paga, e pagar mais que o separado vale
	w := do(r, http.MethodPost, "/api/expenses/pay", `{"id":"gas","amount":15000}`)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	e := expenseOf(t, w)
	assert.Equal(t, "paid", e["status"])
	assert.Equal(t, float64(15000), e["effective_amount"])
	assert.Equal(t, map[string]any{"amount": float64(15000), "date": "2026-12-16"}, e["payment"])

	w = do(r, http.MethodPost, "/api/expenses/undo", `{"id":"gas"}`)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	e = expenseOf(t, w)
	assert.Equal(t, "reserved", e["status"])
	assert.NotContains(t, e, "payment")
	assert.Equal(t, []string{"pay:gas:15000", "undo:gas"}, svc.actions)
}

func TestCreatedAtInTheJSON(t *testing.T) {
	r, svc := setup(t)
	for i := range svc.data.Expenses {
		if svc.data.Expenses[i].ID == "luz" {
			svc.data.Expenses[i].CreatedAt = domain.MustDate("2026-12-01")
		}
	}
	w := do(r, http.MethodPost, "/api/expenses/reserve", `{"id":"luz","amount":21000,"user_id":"userA"}`)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	assert.Equal(t, "2026-12-01", expenseOf(t, w)["created_at"])

	// a lista também traz o campo
	w = do(r, http.MethodGet, "/api/bills?month=2026-12", "")
	require.Equal(t, http.StatusOK, w.Code)
	var bills []struct {
		Expense map[string]any `json:"expense"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &bills))
	assert.Equal(t, "2026-12-01", bills[0].Expense["created_at"], "Luz")
	assert.NotContains(t, bills[1].Expense, "created_at", "Gás, do seed")

	w = do(r, http.MethodPost, "/api/expenses/pay", `{"id":"internet","amount":12000}`)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	assert.NotContains(t, expenseOf(t, w), "created_at", "sem data, sem o campo")
}

func TestActionErrors(t *testing.T) {
	tests := []struct {
		name     string
		path     string
		body     string
		err      error
		want     int
		wantBody string
	}{
		{"separar sem JSON", "/api/expenses/reserve", "", nil, http.StatusUnsupportedMediaType, `{"error":"unsupported_media_type"}`},
		{"separar JSON quebrado", "/api/expenses/reserve", `{`, nil, http.StatusBadRequest, `{"error":"invalid_body"}`},
		{"pagar sem JSON", "/api/expenses/pay", "", nil, http.StatusUnsupportedMediaType, `{"error":"unsupported_media_type"}`},
		{"desfazer sem JSON", "/api/expenses/undo", "", nil, http.StatusUnsupportedMediaType, `{"error":"unsupported_media_type"}`},
		{"sem id", "/api/expenses/undo", `{}`, nil, http.StatusNotFound, `{"error":"not_found"}`},
		{"valor", "/api/expenses/reserve", `{"id":"luz","amount":0,"user_id":"userA"}`, nil, http.StatusBadRequest, `{"error":"invalid_amount"}`},
		{"valor acima do teto", "/api/expenses/pay", `{"id":"gas","amount":1000000001}`, nil, http.StatusBadRequest, `{"error":"invalid_amount"}`},
		{"usuário", "/api/expenses/reserve", `{"id":"luz","amount":1,"user_id":"userC"}`, ledger.ErrInvalidUser, http.StatusBadRequest, `{"error":"invalid_user"}`},
		{"não existe", "/api/expenses/undo", `{"id":"nada"}`, nil, http.StatusNotFound, `{"error":"not_found"}`},
		{"já separada", "/api/expenses/reserve", `{"id":"gas","amount":1,"user_id":"userA"}`, nil, http.StatusConflict, `{"error":"not_pending"}`},
		{"pagar pendente", "/api/expenses/pay", `{"id":"luz","amount":1}`, nil, http.StatusConflict, `{"error":"not_reserved"}`},
		{"nada a desfazer", "/api/expenses/undo", `{"id":"luz"}`, nil, http.StatusConflict, `{"error":"nothing_to_undo"}`},
		{"conflito", "/api/expenses/undo", `{"id":"luz"}`, store.ErrConflict, http.StatusConflict, `{"error":"conflict"}`},
		{"falha", "/api/expenses/undo", `{"id":"luz"}`, fmt.Errorf("dynamo caiu"), http.StatusInternalServerError, `{"error":"internal"}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r, svc := setup(t)
			svc.actErr = tt.err
			w := do(r, http.MethodPost, tt.path, tt.body)
			assert.Equal(t, tt.want, w.Code)
			assert.JSONEq(t, tt.wantBody, w.Body.String())
		})
	}
}

func TestBalance(t *testing.T) {
	r, svc := setup(t)
	svc.balance = 83740
	w := do(r, http.MethodGet, "/api/balance", "")
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	assert.JSONEq(t, `{"balance":83740}`, w.Body.String())

	svc.actErr = fmt.Errorf("dynamo caiu")
	w = do(r, http.MethodGet, "/api/balance", "")
	assert.Equal(t, http.StatusInternalServerError, w.Code)
}

func TestEdit(t *testing.T) {
	r, svc := setup(t)
	w := do(r, http.MethodPut, "/api/expenses", `{"id":"luz","scope":"only_this","amount":22000,"date":"2026-12-11",`+
		`"name":"Energia","description":"conta nova","category_id":"contas","responsible_user_id":"userA"}`)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	require.Len(t, svc.edits, 1)
	e := svc.edits[0]
	assert.Equal(t, "luz", e.id)
	assert.Equal(t, domain.ScopeOnlyThis, e.scope)
	assert.Equal(t, domain.ExpenseEdit{
		Amount: 22000, Date: domain.MustDate("2026-12-11"), Name: "Energia", Description: "conta nova",
		CategoryID: "contas", ResponsibleUserID: "userA",
	}, e.in)

	var body struct {
		Expense map[string]any `json:"expense"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &body))
	assert.Equal(t, "Energia", body.Expense["name"])
	assert.InDelta(t, 22000, body.Expense["amount"], 0)
	assert.Equal(t, "2026-12-11", body.Expense["date"])
}

func TestEditErrors(t *testing.T) {
	valid := `{"id":"luz","scope":"","amount":22000,"date":"2026-12-11","name":"Luz","category_id":"contas","responsible_user_id":"userA"}`
	tests := []struct {
		name   string
		body   string
		err    error
		status int
		code   string
	}{
		{"data inválida", `{"id":"luz","date":"11/12/2026"}`, nil, http.StatusBadRequest, "invalid_date"},
		{"sem JSON", "", nil, http.StatusUnsupportedMediaType, "unsupported_media_type"},
		{"alcance", valid, domain.ErrInvalidScope, http.StatusBadRequest, "invalid_scope"},
		{"data em outro mês", valid, domain.ErrDateOutsideMonth, http.StatusBadRequest, "date_outside_month"},
		{"valor", valid, domain.ErrInvalidAmount, http.StatusBadRequest, "invalid_amount"},
		{"categoria", valid, ledger.ErrInvalidCategory, http.StatusBadRequest, "invalid_category"},
		{"não existe", valid, ledger.ErrNotFound, http.StatusNotFound, "not_found"},
		{"conflito", valid, store.ErrConflict, http.StatusConflict, "conflict"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r, svc := setup(t)
			svc.actErr = tt.err
			w := do(r, http.MethodPut, "/api/expenses", tt.body)
			assert.Equal(t, tt.status, w.Code)
			assert.JSONEq(t, fmt.Sprintf(`{"error":%q}`, tt.code), w.Body.String())
		})
	}
}

func TestDelete(t *testing.T) {
	r, svc := setup(t)
	w := do(r, http.MethodPost, "/api/expenses/delete", `{"id":"occ#streaming@2026-12-18","scope":"this_and_following"}`)
	assert.Equal(t, http.StatusNoContent, w.Code, w.Body.String())
	assert.Empty(t, w.Body.String())
	assert.Equal(t, []string{"occ#streaming@2026-12-18:this_and_following"}, svc.deletes)
}

func TestDeleteErrors(t *testing.T) {
	tests := []struct {
		name   string
		body   string
		err    error
		status int
		code   string
	}{
		{"sem JSON", "", nil, http.StatusUnsupportedMediaType, "unsupported_media_type"},
		{"alcance", `{"id":"sofa"}`, domain.ErrInvalidScope, http.StatusBadRequest, "invalid_scope"},
		{"não existe", `{"id":"x"}`, ledger.ErrNotFound, http.StatusNotFound, "not_found"},
		{"conflito", `{"id":"gas"}`, store.ErrConflict, http.StatusConflict, "conflict"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r, svc := setup(t)
			svc.actErr = tt.err
			w := do(r, http.MethodPost, "/api/expenses/delete", tt.body)
			assert.Equal(t, tt.status, w.Code)
			assert.JSONEq(t, fmt.Sprintf(`{"error":%q}`, tt.code), w.Body.String())
		})
	}
}

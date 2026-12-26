package httpapi_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/httpapi"
)

func TestRouter(t *testing.T) {
	tests := []struct {
		name       string
		stage      string
		method     string
		path       string
		wantStatus int
		wantBody   map[string]string
	}{
		{
			name:       "health devolve ok com o stage de dev",
			stage:      "dev",
			method:     http.MethodGet,
			path:       "/api/health",
			wantStatus: http.StatusOK,
			wantBody:   map[string]string{"status": "ok", "stage": "dev"},
		},
		{
			name:       "health devolve o stage injetado",
			stage:      "prd",
			method:     http.MethodGet,
			path:       "/api/health",
			wantStatus: http.StatusOK,
			wantBody:   map[string]string{"status": "ok", "stage": "prd"},
		},
		{
			name:       "rota desconhecida em /api devolve 404 em JSON",
			stage:      "dev",
			method:     http.MethodGet,
			path:       "/api/nao-existe",
			wantStatus: http.StatusNotFound,
			wantBody:   map[string]string{"error": "not found"},
		},
		{
			name:       "metodo sem rota devolve 404 em JSON",
			stage:      "dev",
			method:     http.MethodPost,
			path:       "/api/health",
			wantStatus: http.StatusNotFound,
			wantBody:   map[string]string{"error": "not found"},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			router := httpapi.NewRouter(httpapi.Config{Stage: tt.stage})

			rec := httptest.NewRecorder()
			req := httptest.NewRequest(tt.method, tt.path, nil)
			router.ServeHTTP(rec, req)

			assert.Equal(t, tt.wantStatus, rec.Code)
			assert.Contains(t, rec.Header().Get("Content-Type"), "application/json")

			var body map[string]string
			require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &body))
			assert.Equal(t, tt.wantBody, body)
		})
	}
}

// stubAuth faz o papel do auth.Handler: sessão válida = header X-Test-Session.
type stubAuth struct{}

func (stubAuth) Login(c *gin.Context)  { c.JSON(http.StatusOK, gin.H{"route": "login"}) }
func (stubAuth) Logout(c *gin.Context) { c.Status(http.StatusNoContent) }
func (stubAuth) Me(c *gin.Context)     { c.JSON(http.StatusOK, gin.H{"route": "me"}) }
func (stubAuth) UpdateProfile(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"route": "update_profile"})
}
func (stubAuth) RequireSession(c *gin.Context) {
	if c.GetHeader("X-Test-Session") == "" {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	c.Next()
}

// stubCategories responde com o nome da rota (o comportamento está testado em
// internal/category).
type stubCategories struct{}

func (stubCategories) reply(c *gin.Context, route string) {
	c.JSON(http.StatusOK, gin.H{"route": route, "id": c.Param("id")})
}
func (s stubCategories) List(c *gin.Context)   { s.reply(c, "list") }
func (s stubCategories) Create(c *gin.Context) { s.reply(c, "create") }
func (s stubCategories) Update(c *gin.Context) { s.reply(c, "update") }
func (s stubCategories) Move(c *gin.Context)   { s.reply(c, "move") }
func (s stubCategories) Delete(c *gin.Context) { s.reply(c, "delete") }

// stubExpenses responde com o nome da rota (comportamento em internal/expense).
type stubExpenses struct{}

func (stubExpenses) Create(c *gin.Context) {
	c.JSON(http.StatusCreated, gin.H{"route": "create_expense"})
}
func (stubExpenses) Bills(c *gin.Context)   { c.JSON(http.StatusOK, gin.H{"route": "bills"}) }
func (stubExpenses) Reserve(c *gin.Context) { c.JSON(http.StatusOK, gin.H{"route": "reserve"}) }
func (stubExpenses) Pay(c *gin.Context)     { c.JSON(http.StatusOK, gin.H{"route": "pay"}) }
func (stubExpenses) Undo(c *gin.Context)    { c.JSON(http.StatusOK, gin.H{"route": "undo"}) }
func (stubExpenses) Balance(c *gin.Context) { c.JSON(http.StatusOK, gin.H{"route": "balance"}) }
func (stubExpenses) Edit(c *gin.Context)    { c.JSON(http.StatusOK, gin.H{"route": "edit"}) }
func (stubExpenses) Delete(c *gin.Context)  { c.JSON(http.StatusOK, gin.H{"route": "delete"}) }
func (stubExpenses) Month(c *gin.Context)   { c.JSON(http.StatusOK, gin.H{"route": "month"}) }
func (stubExpenses) CreateIncome(c *gin.Context) {
	c.JSON(http.StatusCreated, gin.H{"route": "create-income"})
}
func (stubExpenses) EditIncome(c *gin.Context)   { c.JSON(http.StatusOK, gin.H{"route": "edit-income"}) }
func (stubExpenses) DeleteIncome(c *gin.Context) { c.Status(http.StatusNoContent) }
func (stubExpenses) CreateWithdrawal(c *gin.Context) {
	c.JSON(http.StatusCreated, gin.H{"route": "create-withdrawal"})
}
func (stubExpenses) EditWithdrawal(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"route": "edit-withdrawal"})
}
func (stubExpenses) DeleteWithdrawal(c *gin.Context) { c.Status(http.StatusNoContent) }
func (stubExpenses) Repay(c *gin.Context)            { c.JSON(http.StatusOK, gin.H{"route": "repay"}) }
func (stubExpenses) UndoRepayment(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"route": "undo-repayment"})
}

func (stubExpenses) History(c *gin.Context) { c.JSON(http.StatusOK, gin.H{"route": "history"}) }
func (stubExpenses) Leftovers(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"route": "leftovers"})
}

func (stubExpenses) ReserveMany(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"route": "reserve-many"})
}
func (stubExpenses) PayMany(c *gin.Context)   { c.JSON(http.StatusOK, gin.H{"route": "pay-many"}) }
func (stubExpenses) RepayMany(c *gin.Context) { c.JSON(http.StatusOK, gin.H{"route": "repay-many"}) }

func TestRouterWithAuth(t *testing.T) {
	r := httpapi.NewRouter(httpapi.Config{Stage: "dev", Auth: stubAuth{}, Categories: stubCategories{}, Expenses: stubExpenses{}})
	tests := []struct {
		name       string
		method     string
		path       string
		session    bool
		wantStatus int
	}{
		{"health aberto", http.MethodGet, "/api/health", false, http.StatusOK},
		{"login aberto", http.MethodPost, "/api/login", false, http.StatusOK},
		{"me exige sessão", http.MethodGet, "/api/me", false, http.StatusUnauthorized},
		{"me com sessão", http.MethodGet, "/api/me", true, http.StatusOK},
		{"logout exige sessão", http.MethodPost, "/api/logout", false, http.StatusUnauthorized},
		{"editar perfil exige sessão", http.MethodPut, "/api/me", false, http.StatusUnauthorized},
		{"editar perfil com sessão", http.MethodPut, "/api/me", true, http.StatusOK},
		{"categorias exigem sessão", http.MethodGet, "/api/categories", false, http.StatusUnauthorized},
		{"criar categoria exige sessão", http.MethodPost, "/api/categories", false, http.StatusUnauthorized},
		{"editar categoria exige sessão", http.MethodPut, "/api/categories/x", false, http.StatusUnauthorized},
		{"mover exige sessão", http.MethodPost, "/api/categories/x/move", false, http.StatusUnauthorized},
		{"excluir categoria exige sessão", http.MethodDelete, "/api/categories/x", false, http.StatusUnauthorized},
		{"lançar despesa exige sessão", http.MethodPost, "/api/expenses", false, http.StatusUnauthorized},
		{"lançar despesa com sessão", http.MethodPost, "/api/expenses", true, http.StatusCreated},
		{"contas a pagar exigem sessão", http.MethodGet, "/api/bills", false, http.StatusUnauthorized},
		{"contas a pagar com sessão", http.MethodGet, "/api/bills", true, http.StatusOK},
		{"separar exige sessão", http.MethodPost, "/api/expenses/reserve", false, http.StatusUnauthorized},
		{"separar com sessão", http.MethodPost, "/api/expenses/reserve", true, http.StatusOK},
		{"pagar exige sessão", http.MethodPost, "/api/expenses/pay", false, http.StatusUnauthorized},
		{"pagar com sessão", http.MethodPost, "/api/expenses/pay", true, http.StatusOK},
		{"desfazer exige sessão", http.MethodPost, "/api/expenses/undo", false, http.StatusUnauthorized},
		{"desfazer com sessão", http.MethodPost, "/api/expenses/undo", true, http.StatusOK},
		{"saldo exige sessão", http.MethodGet, "/api/balance", false, http.StatusUnauthorized},
		{"saldo com sessão", http.MethodGet, "/api/balance", true, http.StatusOK},
		{"editar exige sessão", http.MethodPut, "/api/expenses", false, http.StatusUnauthorized},
		{"editar com sessão", http.MethodPut, "/api/expenses", true, http.StatusOK},
		{"excluir exige sessão", http.MethodPost, "/api/expenses/delete", false, http.StatusUnauthorized},
		{"excluir com sessão", http.MethodPost, "/api/expenses/delete", true, http.StatusOK},
		{"mês exige sessão", http.MethodGet, "/api/month?month=2026-12", false, http.StatusUnauthorized},
		{"mês com sessão", http.MethodGet, "/api/month?month=2026-12", true, http.StatusOK},
		{"lançar receita exige sessão", http.MethodPost, "/api/incomes", false, http.StatusUnauthorized},
		{"lançar receita com sessão", http.MethodPost, "/api/incomes", true, http.StatusCreated},
		{"editar receita exige sessão", http.MethodPut, "/api/incomes", false, http.StatusUnauthorized},
		{"editar receita com sessão", http.MethodPut, "/api/incomes", true, http.StatusOK},
		{"excluir receita exige sessão", http.MethodPost, "/api/incomes/delete", false, http.StatusUnauthorized},
		{"excluir receita com sessão", http.MethodPost, "/api/incomes/delete", true, http.StatusNoContent},
		{"lançar saque exige sessão", http.MethodPost, "/api/withdrawals", false, http.StatusUnauthorized},
		{"lançar saque com sessão", http.MethodPost, "/api/withdrawals", true, http.StatusCreated},
		{"editar saque exige sessão", http.MethodPut, "/api/withdrawals", false, http.StatusUnauthorized},
		{"editar saque com sessão", http.MethodPut, "/api/withdrawals", true, http.StatusOK},
		{"excluir saque exige sessão", http.MethodPost, "/api/withdrawals/delete", false, http.StatusUnauthorized},
		{"excluir saque com sessão", http.MethodPost, "/api/withdrawals/delete", true, http.StatusNoContent},
		{"restituir exige sessão", http.MethodPost, "/api/withdrawals/repay", false, http.StatusUnauthorized},
		{"restituir com sessão", http.MethodPost, "/api/withdrawals/repay", true, http.StatusOK},
		{"desfazer restituição exige sessão", http.MethodPost, "/api/withdrawals/undo", false, http.StatusUnauthorized},
		{"desfazer restituição com sessão", http.MethodPost, "/api/withdrawals/undo", true, http.StatusOK},
		{"histórico exige sessão", http.MethodGet, "/api/history", false, http.StatusUnauthorized},
		{"histórico com sessão", http.MethodGet, "/api/history", true, http.StatusOK},
		{"sobras exigem sessão", http.MethodGet, "/api/leftovers", false, http.StatusUnauthorized},
		{"sobras com sessão", http.MethodGet, "/api/leftovers", true, http.StatusOK},
		{"separar em lote exige sessão", http.MethodPost, "/api/expenses/reserve/batch", false, http.StatusUnauthorized},
		{"separar em lote com sessão", http.MethodPost, "/api/expenses/reserve/batch", true, http.StatusOK},
		{"pagar em lote exige sessão", http.MethodPost, "/api/expenses/pay/batch", false, http.StatusUnauthorized},
		{"pagar em lote com sessão", http.MethodPost, "/api/expenses/pay/batch", true, http.StatusOK},
		{"restituir em lote exige sessão", http.MethodPost, "/api/withdrawals/repay/batch", false, http.StatusUnauthorized},
		{"restituir em lote com sessão", http.MethodPost, "/api/withdrawals/repay/batch", true, http.StatusOK},
		{"rota desconhecida sem sessão é 401", http.MethodGet, "/api/nao-existe", false, http.StatusUnauthorized},
		{"rota desconhecida com sessão é 404", http.MethodGet, "/api/nao-existe", true, http.StatusNotFound},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req := httptest.NewRequest(tt.method, tt.path, nil)
			if tt.session {
				req.Header.Set("X-Test-Session", "1")
			}
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			assert.Equal(t, tt.wantStatus, w.Code, w.Body.String())
			if w.Code != http.StatusNoContent {
				assert.Equal(t, "application/json; charset=utf-8", w.Header().Get("Content-Type"))
			}
		})
	}
}

// O Gin não confia em X-Forwarded-For (falsificável pelo cliente).
func TestRouterTrustsNoProxy(t *testing.T) {
	r := httpapi.NewRouter(httpapi.Config{Stage: "dev"})
	var ip string
	r.GET("/api/ip", func(c *gin.Context) { ip = c.ClientIP() })
	req := httptest.NewRequest(http.MethodGet, "/api/ip", nil)
	req.RemoteAddr = "10.0.0.1:1234"
	req.Header.Set("X-Forwarded-For", "6.6.6.6")
	r.ServeHTTP(httptest.NewRecorder(), req)
	assert.Equal(t, "10.0.0.1", ip)
}

// Só o CloudFront conhece o header de origem: a URL execute-api direta é
// recusada antes de qualquer rota (inclusive o health).
func TestRouterRequiresOriginSecret(t *testing.T) {
	r := httpapi.NewRouter(httpapi.Config{Stage: "dev", Auth: stubAuth{}, OriginSecret: "segredo-de-teste"}) // #nosec G101 -- valor de teste
	tests := []struct {
		name   string
		header string
		want   int
	}{
		{"sem o header", "", http.StatusForbidden},
		{"header errado", "outro", http.StatusForbidden},
		{"header certo", "segredo-de-teste", http.StatusOK},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/api/health", nil)
			if tt.header != "" {
				req.Header.Set("X-Luna-Origin", tt.header)
			}
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			assert.Equal(t, tt.want, w.Code)
		})
	}
	// rota inexistente também é 403 sem o header (nada é revelado)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/nao-existe", nil))
	assert.Equal(t, http.StatusForbidden, w.Code)
}

func TestCategoryRoutes(t *testing.T) {
	r := httpapi.NewRouter(httpapi.Config{Stage: "dev", Auth: stubAuth{}, Categories: stubCategories{}})
	tests := []struct{ method, path, route, id string }{
		{http.MethodGet, "/api/categories", "list", ""},
		{http.MethodPost, "/api/categories", "create", ""},
		{http.MethodPut, "/api/categories/moveis", "update", "moveis"},
		{http.MethodPost, "/api/categories/moveis/move", "move", "moveis"},
		{http.MethodDelete, "/api/categories/moveis", "delete", "moveis"},
	}
	for _, tt := range tests {
		t.Run(tt.method+" "+tt.path, func(t *testing.T) {
			req := httptest.NewRequest(tt.method, tt.path, nil)
			req.Header.Set("X-Test-Session", "1")
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			require.Equal(t, http.StatusOK, w.Code)
			assert.JSONEq(t, `{"route":"`+tt.route+`","id":"`+tt.id+`"}`, w.Body.String())
		})
	}
}

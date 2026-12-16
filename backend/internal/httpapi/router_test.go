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
func (stubAuth) RequireSession(c *gin.Context) {
	if c.GetHeader("X-Test-Session") == "" {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	c.Next()
}

func TestRouterWithAuth(t *testing.T) {
	r := httpapi.NewRouter(httpapi.Config{Stage: "dev", Auth: stubAuth{}})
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

// O Gin não confia em X-Forwarded-For (o IP vem do CloudFront-Viewer-Address).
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

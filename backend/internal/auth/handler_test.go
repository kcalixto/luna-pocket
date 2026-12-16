package auth_test

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/auth"
)

// engine monta as rotas como o httpapi monta: login aberto, o resto atrás
// do RequireSession.
func engine(h *auth.Handler) *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	_ = r.SetTrustedProxies(nil)
	api := r.Group("/api")
	api.POST("/login", h.Login)
	private := api.Group("", h.RequireSession)
	private.GET("/me", h.Me)
	private.POST("/logout", h.Logout)
	return r
}

func do(r http.Handler, method, path, body string, headers map[string]string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

var jsonCT = map[string]string{"Content-Type": "application/json"}

func login(t *testing.T, r http.Handler, password string, extra map[string]string) *httptest.ResponseRecorder {
	t.Helper()
	h := map[string]string{"Content-Type": "application/json"}
	for k, v := range extra {
		h[k] = v
	}
	b, _ := json.Marshal(map[string]string{"password": password})
	return do(r, http.MethodPost, "/api/login", string(b), h)
}

func TestLoginSetsSecureCookie(t *testing.T) {
	f := newFixture(t)
	r := engine(auth.NewHandler(f.svc))

	w := login(t, r, "senha-da-a", nil)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	assert.JSONEq(t, `{"user":{"id":"userA","name":"UserA","color":"#8E7CFF"}}`, w.Body.String())

	c := w.Header().Get("Set-Cookie")
	assert.True(t, strings.HasPrefix(c, "luna_session="), c)
	for _, attr := range []string{"Path=/api", "Max-Age=31536000", "HttpOnly", "Secure", "SameSite=Strict"} {
		assert.Contains(t, c, attr)
	}
}

func TestLoginErrors(t *testing.T) {
	f := newFixture(t)
	r := engine(auth.NewHandler(f.svc))

	w := login(t, r, "errada", nil)
	assert.Equal(t, http.StatusUnauthorized, w.Code)
	assert.JSONEq(t, `{"error":"wrong_password"}`, w.Body.String())
	assert.Empty(t, w.Header().Get("Set-Cookie"))

	w = do(r, http.MethodPost, "/api/login", "password=senha-da-a", map[string]string{"Content-Type": "application/x-www-form-urlencoded"})
	assert.Equal(t, http.StatusUnsupportedMediaType, w.Code)

	w = do(r, http.MethodPost, "/api/login", "{", jsonCT)
	assert.Equal(t, http.StatusBadRequest, w.Code)
	w = do(r, http.MethodPost, "/api/login", `{"password":""}`, jsonCT)
	assert.Equal(t, http.StatusBadRequest, w.Code)
	w = do(r, http.MethodPost, "/api/login", `{"password":"`+strings.Repeat("a", 5000)+`"}`, jsonCT)
	assert.Equal(t, http.StatusBadRequest, w.Code)
}

func TestLoginRateLimitUsesCloudFrontViewerAddress(t *testing.T) {
	f := newFixture(t)
	r := engine(auth.NewHandler(f.svc))
	viewer := map[string]string{"CloudFront-Viewer-Address": "203.0.113.9:51000", "X-Forwarded-For": "1.1.1.1"}
	for range 5 {
		login(t, r, "errada", viewer)
	}
	// trocar o X-Forwarded-For não muda o IP considerado
	viewer["X-Forwarded-For"] = "8.8.8.8"
	w := login(t, r, "senha-da-a", viewer)
	assert.Equal(t, http.StatusTooManyRequests, w.Code)
	assert.JSONEq(t, `{"error":"too_many_attempts"}`, w.Body.String())
	assert.Equal(t, "900", w.Header().Get("Retry-After"))
	assert.Equal(t, 5, f.store.fails[ipKey("203.0.113.9", t0.Unix()/900)])

	// IPv6 vem sem colchetes, com a porta depois do último ':'; conta pela
	// faixa /64 (quem tem uma /64 troca de endereço à vontade)
	for _, addr := range []string{"2001:db8::1:443", "2001:db8::ffff:443"} {
		w = login(t, r, "errada", map[string]string{"CloudFront-Viewer-Address": addr})
		assert.Equal(t, http.StatusUnauthorized, w.Code)
	}
	assert.Equal(t, 2, f.store.fails[ipKey("2001:db8::/64", t0.Unix()/900)])

	// valor que não é IP não vira chave livre
	login(t, r, "errada", map[string]string{"CloudFront-Viewer-Address": "qualquer-coisa"})
	assert.Equal(t, 1, f.store.fails[ipKey("invalid", t0.Unix()/900)])
}

func TestMeAndLogout(t *testing.T) {
	f := newFixture(t)
	r := engine(auth.NewHandler(f.svc))
	cookie := strings.Split(login(t, r, "senha-do-b", nil).Header().Get("Set-Cookie"), ";")[0]

	w := do(r, http.MethodGet, "/api/me", "", map[string]string{"Cookie": cookie})
	require.Equal(t, http.StatusOK, w.Code)
	assert.JSONEq(t, `{"user":{"id":"userB","name":"UserB","color":"#F28DB2"},
		"users":[{"id":"userA","name":"UserA","color":"#8E7CFF"},{"id":"userB","name":"UserB","color":"#F28DB2"}]}`, w.Body.String())

	w = do(r, http.MethodPost, "/api/logout", "", map[string]string{"Cookie": cookie})
	assert.Equal(t, http.StatusNoContent, w.Code)
	c := w.Header().Get("Set-Cookie")
	assert.Contains(t, c, "luna_session=;")
	assert.Contains(t, c, "Max-Age=0")

	w = do(r, http.MethodGet, "/api/me", "", map[string]string{"Cookie": cookie})
	assert.Equal(t, http.StatusUnauthorized, w.Code)
}

// Mesmo se revogar falhar, o cookie sai: a tela não pode dizer que saiu e a
// sessão continuar no navegador.
func TestLogoutClearsCookieEvenOnError(t *testing.T) {
	f := newFixture(t)
	r := engine(auth.NewHandler(f.svc))
	cookie := strings.Split(login(t, r, "senha-da-a", nil).Header().Get("Set-Cookie"), ";")[0]
	f.store.revokeErr = errors.New("dynamo fora")

	w := do(r, http.MethodPost, "/api/logout", "", map[string]string{"Cookie": cookie})
	assert.Equal(t, http.StatusInternalServerError, w.Code)
	assert.Contains(t, w.Header().Get("Set-Cookie"), "Max-Age=0")
}

func TestRequireSession(t *testing.T) {
	f := newFixture(t)
	r := engine(auth.NewHandler(f.svc))
	for name, h := range map[string]map[string]string{
		"sem cookie":         nil,
		"token desconhecido": {"Cookie": "luna_session=xyz"},
	} {
		t.Run(name, func(t *testing.T) {
			w := do(r, http.MethodGet, "/api/me", "", h)
			assert.Equal(t, http.StatusUnauthorized, w.Code)
			assert.JSONEq(t, `{"error":"unauthorized"}`, w.Body.String())
		})
	}
}

package auth_test

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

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
	private.PUT("/me", h.UpdateProfile)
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

func TestMeAndLogout(t *testing.T) {
	f := newFixture(t)
	r := engine(auth.NewHandler(f.svc))
	cookie := strings.Split(login(t, r, "senha-do-b", nil).Header().Get("Set-Cookie"), ";")[0]

	w := do(r, http.MethodGet, "/api/me", "", map[string]string{"Cookie": cookie})
	require.Equal(t, http.StatusOK, w.Code)
	assert.JSONEq(t, `{"user":{"id":"userB","name":"UserB","color":"#F28DB2"},
		"users":[{"id":"userA","name":"UserA","color":"#8E7CFF"},{"id":"userB","name":"UserB","color":"#F28DB2"}],
		"today":"2026-12-16"}`, w.Body.String())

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

// O "hoje" do app é o dia civil em São Paulo: 23h30 de 16/12 lá já é 17/12
// em UTC, e o /api/me tem que dizer 16.
func TestMeTodayIsSaoPauloCivilDay(t *testing.T) {
	f := newFixture(t)
	r := engine(auth.NewHandler(f.svc))
	cookie := strings.Split(login(t, r, "senha-da-a", nil).Header().Get("Set-Cookie"), ";")[0]

	*f.now = time.Date(2026, 12, 17, 2, 30, 0, 0, time.UTC) // 23h30 de 16/12 em São Paulo
	w := do(r, http.MethodGet, "/api/me", "", map[string]string{"Cookie": cookie})
	require.Equal(t, http.StatusOK, w.Code)
	var body struct{ Today string }
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &body))
	assert.Equal(t, "2026-12-16", body.Today)

	*f.now = time.Date(2026, 12, 17, 3, 0, 0, 0, time.UTC) // meia-noite em São Paulo
	w = do(r, http.MethodGet, "/api/me", "", map[string]string{"Cookie": cookie})
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &body))
	assert.Equal(t, "2026-12-17", body.Today)
}

func TestUpdateProfileRoute(t *testing.T) {
	f := newFixture(t)
	r := engine(auth.NewHandler(f.svc))
	cookie := map[string]string{"Cookie": strings.Split(login(t, r, "senha-da-a", nil).Header().Get("Set-Cookie"), ";")[0], "Content-Type": "application/json"}

	tests := []struct {
		name     string
		headers  map[string]string
		body     string
		wantCode int
		wantBody string
	}{
		{"grava e devolve", cookie, `{"name":" Lua ","color":"#5FD4C4"}`, http.StatusOK, `{"user":{"id":"userA","name":"Lua","color":"#5FD4C4"}}`},
		{"nome vazio", cookie, `{"name":"","color":"#5FD4C4"}`, http.StatusBadRequest, `{"error":"invalid_name"}`},
		{"cor fora", cookie, `{"name":"Lua","color":"#000000"}`, http.StatusBadRequest, `{"error":"invalid_color"}`},
		{"nome da outra pessoa", cookie, `{"name":"USERB","color":"#5FD4C4"}`, http.StatusConflict, `{"error":"name_taken"}`},
		{"corpo inválido", cookie, `{"name":`, http.StatusBadRequest, `{"error":"invalid_body"}`},
		{"corpo grande demais", cookie, `{"name":"` + strings.Repeat("a", 5000) + `","color":"#5FD4C4"}`, http.StatusBadRequest, `{"error":"invalid_body"}`},
		{"sem JSON", map[string]string{"Cookie": cookie["Cookie"], "Content-Type": "text/plain"}, `{"name":"Lua","color":"#5FD4C4"}`, http.StatusUnsupportedMediaType, `{"error":"unsupported_media_type"}`},
		{"sem sessão", jsonCT, `{"name":"Lua","color":"#5FD4C4"}`, http.StatusUnauthorized, `{"error":"unauthorized"}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			w := do(r, http.MethodPut, "/api/me", tt.body, tt.headers)
			assert.Equal(t, tt.wantCode, w.Code)
			assert.JSONEq(t, tt.wantBody, w.Body.String())
		})
	}

	// o /api/me seguinte já traz o perfil novo, no usuário e na lista
	w := do(r, http.MethodGet, "/api/me", "", cookie)
	require.Equal(t, http.StatusOK, w.Code)
	assert.JSONEq(t, `{"user":{"id":"userA","name":"Lua","color":"#5FD4C4"},
		"users":[{"id":"userA","name":"Lua","color":"#5FD4C4"},{"id":"userB","name":"UserB","color":"#F28DB2"}],
		"today":"2026-12-16"}`, w.Body.String())
}

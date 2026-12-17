package category_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/category"
)

func engine(f *fakeStore) *gin.Engine {
	gin.SetMode(gin.TestMode)
	h := category.NewHandler(newService(f))
	r := gin.New()
	r.GET("/api/categories", h.List)
	r.POST("/api/categories", h.Create)
	r.PUT("/api/categories/:id", h.Update)
	r.POST("/api/categories/:id/move", h.Move)
	r.DELETE("/api/categories/:id", h.Delete)
	return r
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

func TestHandlerList(t *testing.T) {
	r := engine(newFake(loadSeed(t)))
	w := do(r, http.MethodGet, "/api/categories", "")
	require.Equal(t, http.StatusOK, w.Code)
	var got []map[string]any
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &got))
	require.Len(t, got, 10)
	assert.Equal(t, "moradia", got[0]["id"])
	assert.Equal(t, "Moradia", got[0]["name"])
	assert.Equal(t, "#7C9CFF", got[0]["color"])
	assert.Equal(t, "house", got[0]["icon"])
	assert.Contains(t, got[0], "count")
	assert.NotContains(t, got[0], "deleted")
}

func TestHandlerCreateAndUpdate(t *testing.T) {
	r := engine(newFake(loadSeed(t)))
	w := do(r, http.MethodPost, "/api/categories", `{"name":" Carro ","color":"#7C9CFF","icon":"car"}`)
	require.Equal(t, http.StatusCreated, w.Code, w.Body.String())
	assert.JSONEq(t, `{"category":{"id":"cat1","name":"Carro","color":"#7C9CFF","icon":"car"}}`, w.Body.String())

	w = do(r, http.MethodPut, "/api/categories/cat1", `{"name":"Carros","color":"#8FD3FF","icon":"fuel"}`)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	assert.JSONEq(t, `{"category":{"id":"cat1","name":"Carros","color":"#8FD3FF","icon":"fuel"}}`, w.Body.String())
}

func TestHandlerErrors(t *testing.T) {
	tests := []struct {
		name, method, path, body string
		want                     int
		wantBody                 string
	}{
		{"sem JSON", http.MethodPost, "/api/categories", "", http.StatusUnsupportedMediaType, `{"error":"unsupported_media_type"}`},
		{"JSON quebrado", http.MethodPost, "/api/categories", `{`, http.StatusBadRequest, `{"error":"invalid_body"}`},
		{"nome vazio", http.MethodPost, "/api/categories", `{"name":"","color":"#7C9CFF","icon":"car"}`, http.StatusBadRequest, `{"error":"invalid_name"}`},
		{"cor", http.MethodPost, "/api/categories", `{"name":"X","color":"#000","icon":"car"}`, http.StatusBadRequest, `{"error":"invalid_color"}`},
		{"ícone", http.MethodPost, "/api/categories", `{"name":"X","color":"#7C9CFF","icon":"skull"}`, http.StatusBadRequest, `{"error":"invalid_icon"}`},
		{"nome repetido", http.MethodPost, "/api/categories", `{"name":"moradia","color":"#7C9CFF","icon":"car"}`, http.StatusConflict, `{"error":"name_taken"}`},
		{"editar inexistente", http.MethodPut, "/api/categories/nada", `{"name":"X","color":"#7C9CFF","icon":"car"}`, http.StatusNotFound, `{"error":"not_found"}`},
		{"mover para si", http.MethodPost, "/api/categories/moveis/move", `{"to":"moveis"}`, http.StatusBadRequest, `{"error":"same_category"}`},
		{"mover sem destino", http.MethodPost, "/api/categories/moveis/move", `{}`, http.StatusBadRequest, `{"error":"invalid_body"}`},
		{"mover para inexistente", http.MethodPost, "/api/categories/moveis/move", `{"to":"nada"}`, http.StatusNotFound, `{"error":"not_found"}`},
		{"excluir inexistente", http.MethodDelete, "/api/categories/nada", "", http.StatusNotFound, `{"error":"not_found"}`},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			w := do(engine(newFake(loadSeed(t))), tt.method, tt.path, tt.body)
			assert.Equal(t, tt.want, w.Code)
			assert.JSONEq(t, tt.wantBody, w.Body.String())
		})
	}
}

// Oráculo pela API: excluir "Móveis" dá 409 com a contagem; depois de mover
// para "Moradia", 204 e some da lista.
func TestHandlerDeleteFlow(t *testing.T) {
	r := engine(newFake(loadSeed(t)))
	w := do(r, http.MethodDelete, "/api/categories/moveis", "")
	require.Equal(t, http.StatusConflict, w.Code)
	var inUse struct {
		Error string `json:"error"`
		Count int    `json:"count"`
	}
	require.NoError(t, json.Unmarshal(w.Body.Bytes(), &inUse))
	assert.Equal(t, "category_in_use", inUse.Error)
	assert.Equal(t, 2, inUse.Count)

	w = do(r, http.MethodPost, "/api/categories/moveis/move", `{"to":"moradia"}`)
	require.Equal(t, http.StatusOK, w.Code, w.Body.String())
	assert.JSONEq(t, `{"moved":`+itoa(inUse.Count)+`}`, w.Body.String())

	w = do(r, http.MethodDelete, "/api/categories/moveis", "")
	assert.Equal(t, http.StatusNoContent, w.Code)
	assert.NotContains(t, do(r, http.MethodGet, "/api/categories", "").Body.String(), `"moveis"`)
}

func TestHandlerConflict(t *testing.T) {
	f := newFake(loadSeed(t))
	f.conflictOn = 1
	w := do(engine(f), http.MethodPut, "/api/categories/moveis", `{"name":"X","color":"#7C9CFF","icon":"car"}`)
	assert.Equal(t, http.StatusConflict, w.Code)
	assert.JSONEq(t, `{"error":"conflict"}`, w.Body.String())
}

func itoa(n int) string { b, _ := json.Marshal(n); return string(b) }

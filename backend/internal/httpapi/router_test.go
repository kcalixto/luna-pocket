package httpapi_test

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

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

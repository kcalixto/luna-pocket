package main

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"

	"github.com/aws/aws-lambda-go/events"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/httpapi"
)

// Prova a ligação Gin <-> Lambda sem AWS: um evento do HTTP API (payload 2.0)
// passa pelo adaptador e chega na rota de health.
func TestLambdaHandlerServesHealth(t *testing.T) {
	handler := newLambdaHandler(httpapi.NewRouter(httpapi.Config{Stage: "dev"}))

	resp, err := handler(context.Background(), events.APIGatewayV2HTTPRequest{
		Version: "2.0",
		RawPath: "/api/health",
		Headers: map[string]string{"host": "luna.test"},
		RequestContext: events.APIGatewayV2HTTPRequestContext{
			HTTP: events.APIGatewayV2HTTPRequestContextHTTPDescription{
				Method: http.MethodGet,
				Path:   "/api/health",
			},
		},
	})
	require.NoError(t, err)

	assert.Equal(t, http.StatusOK, resp.StatusCode)
	var body map[string]string
	require.NoError(t, json.Unmarshal([]byte(resp.Body), &body))
	assert.Equal(t, map[string]string{"status": "ok", "stage": "dev"}, body)
}

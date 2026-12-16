// Entrada do backend. Dentro da Lambda, o engine Gin é servido pelo adaptador
// do HTTP API (payload 2.0); fora dela, roda como servidor HTTP local.
package main

import (
	"context"
	"log/slog"
	"net/http"
	"os"
	"time"

	"github.com/aws/aws-lambda-go/events"
	"github.com/aws/aws-lambda-go/lambda"
	ginadapter "github.com/awslabs/aws-lambda-go-api-proxy/gin"
	"github.com/gin-gonic/gin"

	"github.com/kcalixto/luna-pocket/backend/internal/httpapi"
)

type lambdaHandler func(context.Context, events.APIGatewayV2HTTPRequest) (events.APIGatewayV2HTTPResponse, error)

func newLambdaHandler(engine *gin.Engine) lambdaHandler {
	return ginadapter.NewV2(engine).ProxyWithContext
}

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	stage := os.Getenv("STAGE")
	if stage == "" {
		stage = "local"
	}
	engine := httpapi.NewRouter(httpapi.Config{Stage: stage})

	if os.Getenv("AWS_LAMBDA_FUNCTION_NAME") != "" {
		lambda.Start(newLambdaHandler(engine))
		return
	}

	addr := ":8080"
	if port := os.Getenv("PORT"); port != "" {
		addr = ":" + port
	}
	srv := &http.Server{Addr: addr, Handler: engine, ReadHeaderTimeout: 10 * time.Second}
	slog.Info("servidor local", "addr", addr, "stage", stage)
	if err := srv.ListenAndServe(); err != nil {
		slog.Error("servidor local parou", "err", err)
		os.Exit(1)
	}
}

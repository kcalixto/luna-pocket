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
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/ssm"
	ginadapter "github.com/awslabs/aws-lambda-go-api-proxy/gin"
	"github.com/gin-gonic/gin"

	"github.com/kcalixto/luna-pocket/backend/internal/auth"
	"github.com/kcalixto/luna-pocket/backend/internal/httpapi"
)

type lambdaHandler func(context.Context, events.APIGatewayV2HTTPRequest) (events.APIGatewayV2HTTPResponse, error)

func newLambdaHandler(engine *gin.Engine) lambdaHandler {
	return ginadapter.NewV2(engine).ProxyWithContext
}

// newAuth monta o login sobre a tabela e os hashes de senha do SSM do stage.
func newAuth(ctx context.Context, stage, table string) (*auth.Handler, error) {
	awsCfg, err := config.LoadDefaultConfig(ctx, config.WithRegion("sa-east-1"))
	if err != nil {
		return nil, err
	}
	svc := auth.NewService(
		auth.NewStore(dynamodb.NewFromConfig(awsCfg), table),
		auth.NewSSMPasswords(ssm.NewFromConfig(awsCfg), stage, time.Now),
		auth.Options{},
	)
	return auth.NewHandler(svc), nil
}

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	stage := os.Getenv("STAGE")
	if stage == "" {
		stage = "local"
	}
	// header que só o CloudFront manda; vazio fora da Lambda
	cfg := httpapi.Config{Stage: stage, OriginSecret: os.Getenv("ORIGIN_SECRET")}
	if table := os.Getenv("TABLE_NAME"); table != "" {
		h, err := newAuth(context.Background(), stage, table)
		if err != nil {
			slog.Error("configuração AWS", "err", err)
			os.Exit(1)
		}
		cfg.Auth = h
	} else {
		slog.Warn("sem TABLE_NAME: só /api/health responde")
	}
	engine := httpapi.NewRouter(cfg)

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

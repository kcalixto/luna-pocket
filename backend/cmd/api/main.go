// Entrada do backend. Dentro da Lambda, o engine Gin é servido pelo adaptador
// do HTTP API (payload 2.0); fora dela, roda como servidor HTTP local.
package main

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/aws/aws-lambda-go/events"
	"github.com/aws/aws-lambda-go/lambda"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/ssm"
	ginadapter "github.com/awslabs/aws-lambda-go-api-proxy/gin"
	"github.com/gin-gonic/gin"

	"github.com/kcalixto/luna-pocket/backend/internal/auth"
	"github.com/kcalixto/luna-pocket/backend/internal/category"
	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/expense"
	"github.com/kcalixto/luna-pocket/backend/internal/httpapi"
	"github.com/kcalixto/luna-pocket/backend/internal/ledger"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

type lambdaHandler func(context.Context, events.APIGatewayV2HTTPRequest) (events.APIGatewayV2HTTPResponse, error)

func newLambdaHandler(engine *gin.Engine) lambdaHandler {
	return ginadapter.NewV2(engine).ProxyWithContext
}

// wire monta os módulos sobre a tabela e o SSM do stage.
func wire(ctx context.Context, cfg *httpapi.Config, table string) error {
	awsCfg, err := config.LoadDefaultConfig(ctx, config.WithRegion("sa-east-1"))
	if err != nil {
		return err
	}
	db := dynamodb.NewFromConfig(awsCfg)
	authStore := auth.NewStore(db, table)
	cfg.Auth = auth.NewHandler(auth.NewService(
		authStore,
		auth.NewSSMPasswords(ssm.NewFromConfig(awsCfg), cfg.Stage, time.Now),
		auth.Options{},
	))
	st := store.New(db, table)
	cfg.Categories = category.NewHandler(category.New(st, newCategoryID))
	// os user_id são imutáveis (só nascem no seed-users.sh): lidos uma vez na partida
	users, err := loadUserIDs(ctx, authStore)
	if err != nil {
		return err
	}
	led := ledger.New(st, ledger.Options{Users: users, Now: time.Now, NewID: newID})
	cfg.Expenses = expense.NewHandler(led, func(c *gin.Context) string { return auth.CurrentUser(c).ID })
	return nil
}

// loadUserIDs lê os user_id do stage. Sem usuário, nada funciona: falha alto.
func loadUserIDs(ctx context.Context, src interface {
	Users(context.Context) ([]domain.User, error)
}) ([]string, error) {
	users, err := src.Users(ctx)
	if err != nil {
		return nil, fmt.Errorf("carregando usuários: %w", err)
	}
	if len(users) == 0 {
		return nil, errors.New("nenhum usuário no stage: rode scripts/seed-users.sh")
	}
	ids := make([]string, 0, len(users))
	for _, u := range users {
		ids = append(ids, u.ID)
	}
	return ids, nil
}

// newID gera os ids de lançamentos, séries, modelos e transações novos.
func newID() string { return strings.ToLower(rand.Text()) }

// newCategoryID gera o id de uma categoria nova (as do seed têm ids legíveis).
func newCategoryID() string { return "cat_" + strings.ToLower(rand.Text()) }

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
		if err := wire(context.Background(), &cfg, table); err != nil {
			slog.Error("configuração AWS", "err", err)
			os.Exit(1)
		}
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

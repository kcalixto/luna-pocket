// Comando seed carrega o seed.json do handoff na tabela de DEV e confere os
// números lendo de volta pelo ledger. Recusa qualquer outro stage. Sempre
// apaga antes as partições do seed: carregar por cima de transações antigas
// deixaria o saldo materializado diferente da soma delas.
//
//	go run ./cmd/seed -stage dev -check
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"os"
	"time"

	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/google/uuid"

	"github.com/kcalixto/luna-pocket/backend/internal/auth"
	"github.com/kcalixto/luna-pocket/backend/internal/ledger"
	"github.com/kcalixto/luna-pocket/backend/internal/seed"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

// tableFor devolve a tabela do stage; só dev é aceito (prd nunca recebe seed).
func tableFor(stage string) (string, error) {
	if stage != "dev" {
		return "", fmt.Errorf("stage %q recusado: o seed só vai para dev", stage)
	}
	return "luna-tb-main-" + stage, nil
}

func main() {
	if err := run(); err != nil {
		slog.Error("seed falhou", "err", err)
		os.Exit(1)
	}
}

func run() error {
	stage := flag.String("stage", "", "stage de destino (só dev)")
	file := flag.String("file", "../docs/handoff/mock/seed.json", "caminho do seed.json")
	check := flag.Bool("check", false, "lê de volta e imprime os números de aceite")
	flag.Parse()

	table, err := tableFor(*stage)
	if err != nil {
		return err
	}
	data, err := seed.LoadFile(*file)
	if err != nil {
		return err
	}
	ctx := context.Background()
	cfg, err := config.LoadDefaultConfig(ctx, config.WithRegion("sa-east-1"))
	if err != nil {
		return fmt.Errorf("configuração AWS: %w", err)
	}
	db := dynamodb.NewFromConfig(cfg)
	s := store.New(db, table)

	if err := s.Reset(ctx); err != nil {
		return err
	}
	if err := s.LoadSeed(ctx, data); err != nil {
		return err
	}
	// usuários ficam fora do Reset: aqui só nome e cor (a senha é do cmd/user)
	users := auth.NewStore(db, table)
	for _, u := range data.Users {
		if err := users.PutUser(ctx, u); err != nil {
			return err
		}
	}
	slog.Info("seed carregado", "table", table)
	if !*check {
		return nil
	}
	return printCheck(ctx, s, data)
}

// printCheck lê pelo ledger, no "hoje" do seed, e imprime os números do
// 07-aceite.md (a soma do A pagar aqui é só conferência; no app é do front).
func printCheck(ctx context.Context, s *store.Store, data seed.Data) error {
	var users []string
	for _, u := range data.Users {
		users = append(users, u.ID)
	}
	noon, err := time.Parse(time.RFC3339, data.Today.String()+"T15:00:00Z")
	if err != nil {
		return err
	}
	svc := ledger.New(s, ledger.Options{Users: users, Now: func() time.Time { return noon }, NewID: uuid.NewString})
	m, err := svc.Month(ctx, data.Today.Month())
	if err != nil {
		return err
	}
	aPagar := map[string]int64{}
	for _, v := range m.Expenses {
		aPagar[v.EffectiveUserID] += v.EffectiveAmount
	}
	c := m.Composition
	fmt.Printf("saldo %d\ncomposição %d / %d / %d (total %d)\nseparado por pessoa %v\nA pagar %v\n",
		m.Balance, c.ReservedAwaiting, c.WithdrawalsToRepay, c.PaidLeftovers, c.Total(), m.ReservedByUser, aPagar)
	if m.Balance != c.Total() {
		return errors.New("saldo materializado diferente da composição")
	}
	return nil
}

// Comando user cria ou atualiza um usuário e define a senha dele. A senha é
// lida do terminal sem eco e só o hash argon2id vai para o SSM. Quem roda é o
// dono (dev e prd); o agente nunca vê a senha.
//
//	go run ./cmd/user -stage dev -id userA [-name Ana] [-color '#8E7CFF']
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"os"
	"regexp"
	"time"

	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/ssm"
	"golang.org/x/term"

	"github.com/kcalixto/luna-pocket/backend/internal/auth"
	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

var (
	idPattern    = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9_-]{0,31}$`)
	colorPattern = regexp.MustCompile(`^#[0-9A-Fa-f]{6}$`)
)

// parseArgs valida os argumentos e devolve a tabela do stage.
func parseArgs(stage, id, color string) (string, error) {
	if stage != "dev" && stage != "prd" {
		return "", fmt.Errorf("stage %q: use dev ou prd", stage)
	}
	if !idPattern.MatchString(id) {
		return "", fmt.Errorf("id %q inválido (letras, números, _ e -)", id)
	}
	if color != "" && !colorPattern.MatchString(color) {
		return "", fmt.Errorf("cor %q fora do formato #RRGGBB", color)
	}
	return "luna-tb-main-" + stage, nil
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "erro:", err)
		os.Exit(1)
	}
}

func run() error {
	stage := flag.String("stage", "", "dev ou prd")
	id := flag.String("id", "", "user_id (imutável)")
	name := flag.String("name", "", "nome (também a seed do avatar)")
	color := flag.String("color", "", "cor #RRGGBB")
	flag.Parse()

	table, err := parseArgs(*stage, *id, *color)
	if err != nil {
		return err
	}
	ctx := context.Background()
	cfg, err := config.LoadDefaultConfig(ctx, config.WithRegion("sa-east-1"))
	if err != nil {
		return fmt.Errorf("configuração AWS: %w", err)
	}
	users := auth.NewStore(dynamodb.NewFromConfig(cfg), table)
	hashes := auth.NewSSMHashes(ssm.NewFromConfig(cfg), *stage, time.Now)

	// tudo é validado antes de gravar qualquer coisa: senha recusada não
	// deixa nome trocado nem usuário sem senha para trás
	if err := checkUser(ctx, users, *id, *name, *color); err != nil {
		return err
	}
	password, err := prompt("Nova senha: ")
	if err != nil {
		return err
	}
	confirm, err := prompt("Repita a senha: ")
	if err != nil {
		return err
	}
	current, err := hashes.Hashes(ctx)
	if err != nil {
		return err
	}
	if err := auth.ValidateNewPassword(password, confirm, *id, current); err != nil {
		return err
	}
	hash, err := auth.HashPassword(password)
	if err != nil {
		return err
	}
	if err := upsertUser(ctx, users, *id, *name, *color); err != nil {
		return err
	}
	if err := hashes.Put(ctx, *id, hash); err != nil {
		return err
	}
	// senha nova derruba as sessões abertas (se a antiga vazou, o invasor sai)
	n, err := users.RevokeUserSessions(ctx, *id)
	if err != nil {
		return err
	}
	fmt.Printf("senha de %s definida em %s (vale no app em até 5 minutos); %d sessões encerradas\n", *id, *stage, n)
	return nil
}

// checkUser confere, sem gravar, que o usuário existe ou que vieram nome e cor.
func checkUser(ctx context.Context, s *auth.Store, id, name, color string) error {
	list, err := s.Users(ctx)
	if err != nil {
		return err
	}
	for _, u := range list {
		if u.ID == id {
			return nil
		}
	}
	if name == "" || color == "" {
		return errors.New("usuário novo: informe -name e -color")
	}
	return nil
}

// upsertUser grava nome e cor quando informados. Usuário novo precisa dos dois.
func upsertUser(ctx context.Context, s *auth.Store, id, name, color string) error {
	list, err := s.Users(ctx)
	if err != nil {
		return err
	}
	var u *domain.User
	for i := range list {
		if list[i].ID == id {
			u = &list[i]
		}
	}
	if u == nil {
		if name == "" || color == "" {
			return errors.New("usuário novo: informe -name e -color")
		}
		u = &domain.User{ID: id}
	}
	if name == "" && color == "" {
		return nil
	}
	if name != "" {
		u.Name = name
	}
	if color != "" {
		u.Color = color
	}
	return s.PutUser(ctx, *u)
}

func prompt(label string) (string, error) {
	fd := int(os.Stdin.Fd()) // #nosec G115 -- descritor do stdin
	if !term.IsTerminal(fd) {
		return "", errors.New("rode num terminal: a senha é lida sem eco")
	}
	fmt.Print(label)
	b, err := term.ReadPassword(fd)
	fmt.Println()
	if err != nil {
		return "", fmt.Errorf("lendo senha: %w", err)
	}
	return string(b), nil
}

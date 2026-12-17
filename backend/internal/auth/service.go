// Package auth cuida do login por senha e da sessão em cookie (ADR 0003 e
// ADR 0006). A senha identifica o usuário.
package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"time"

	"github.com/kcalixto/luna-pocket/backend/internal/clock"
	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

// Erros do login e da sessão.
var (
	ErrWrongPassword = errors.New("senha incorreta")
	ErrNoSession     = errors.New("sem sessão válida")
	ErrNoUser        = errors.New("usuário não existe")
)

const (
	sessionTTL = 365 * 24 * time.Hour
	tokenBytes = 32
)

// SessionStore é o que o serviço precisa do store (Store cumpre).
type SessionStore interface {
	Users(ctx context.Context) ([]domain.User, error)
	CreateSession(ctx context.Context, s Session) error
	GetSession(ctx context.Context, tokenHash string) (Session, bool, error)
	RevokeSession(ctx context.Context, tokenHash string) error
	UpdateUser(ctx context.Context, u domain.User) error
}

// PasswordSource devolve user_id → senha (SSMPasswords cumpre).
type PasswordSource interface {
	Passwords(ctx context.Context) (map[string]string, error)
}

// Options configura o serviço; os zeros viram os padrões de produção.
type Options struct {
	Now    func() time.Time
	Random io.Reader
}

// Service é o login e a sessão. Sem limite de tentativas (ADR 0006).
type Service struct {
	store     SessionStore
	passwords PasswordSource
	opt       Options
}

// NewService cria o serviço.
func NewService(store SessionStore, passwords PasswordSource, opt Options) *Service {
	if opt.Now == nil {
		opt.Now = time.Now
	}
	if opt.Random == nil {
		opt.Random = rand.Reader
	}
	return &Service{store: store, passwords: passwords, opt: opt}
}

// Login descobre de quem é a senha e abre uma sessão. Devolve o token (só
// para o cookie).
func (s *Service) Login(ctx context.Context, password string) (domain.User, string, error) {
	passwords, err := s.passwords.Passwords(ctx)
	if err != nil {
		return domain.User{}, "", fmt.Errorf("login: %w", err)
	}
	userID, ok := MatchUser(passwords, password)
	if !ok {
		return domain.User{}, "", ErrWrongPassword
	}
	user, err := s.user(ctx, userID)
	if err != nil {
		return domain.User{}, "", fmt.Errorf("login: %w", err)
	}
	raw := make([]byte, tokenBytes)
	if _, err := io.ReadFull(s.opt.Random, raw); err != nil {
		return domain.User{}, "", fmt.Errorf("login: gerando token: %w", err)
	}
	token := base64.RawURLEncoding.EncodeToString(raw)
	now := s.opt.Now()
	err = s.store.CreateSession(ctx, Session{TokenHash: hashToken(token), UserID: userID, CreatedAt: now, ExpiresAt: now.Add(sessionTTL)})
	if err != nil {
		return domain.User{}, "", fmt.Errorf("login: %w", err)
	}
	return user, token, nil
}

// Session devolve o usuário da sessão do token.
func (s *Service) Session(ctx context.Context, token string) (domain.User, error) {
	if token == "" {
		return domain.User{}, ErrNoSession
	}
	sess, ok, err := s.store.GetSession(ctx, hashToken(token))
	if err != nil {
		return domain.User{}, fmt.Errorf("sessão: %w", err)
	}
	if !ok || sess.Revoked || !s.opt.Now().Before(sess.ExpiresAt) {
		return domain.User{}, ErrNoSession
	}
	return s.user(ctx, sess.UserID)
}

// Logout encerra a sessão do token.
func (s *Service) Logout(ctx context.Context, token string) error {
	if err := s.store.RevokeSession(ctx, hashToken(token)); err != nil {
		return fmt.Errorf("logout: %w", err)
	}
	return nil
}

// Today é o "hoje" do app (dia civil em São Paulo). O front recebe pronto no
// /api/me e não calcula fuso nem data atual (ADR 0004).
func (s *Service) Today() domain.Date {
	return clock.Today(s.opt.Now())
}

// Users devolve os dois usuários (para o seletor de home).
func (s *Service) Users(ctx context.Context) ([]domain.User, error) {
	return s.store.Users(ctx)
}

func (s *Service) user(ctx context.Context, id string) (domain.User, error) {
	users, err := s.store.Users(ctx)
	if err != nil {
		return domain.User{}, err
	}
	for _, u := range users {
		if u.ID == id {
			return u, nil
		}
	}
	return domain.User{}, fmt.Errorf("usuário %q tem senha mas não existe na tabela (rode scripts/seed-users.sh)", id)
}

func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

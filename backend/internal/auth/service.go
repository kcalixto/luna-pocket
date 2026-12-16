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

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

// Erros do login e da sessão.
var (
	ErrWrongPassword    = errors.New("senha incorreta")
	ErrTooManyAttempts  = errors.New("muitas tentativas")
	ErrNoSession        = errors.New("sem sessão válida")
	ErrPasswordTooShort = errors.New("a senha precisa ter pelo menos 8 caracteres")
	ErrPasswordMismatch = errors.New("as senhas não conferem")
	ErrPasswordTaken    = errors.New("essa senha já é de outra pessoa: a senha diz quem está entrando")
)

const (
	sessionTTL     = 365 * 24 * time.Hour
	failWindow     = 15 * time.Minute
	maxFailsPerIP  = 5
	maxFailsTotal  = 50
	minPasswordLen = 8
	tokenBytes     = 32
)

// SessionStore é o que o serviço precisa do store (Store cumpre).
type SessionStore interface {
	Users(ctx context.Context) ([]domain.User, error)
	CreateSession(ctx context.Context, s Session) error
	GetSession(ctx context.Context, tokenHash string) (Session, bool, error)
	RevokeSession(ctx context.Context, tokenHash string) error
	ReserveAttempt(ctx context.Context, expires time.Time, limits ...Limit) (bool, error)
	ReleaseAttempt(ctx context.Context, keys ...string) error
}

// HashSource devolve user_id → hash da senha (SSMHashes cumpre).
type HashSource interface {
	Hashes(ctx context.Context) (map[string]string, error)
}

// Options configura o serviço; os zeros viram os padrões de produção.
type Options struct {
	Now    func() time.Time
	Random io.Reader
	Verify VerifyFunc
}

// Service é o login e a sessão.
type Service struct {
	store  SessionStore
	hashes HashSource
	opt    Options
}

// NewService cria o serviço.
func NewService(store SessionStore, hashes HashSource, opt Options) *Service {
	if opt.Now == nil {
		opt.Now = time.Now
	}
	if opt.Random == nil {
		opt.Random = rand.Reader
	}
	if opt.Verify == nil {
		opt.Verify = VerifyPassword
	}
	return &Service{store: store, hashes: hashes, opt: opt}
}

// Login confere o limite de tentativas, descobre de quem é a senha e abre
// uma sessão. Devolve o token (só para o cookie).
func (s *Service) Login(ctx context.Context, password, ip string) (domain.User, string, error) {
	window := s.opt.Now().Unix() / int64(failWindow.Seconds())
	ipKey, allKey := fmt.Sprintf("ip#%s#%d", ip, window), fmt.Sprintf("all#%d", window)
	// a vaga é reservada antes de conferir a senha: sem corrida entre ler e
	// somar, e a tentativa bloqueada nem gasta o argon2id
	ok, err := s.store.ReserveAttempt(ctx, s.windowEnd(),
		Limit{Key: allKey, Max: maxFailsTotal}, Limit{Key: ipKey, Max: maxFailsPerIP})
	if err != nil {
		return domain.User{}, "", fmt.Errorf("login: %w", err)
	}
	if !ok {
		return domain.User{}, "", ErrTooManyAttempts
	}
	hashes, err := s.hashes.Hashes(ctx)
	if err != nil {
		return domain.User{}, "", fmt.Errorf("login: %w", err)
	}
	userID, matched := MatchUser(hashes, password, s.opt.Verify)
	if !matched {
		return domain.User{}, "", ErrWrongPassword // a vaga fica gasta
	}
	// senha certa devolve a vaga: o limite conta só as erradas
	if err := s.store.ReleaseAttempt(ctx, allKey, ipKey); err != nil {
		return domain.User{}, "", fmt.Errorf("login: %w", err)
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

// RetryAfter é quanto falta para a janela de tentativas atual acabar.
func (s *Service) RetryAfter() time.Duration { return s.windowEnd().Sub(s.opt.Now()) }

func (s *Service) windowEnd() time.Time {
	now := s.opt.Now()
	return now.Truncate(failWindow).Add(failWindow)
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
	return domain.User{}, fmt.Errorf("usuário %q tem senha mas não existe na tabela", id)
}

func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

// ValidateNewPassword confere uma senha nova antes de gravar o hash: tamanho,
// confirmação e que não seja a senha da outra pessoa (a senha identifica
// quem entra).
func ValidateNewPassword(password, confirm, userID string, hashes map[string]string) error {
	if len([]rune(password)) < minPasswordLen {
		return ErrPasswordTooShort
	}
	if password != confirm {
		return ErrPasswordMismatch
	}
	others := map[string]string{}
	for id, h := range hashes {
		if id != userID {
			others[id] = h
		}
	}
	if _, taken := MatchUser(others, password, VerifyPassword); taken {
		return ErrPasswordTaken
	}
	return nil
}

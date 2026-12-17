package auth_test

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/auth"
	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

// fakeStore guarda sessões em memória (o store real está testado
// com mock do DynamoDB em store_test.go).
type fakeStore struct {
	mu        sync.Mutex
	users     []domain.User
	sessions  map[string]auth.Session
	revokeErr error
}

func (f *fakeStore) Users(context.Context) ([]domain.User, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]domain.User(nil), f.users...), nil
}
func (f *fakeStore) UpdateUser(_ context.Context, u domain.User) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	for i := range f.users {
		if f.users[i].ID == u.ID {
			f.users[i] = u
			return nil
		}
	}
	return auth.ErrNoUser // como o attribute_exists real
}
func (f *fakeStore) CreateSession(_ context.Context, s auth.Session) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if _, ok := f.sessions[s.TokenHash]; ok {
		return errors.New("sessão já existe") // como o attribute_not_exists real
	}
	f.sessions[s.TokenHash] = s
	return nil
}
func (f *fakeStore) GetSession(_ context.Context, h string) (auth.Session, bool, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	s, ok := f.sessions[h]
	return s, ok, nil
}
func (f *fakeStore) RevokeSession(_ context.Context, h string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.revokeErr != nil {
		return f.revokeErr
	}
	if s, ok := f.sessions[h]; ok {
		s.Revoked = true
		f.sessions[h] = s
	}
	return nil
}

type fakePasswords map[string]string

func (p fakePasswords) Passwords(context.Context) (map[string]string, error) { return p, nil }

type fixture struct {
	svc   *auth.Service
	store *fakeStore
	now   *time.Time
}

func newFixture(t *testing.T) fixture {
	t.Helper()
	now := t0
	st := &fakeStore{
		users:    []domain.User{{ID: "userA", Name: "UserA", Color: "#8E7CFF"}, {ID: "userB", Name: "UserB", Color: "#F28DB2"}},
		sessions: map[string]auth.Session{},
	}
	svc := auth.NewService(st, fakePasswords{"userA": "senha-da-a", "userB": "senha-do-b"}, auth.Options{
		Now: func() time.Time { return now },
	})
	return fixture{svc: svc, store: st, now: &now}
}

func sha(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func TestLoginIdentifiesUserAndStoresOnlyTheTokenHash(t *testing.T) {
	f := newFixture(t)
	u, token, err := f.svc.Login(context.Background(), "senha-do-b")
	require.NoError(t, err)
	assert.Equal(t, "userB", u.ID)
	assert.Len(t, token, 43) // 32 bytes em base64url sem padding

	require.Len(t, f.store.sessions, 1)
	s, ok := f.store.sessions[sha(token)]
	require.True(t, ok, "a chave é o sha256 do token")
	assert.Equal(t, "userB", s.UserID)
	assert.Equal(t, t0.AddDate(1, 0, 0), s.ExpiresAt)
	for k := range f.store.sessions {
		assert.NotEqual(t, token, k)
	}
}

func TestWrongPassword(t *testing.T) {
	f := newFixture(t)
	_, _, err := f.svc.Login(context.Background(), "errada")
	assert.ErrorIs(t, err, auth.ErrWrongPassword)
	assert.Empty(t, f.store.sessions)
}

func TestEachLoginGetsANewToken(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	_, t1, err := f.svc.Login(ctx, "senha-da-a")
	require.NoError(t, err)
	_, t2, err := f.svc.Login(ctx, "senha-da-a")
	require.NoError(t, err)
	assert.NotEqual(t, t1, t2)
	assert.Len(t, f.store.sessions, 2)
}

func TestSession(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	_, token, err := f.svc.Login(ctx, "senha-da-a")
	require.NoError(t, err)

	u, err := f.svc.Session(ctx, token)
	require.NoError(t, err)
	assert.Equal(t, "UserA", u.Name)

	_, err = f.svc.Session(ctx, "desconhecido")
	assert.ErrorIs(t, err, auth.ErrNoSession)
	_, err = f.svc.Session(ctx, "")
	assert.ErrorIs(t, err, auth.ErrNoSession)

	*f.now = t0.AddDate(1, 0, 0) // venceu
	_, err = f.svc.Session(ctx, token)
	assert.ErrorIs(t, err, auth.ErrNoSession)
}

func TestLogoutRevokes(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	_, token, err := f.svc.Login(ctx, "senha-da-a")
	require.NoError(t, err)
	require.NoError(t, f.svc.Logout(ctx, token))
	_, err = f.svc.Session(ctx, token)
	assert.ErrorIs(t, err, auth.ErrNoSession)
}

func TestUpdateProfile(t *testing.T) {
	long := strings.Repeat("á", 41)
	tests := []struct {
		name  string
		user  string
		in    auth.Profile
		want  domain.User
		error error
	}{
		{"nome e cor novos", "userA", auth.Profile{Name: "Lua", Color: "#5FD4C4"}, domain.User{ID: "userA", Name: "Lua", Color: "#5FD4C4"}, nil},
		{"tira os espaços das pontas", "userA", auth.Profile{Name: "  Lua Cheia \t", Color: "#8E7CFF"}, domain.User{ID: "userA", Name: "Lua Cheia", Color: "#8E7CFF"}, nil},
		{"o próprio nome, só a cor muda", "userA", auth.Profile{Name: "UserA", Color: "#A9B2CC"}, domain.User{ID: "userA", Name: "UserA", Color: "#A9B2CC"}, nil},
		{"a mesma cor da outra pessoa", "userA", auth.Profile{Name: "UserA", Color: "#F28DB2"}, domain.User{ID: "userA", Name: "UserA", Color: "#F28DB2"}, nil},
		{"40 caracteres cabem", "userA", auth.Profile{Name: strings.Repeat("á", 40), Color: "#8E7CFF"}, domain.User{ID: "userA", Name: strings.Repeat("á", 40), Color: "#8E7CFF"}, nil},
		{"nome vazio", "userA", auth.Profile{Name: "", Color: "#8E7CFF"}, domain.User{}, auth.ErrInvalidName},
		{"nome só com espaços", "userA", auth.Profile{Name: "   ", Color: "#8E7CFF"}, domain.User{}, auth.ErrInvalidName},
		{"41 caracteres", "userA", auth.Profile{Name: long, Color: "#8E7CFF"}, domain.User{}, auth.ErrInvalidName},
		{"nome da outra pessoa com outra caixa", "userA", auth.Profile{Name: " userb ", Color: "#8E7CFF"}, domain.User{}, auth.ErrNameTaken},
		{"cor fora da paleta", "userA", auth.Profile{Name: "UserA", Color: "#123456"}, domain.User{}, auth.ErrInvalidColor},
		{"cor em minúsculas não é a da paleta", "userA", auth.Profile{Name: "UserA", Color: "#8e7cff"}, domain.User{}, auth.ErrInvalidColor},
		{"usuário inexistente", "userZ", auth.Profile{Name: "Zé", Color: "#8E7CFF"}, domain.User{}, auth.ErrNoUser},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			f := newFixture(t)
			before, _ := f.store.Users(context.Background())
			got, err := f.svc.UpdateProfile(context.Background(), tt.user, tt.in)
			if tt.error != nil {
				require.ErrorIs(t, err, tt.error)
				after, _ := f.store.Users(context.Background())
				assert.Equal(t, before, after, "erro não grava nada")
				return
			}
			require.NoError(t, err)
			assert.Equal(t, tt.want, got)
			after, _ := f.store.Users(context.Background())
			assert.Contains(t, after, tt.want)
		})
	}
}

func TestColorsAreTheHandoffPalette(t *testing.T) {
	assert.Equal(t, []string{"#8E7CFF", "#F28DB2", "#5FD4C4", "#7FB2FF", "#F3D58A", "#8BE0A4", "#FF9F5A", "#A9B2CC"}, auth.Colors())
}

package auth_test

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/auth"
	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

// fakeStore guarda sessões e falhas em memória (o store real está testado
// com mock do DynamoDB em store_test.go).
type fakeStore struct {
	mu        sync.Mutex
	users     []domain.User
	sessions  map[string]auth.Session
	revokeErr error
}

func (f *fakeStore) Users(context.Context) ([]domain.User, error) { return f.users, nil }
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

package auth_test

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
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
	fails     map[string]int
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
func (f *fakeStore) ReserveAttempt(_ context.Context, _ time.Time, limits ...auth.Limit) (bool, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, l := range limits {
		if f.fails[l.Key] >= l.Max {
			return false, nil
		}
	}
	for _, l := range limits {
		f.fails[l.Key]++
	}
	return true, nil
}
func (f *fakeStore) ReleaseAttempt(_ context.Context, keys ...string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	for _, k := range keys {
		f.fails[k]--
	}
	return nil
}

type fakeHashes map[string]string

func (h fakeHashes) Hashes(context.Context) (map[string]string, error) { return h, nil }

var (
	hashOnce sync.Once
	hashA    string
	hashB    string
)

func hashes(t *testing.T) fakeHashes {
	t.Helper()
	hashOnce.Do(func() {
		hashA, _ = auth.HashPassword("senha-da-a")
		hashB, _ = auth.HashPassword("senha-do-b")
	})
	return fakeHashes{"userA": hashA, "userB": hashB}
}

type fixture struct {
	svc    *auth.Service
	store  *fakeStore
	now    *time.Time
	verify *int // quantas vezes a senha foi conferida
}

func newFixture(t *testing.T) fixture {
	t.Helper()
	now := t0
	st := &fakeStore{
		users:    []domain.User{{ID: "userA", Name: "UserA", Color: "#8E7CFF"}, {ID: "userB", Name: "UserB", Color: "#F28DB2"}},
		sessions: map[string]auth.Session{},
		fails:    map[string]int{},
	}
	var mu sync.Mutex
	calls := 0
	svc := auth.NewService(st, hashes(t), auth.Options{
		Now: func() time.Time { return now },
		Verify: func(h, p string) (bool, error) {
			mu.Lock()
			calls++
			mu.Unlock()
			return auth.VerifyPassword(h, p)
		},
	})
	return fixture{svc: svc, store: st, now: &now, verify: &calls}
}

func sha(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func TestLoginIdentifiesUserAndStoresOnlyTheTokenHash(t *testing.T) {
	f := newFixture(t)
	u, token, err := f.svc.Login(context.Background(), "senha-do-b", "1.2.3.4")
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

func TestWrongPasswordCountsFailures(t *testing.T) {
	f := newFixture(t)
	_, _, err := f.svc.Login(context.Background(), "errada", "1.2.3.4")
	assert.ErrorIs(t, err, auth.ErrWrongPassword)
	w := t0.Unix() / 900
	assert.Equal(t, 1, f.store.fails[ipKey("1.2.3.4", w)])
	assert.Equal(t, 1, f.store.fails[allKey(w)])
	assert.Empty(t, f.store.sessions)
}

func ipKey(ip string, w int64) string { return fmt.Sprintf("ip#%s#%d", ip, w) }
func allKey(w int64) string           { return fmt.Sprintf("all#%d", w) }

func TestRateLimitPerIPBlocksBeforeCheckingThePassword(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	for range 5 {
		_, _, err := f.svc.Login(ctx, "errada", "1.2.3.4")
		require.ErrorIs(t, err, auth.ErrWrongPassword)
	}
	before := *f.verify
	_, _, err := f.svc.Login(ctx, "senha-da-a", "1.2.3.4")
	assert.ErrorIs(t, err, auth.ErrTooManyAttempts)
	assert.Equal(t, before, *f.verify, "a senha nem foi conferida")
	assert.Equal(t, 15*time.Minute, f.svc.RetryAfter()) // t0 abre a janela (15:00)

	// outro IP segue entrando
	_, _, err = f.svc.Login(ctx, "senha-da-a", "5.6.7.8")
	assert.NoError(t, err)

	// a janela seguinte libera
	*f.now = t0.Add(15 * time.Minute)
	_, _, err = f.svc.Login(ctx, "senha-da-a", "1.2.3.4")
	assert.NoError(t, err)
}

// Rajada paralela: a vaga é reservada antes da senha, então passam 5 e não 20.
func TestRateLimitHoldsUnderParallelBurst(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	var wg sync.WaitGroup
	results := make([]error, 20)
	for i := range results {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, _, results[i] = f.svc.Login(ctx, "errada", "1.2.3.4")
		}()
	}
	wg.Wait()
	wrong, blocked := 0, 0
	for _, err := range results {
		switch {
		case errors.Is(err, auth.ErrWrongPassword):
			wrong++
		case errors.Is(err, auth.ErrTooManyAttempts):
			blocked++
		}
	}
	assert.Equal(t, 5, wrong)
	assert.Equal(t, 15, blocked)
}

// Login certo devolve a vaga: o limite conta só as erradas.
func TestSuccessfulLoginReleasesTheAttempt(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	for range 4 {
		_, _, _ = f.svc.Login(ctx, "errada", "1.2.3.4")
	}
	_, _, err := f.svc.Login(ctx, "senha-da-a", "1.2.3.4")
	require.NoError(t, err)
	w := t0.Unix() / 900
	assert.Equal(t, 4, f.store.fails[ipKey("1.2.3.4", w)])
	assert.Equal(t, 4, f.store.fails[allKey(w)])

	_, _, err = f.svc.Login(ctx, "errada", "1.2.3.4") // a 5ª errada ainda cabe
	assert.ErrorIs(t, err, auth.ErrWrongPassword)
	_, _, err = f.svc.Login(ctx, "senha-da-a", "1.2.3.4")
	assert.ErrorIs(t, err, auth.ErrTooManyAttempts)
}

func TestRateLimitGlobal(t *testing.T) {
	f := newFixture(t)
	f.store.fails[allKey(t0.Unix()/900)] = 100
	_, _, err := f.svc.Login(context.Background(), "senha-da-a", "9.9.9.9")
	assert.ErrorIs(t, err, auth.ErrTooManyAttempts)
}

func TestEachLoginGetsANewToken(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	_, t1, err := f.svc.Login(ctx, "senha-da-a", "1.2.3.4")
	require.NoError(t, err)
	_, t2, err := f.svc.Login(ctx, "senha-da-a", "1.2.3.4")
	require.NoError(t, err)
	assert.NotEqual(t, t1, t2)
	assert.Len(t, f.store.sessions, 2)
}

func TestSession(t *testing.T) {
	f := newFixture(t)
	ctx := context.Background()
	_, token, err := f.svc.Login(ctx, "senha-da-a", "1.2.3.4")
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
	_, token, err := f.svc.Login(ctx, "senha-da-a", "1.2.3.4")
	require.NoError(t, err)
	require.NoError(t, f.svc.Logout(ctx, token))
	_, err = f.svc.Session(ctx, token)
	assert.ErrorIs(t, err, auth.ErrNoSession)
}

func TestValidateNewPassword(t *testing.T) {
	h := hashes(t)
	assert.ErrorIs(t, auth.ValidateNewPassword("curta", "curta", "userA", h), auth.ErrPasswordTooShort)
	assert.ErrorIs(t, auth.ValidateNewPassword("senha-nova-1", "senha-nova-2", "userA", h), auth.ErrPasswordMismatch)
	assert.ErrorIs(t, auth.ValidateNewPassword("senha-do-b", "senha-do-b", "userA", h), auth.ErrPasswordTaken)
	assert.NoError(t, auth.ValidateNewPassword("senha-da-a", "senha-da-a", "userA", h)) // a própria pode repetir
	assert.NoError(t, auth.ValidateNewPassword("senha-nova-1", "senha-nova-1", "userA", h))
}

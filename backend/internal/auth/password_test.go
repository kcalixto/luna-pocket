package auth_test

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/auth"
)

func TestHashAndVerify(t *testing.T) {
	h, err := auth.HashPassword("lua-cheia-123")
	require.NoError(t, err)
	assert.True(t, strings.HasPrefix(h, "$argon2id$v=19$m=19456,t=2,p=1$"), h)
	assert.NotContains(t, h, "lua-cheia")

	ok, err := auth.VerifyPassword(h, "lua-cheia-123")
	require.NoError(t, err)
	assert.True(t, ok)
	ok, err = auth.VerifyPassword(h, "lua-nova")
	require.NoError(t, err)
	assert.False(t, ok)

	h2, err := auth.HashPassword("lua-cheia-123")
	require.NoError(t, err)
	assert.NotEqual(t, h, h2) // sal aleatório
}

func TestVerifyRejectsMalformedHash(t *testing.T) {
	for _, h := range []string{"", "texto", "$argon2i$v=19$m=1,t=1,p=1$YQ$YQ", "$argon2id$v=19$m=x,t=2,p=1$YQ$YQ"} {
		_, err := auth.VerifyPassword(h, "x")
		assert.Error(t, err, h)
	}
}

// A senha identifica o usuário: confere contra todos os hashes, sem sair no
// primeiro que bate (o tempo não revela de quem é a senha).
func TestMatchUserChecksAll(t *testing.T) {
	ha, _ := auth.HashPassword("senha-da-a")
	hb, _ := auth.HashPassword("senha-do-b")
	hashes := map[string]string{"userA": ha, "userB": hb}

	calls := 0
	verify := func(h, p string) (bool, error) { calls++; return auth.VerifyPassword(h, p) }

	id, ok := auth.MatchUser(hashes, "senha-da-a", verify)
	assert.True(t, ok)
	assert.Equal(t, "userA", id)
	assert.Equal(t, 2, calls)

	_, ok = auth.MatchUser(hashes, "outra", auth.VerifyPassword)
	assert.False(t, ok)
}

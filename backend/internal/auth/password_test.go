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
	for _, h := range []string{
		"", "texto", "$argon2i$v=19$m=1,t=1,p=1$YQ$YQ", "$argon2id$v=19$m=x,t=2,p=1$YQ$YQ",
		"$argon2id$v=19$m=19456,t=0,p=1$YQ$YQ",   // t=0 faria o argon2 entrar em pânico
		"$argon2id$v=19$m=19456,t=2,p=0$YQ$YQ",   // p=0 idem
		"$argon2id$v=19$m=1048576,t=2,p=1$YQ$YQ", // 1 GiB estoura a Lambda
	} {
		_, err := auth.VerifyPassword(h, "x")
		assert.Error(t, err, h)
	}
}

// A senha identifica o usuário: confere contra todos os hashes, sem sair no
// primeiro que bate (o tempo não revela de quem é a senha). A ordem do mapa
// é aleatória: repetir garante que sair cedo seria pego.
func TestMatchUserChecksAll(t *testing.T) {
	ha, _ := auth.HashPassword("senha-da-a")
	hb, _ := auth.HashPassword("senha-do-b")
	hashes := map[string]string{"userA": ha, "userB": hb}
	fake := func(h, p string) (bool, error) { return (h == ha && p == "a") || (h == hb && p == "b"), nil }

	for range 50 {
		for _, senha := range []string{"a", "b", "outra"} {
			calls := 0
			verify := func(h, p string) (bool, error) { calls++; return fake(h, p) }
			id, ok := auth.MatchUser(hashes, senha, verify)
			assert.Equal(t, len(hashes), calls, "conferiu todos para %q", senha)
			switch senha {
			case "a":
				assert.True(t, ok)
				assert.Equal(t, "userA", id)
			case "b":
				assert.True(t, ok)
				assert.Equal(t, "userB", id)
			default:
				assert.False(t, ok)
			}
		}
	}
	id, ok := auth.MatchUser(hashes, "senha-da-a", auth.VerifyPassword)
	assert.True(t, ok)
	assert.Equal(t, "userA", id)
}

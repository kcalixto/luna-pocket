package auth_test

import (
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/kcalixto/luna-pocket/backend/internal/auth"
)

// A senha identifica o usuário: confere contra todas, em tempo constante
// (sha256 dos dois lados, tamanho fixo), sem sair no primeiro que bate.
func TestMatchUser(t *testing.T) {
	passwords := map[string]string{"userA": "senha-da-a", "userB": "senha-do-b"}
	tests := []struct {
		password string
		wantID   string
		wantOK   bool
	}{
		{"senha-da-a", "userA", true},
		{"senha-do-b", "userB", true},
		{"senha-da-", "", false}, // prefixo não serve
		{"senha-da-a ", "", false},
		{"", "", false},
	}
	for _, tt := range tests {
		t.Run(tt.password, func(t *testing.T) {
			id, ok := auth.MatchUser(passwords, tt.password)
			assert.Equal(t, tt.wantOK, ok)
			assert.Equal(t, tt.wantID, id)
		})
	}
}

// Senha vazia guardada (parâmetro criado sem valor) nunca confere.
func TestMatchUserIgnoresEmptyStoredPassword(t *testing.T) {
	_, ok := auth.MatchUser(map[string]string{"userA": ""}, "")
	assert.False(t, ok)
}

// Senhas iguais tornariam o login um sorteio (ordem de map): recusa.
func TestMatchUserRefusesSharedPassword(t *testing.T) {
	id, ok := auth.MatchUser(map[string]string{"userA": "igual", "userB": "igual"}, "igual")
	assert.False(t, ok)
	assert.Empty(t, id)
}

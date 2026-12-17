package auth

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

// Erros da edição do perfil.
var (
	ErrInvalidName  = errors.New("nome do usuário inválido")
	ErrInvalidColor = errors.New("cor fora da paleta")
	ErrNameTaken    = errors.New("nome igual ao da outra pessoa")
)

const maxUserName = 40

// colors.json são as 8 cores do handoff (Ajustes, "Meu perfil"). O front
// importa o mesmo arquivo.
//
//go:embed colors.json
var colorsJSON []byte

var colors = mustColors()

func mustColors() []string {
	var c struct {
		Colors []string `json:"colors"`
	}
	if err := json.Unmarshal(colorsJSON, &c); err != nil {
		panic(fmt.Sprintf("colors.json: %v", err))
	}
	return c.Colors
}

// Colors devolve a paleta canônica do perfil.
func Colors() []string { return slices.Clone(colors) }

// Profile é o que a pessoa muda no próprio perfil.
type Profile struct {
	Name  string
	Color string
}

// UpdateProfile grava nome e cor de quem está logado. O nome é a seed do
// avatar: precisa ser diferente do da outra pessoa (sem diferenciar
// maiúsculas), para os dois animais nunca serem iguais. A cor pode repetir.
// Dois renomeios simultâneos para o mesmo nome passam os dois (sem trava
// entre os itens): com dois usuários, aceito (spec 06).
func (s *Service) UpdateProfile(ctx context.Context, userID string, in Profile) (domain.User, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" || utf8.RuneCountInString(name) > maxUserName {
		return domain.User{}, ErrInvalidName
	}
	if !slices.Contains(colors, in.Color) {
		return domain.User{}, ErrInvalidColor
	}
	users, err := s.store.Users(ctx)
	if err != nil {
		return domain.User{}, fmt.Errorf("perfil: %w", err)
	}
	found := false
	for _, u := range users {
		if u.ID == userID {
			found = true
			continue
		}
		if strings.EqualFold(u.Name, name) {
			return domain.User{}, ErrNameTaken
		}
	}
	if !found {
		return domain.User{}, fmt.Errorf("perfil de %q: %w", userID, ErrNoUser)
	}
	user := domain.User{ID: userID, Name: name, Color: in.Color}
	if err := s.store.UpdateUser(ctx, user); err != nil {
		return domain.User{}, fmt.Errorf("perfil: %w", err)
	}
	return user, nil
}

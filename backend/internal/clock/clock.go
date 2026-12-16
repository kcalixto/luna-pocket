// Package clock converte o instante atual no "hoje" do app, que é sempre o
// dia civil em America/Sao_Paulo (CLAUDE.md). O domínio recebe só a Date.
package clock

import (
	"time"
	// embute a base de fusos no binário: o runtime provided.al2023 não
	// garante /usr/share/zoneinfo
	_ "time/tzdata"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

var saoPaulo = mustLoad("America/Sao_Paulo")

func mustLoad(name string) *time.Location {
	loc, err := time.LoadLocation(name)
	if err != nil {
		panic(err)
	}
	return loc
}

// Today é o dia civil de `now` em São Paulo.
func Today(now time.Time) domain.Date {
	return domain.MustDate(now.In(saoPaulo).Format("2006-01-02"))
}

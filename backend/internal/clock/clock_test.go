package clock_test

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"

	"github.com/kcalixto/luna-pocket/backend/internal/clock"
)

func TestTodayInSaoPaulo(t *testing.T) {
	tests := []struct {
		name string
		utc  string
		want string
	}{
		{"meio da tarde", "2026-12-16T18:00:00Z", "2026-12-16"},
		{"23h em SP já é 17 em UTC", "2026-12-17T02:30:00Z", "2026-12-16"},
		{"meia-noite em SP", "2026-12-17T03:00:00Z", "2026-12-17"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			now, err := time.Parse(time.RFC3339, tt.utc)
			assert.NoError(t, err)
			assert.Equal(t, tt.want, clock.Today(now).String())
		})
	}
}

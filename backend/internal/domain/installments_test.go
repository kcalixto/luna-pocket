package domain_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

func TestSplitInstallments(t *testing.T) {
	tests := []struct {
		name  string
		total int64
		n     int
		want  []int64
	}{
		{"divisão exata", 450000, 10, []int64{45000, 45000, 45000, 45000, 45000, 45000, 45000, 45000, 45000, 45000}},
		{"centavos na última", 10000, 3, []int64{3333, 3333, 3334}},
		{"uma parcela", 12345, 1, []int64{12345}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := domain.SplitInstallments(tt.total, tt.n)
			require.NoError(t, err)
			assert.Equal(t, tt.want, got)
		})
	}
}

func TestSplitInstallmentsRejectsInvalid(t *testing.T) {
	_, err := domain.SplitInstallments(10000, 0)
	assert.ErrorIs(t, err, domain.ErrInvalidInstallments)
	_, err = domain.SplitInstallments(0, 3)
	assert.ErrorIs(t, err, domain.ErrInvalidAmount)
}

package domain_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

func TestParseDate(t *testing.T) {
	d, err := domain.ParseDate("2026-12-16")
	require.NoError(t, err)
	assert.Equal(t, "2026-12-16", d.String())
	assert.Equal(t, "2026-12", d.Month().String())

	for _, bad := range []string{"", "2026-12", "16/12/2026", "2026-02-30", "2026-13-01"} {
		_, err := domain.ParseDate(bad)
		assert.Error(t, err, bad)
	}
}

func TestDateCompareAndArithmetic(t *testing.T) {
	a := domain.MustDate("2026-12-10")
	b := domain.MustDate("2026-12-16")
	assert.True(t, a.Before(b))
	assert.False(t, b.Before(a))
	assert.True(t, b.After(a))
	assert.Equal(t, -1, a.Compare(b))
	assert.Equal(t, 0, a.Compare(domain.MustDate("2026-12-10")))
	assert.Equal(t, "2026-12-09", a.AddDays(-1).String())
	assert.Equal(t, "2027-01-01", domain.MustDate("2026-12-31").AddDays(1).String())
	assert.True(t, domain.Date{}.IsZero())
	assert.False(t, a.IsZero())
}

func TestMonth(t *testing.T) {
	m, err := domain.ParseMonth("2026-12")
	require.NoError(t, err)
	assert.Equal(t, "2026-12", m.String())
	assert.Equal(t, "2027-01", m.Next().String())
	assert.True(t, m.Contains(domain.MustDate("2026-12-31")))
	assert.False(t, m.Contains(domain.MustDate("2027-01-01")))
	assert.True(t, domain.MustMonth("2026-11").Before(m))

	_, err = domain.ParseMonth("2026-12-01")
	assert.Error(t, err)
}

func TestMonthDayClampsToLastDay(t *testing.T) {
	tests := []struct {
		month string
		day   int
		want  string
	}{
		{"2026-12", 18, "2026-12-18"},
		{"2027-02", 31, "2027-02-28"},
		{"2028-02", 31, "2028-02-29"}, // bissexto
		{"2027-04", 31, "2027-04-30"},
		{"2027-01", 31, "2027-01-31"},
	}
	for _, tt := range tests {
		t.Run(tt.month, func(t *testing.T) {
			assert.Equal(t, tt.want, domain.MustMonth(tt.month).Day(tt.day).String())
		})
	}
}

func TestDateText(t *testing.T) {
	d := domain.MustDate("2026-12-16")
	txt, err := d.MarshalText()
	require.NoError(t, err)
	assert.Equal(t, "2026-12-16", string(txt))

	var back domain.Date
	require.NoError(t, back.UnmarshalText([]byte("2026-11-05")))
	assert.Equal(t, "2026-11-05", back.String())
}

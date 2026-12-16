package domain

import (
	"fmt"
	"time"
)

const (
	dateLayout  = "2006-01-02"
	monthLayout = "2006-01"
)

// Date é uma data civil (AAAA-MM-DD), sem hora nem fuso. O "hoje" do app é
// calculado em America/Sao_Paulo fora deste pacote e chega como Date.
type Date struct{ t time.Time }

// ParseDate lê uma data AAAA-MM-DD e recusa datas inexistentes.
func ParseDate(s string) (Date, error) {
	t, err := time.Parse(dateLayout, s)
	if err != nil {
		return Date{}, fmt.Errorf("data inválida %q: %w", s, err)
	}
	return Date{t}, nil
}

// MustDate é ParseDate para literais conhecidos (testes e seed).
func MustDate(s string) Date {
	d, err := ParseDate(s)
	if err != nil {
		panic(err)
	}
	return d
}

func (d Date) String() string {
	if d.IsZero() {
		return ""
	}
	return d.t.Format(dateLayout)
}

// IsZero diz se a data não foi preenchida.
func (d Date) IsZero() bool { return d.t.IsZero() }

// Before diz se d vem antes de o.
func (d Date) Before(o Date) bool { return d.t.Before(o.t) }

// After diz se d vem depois de o.
func (d Date) After(o Date) bool { return d.t.After(o.t) }

// Compare devolve -1, 0 ou 1.
func (d Date) Compare(o Date) int { return d.t.Compare(o.t) }

// AddDays soma (ou subtrai) dias.
func (d Date) AddDays(n int) Date { return Date{d.t.AddDate(0, 0, n)} }

// Month devolve o mês da data. É o mês do lançamento para todas as regras.
func (d Date) Month() Month {
	return Month{time.Date(d.t.Year(), d.t.Month(), 1, 0, 0, 0, 0, time.UTC)}
}

// Day devolve o dia do mês.
func (d Date) Day() int { return d.t.Day() }

// MarshalText grava a data como AAAA-MM-DD.
func (d Date) MarshalText() ([]byte, error) { return []byte(d.String()), nil }

// UnmarshalText lê AAAA-MM-DD.
func (d *Date) UnmarshalText(b []byte) error {
	if len(b) == 0 { // data zero (ex.: modelo sem fim)
		*d = Date{}
		return nil
	}
	p, err := ParseDate(string(b))
	if err != nil {
		return err
	}
	*d = p
	return nil
}

// Month é um mês civil (AAAA-MM).
type Month struct{ t time.Time }

// ParseMonth lê AAAA-MM.
func ParseMonth(s string) (Month, error) {
	t, err := time.Parse(monthLayout, s)
	if err != nil {
		return Month{}, fmt.Errorf("mês inválido %q: %w", s, err)
	}
	return Month{t}, nil
}

// MustMonth é ParseMonth para literais conhecidos.
func MustMonth(s string) Month {
	m, err := ParseMonth(s)
	if err != nil {
		panic(err)
	}
	return m
}

func (m Month) String() string { return m.t.Format(monthLayout) }

// Next devolve o mês seguinte.
func (m Month) Next() Month { return Month{m.t.AddDate(0, 1, 0)} }

// Before diz se m vem antes de o.
func (m Month) Before(o Month) bool { return m.t.Before(o.t) }

// After diz se m vem depois de o.
func (m Month) After(o Month) bool { return m.t.After(o.t) }

// Equal diz se é o mesmo mês.
func (m Month) Equal(o Month) bool { return m.t.Equal(o.t) }

// Contains diz se a data cai neste mês.
func (m Month) Contains(d Date) bool { return d.Month().Equal(m) }

// Day devolve o dia `day` deste mês; em mês mais curto, o último dia
// (recorrência fixa no dia 31 cai em 28/29 de fevereiro e 30 de abril).
func (m Month) Day(day int) Date {
	last := m.t.AddDate(0, 1, -1).Day()
	if day > last {
		day = last
	}
	return Date{time.Date(m.t.Year(), m.t.Month(), day, 0, 0, 0, 0, time.UTC)}
}

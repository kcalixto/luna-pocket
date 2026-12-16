package domain_test

import (
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

// Estas somas NÃO são código de produção: no app elas ficam no front
// (ADR 0004). Aqui provam que a lista limpa entrega o que o front vai somar
// para reproduzir os números do dominio.test.mjs.

type home struct{ aPagar, aReceber, reserved, pending, paid int64 }

func homeOf(user string, vs []domain.ExpenseView, incomes []domain.Entry) home {
	var h home
	for _, v := range vs {
		if v.EffectiveUserID != user {
			continue
		}
		switch v.Status {
		case domain.StatusReserved:
			h.reserved += v.EffectiveAmount
		case domain.StatusPending:
			h.pending += v.EffectiveAmount
		case domain.StatusPaid:
			h.paid += v.EffectiveAmount
		}
	}
	h.aPagar = h.reserved + h.pending + h.paid
	for _, r := range incomes {
		if r.ResponsibleUserID == user {
			h.aReceber += r.Amount
		}
	}
	return h
}

func TestOracleNumbersFromCleanList(t *testing.T) {
	data := loadSeed(t)
	vs := expenseViews(data, data.Transactions, dec, dec)
	incomes := domain.OccurrencesInMonth(data.IncomeRecurring, data.Incomes, dec)

	assert.Equal(t, home{336590, 650000, 25000, 71590, 240000}, homeOf("userA", vs, incomes))
	b := homeOf("userB", vs, incomes)
	assert.Equal(t, []int64{176400, 600000, 90000, 18400, 68000}, []int64{b.aPagar, b.aReceber, b.reserved, b.pending, b.paid})

	var despesas, pagas, receitas int64
	byCat := map[string]int64{}
	for _, v := range vs {
		despesas += v.EffectiveAmount
		byCat[v.CategoryID] += v.EffectiveAmount
		if v.Status == domain.StatusPaid {
			pagas += v.EffectiveAmount
		}
	}
	for _, r := range incomes {
		receitas += r.Amount
	}
	assert.Equal(t, []int64{1250000, 512990, 308000, 204990}, []int64{receitas, despesas, pagas, despesas - pagas})
	assert.Equal(t, map[string]int64{
		"moradia": 308000, "mercado": 90000, "contas": 55500, "moveis": 45000, "pets": 8900, "lazer": 5590,
	}, byCat)

	// saques do mês na Gestão e no gráfico (pendente soma o que falta;
	// restituído soma o que voltou)
	var sacado, restituido, falta int64
	pendente, devolvido := map[string]int64{}, map[string]int64{}
	for _, w := range withdrawalViews(data, data.Transactions) {
		if !dec.Contains(w.Date) {
			continue
		}
		sacado += w.Amount
		restituido += w.Repaid
		falta += w.Remaining
		if w.Remaining > 0 {
			pendente[w.CategoryID] += w.Remaining
		}
		if w.Repaid > 0 {
			devolvido[w.CategoryID] += w.Repaid
		}
	}
	assert.Equal(t, []int64{50000, 15000, 35000}, []int64{sacado, restituido, falta})
	assert.Equal(t, map[string]int64{"presentes": 30000, "saude": 5000}, pendente)
	assert.Equal(t, map[string]int64{"saude": 15000}, devolvido)
}

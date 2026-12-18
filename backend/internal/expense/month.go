package expense

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

type monthJSON struct {
	Month       string            `json:"month"`
	Expenses    []*expenseJSON    `json:"expenses"`
	Incomes     []incomeJSON      `json:"incomes"`
	Withdrawals []*withdrawalJSON `json:"withdrawals"`
}

// Month atende GET /api/month?month=AAAA-MM: a lista limpa do mês, com as
// fantasmas e sem as excluídas. Despesas com tudo derivado (estado, pessoa e
// valor efetivos); o front só soma, agrupa e filtra (ADR 0004). Os saques
// com data no mês, sem os excluídos, com o que voltou e o que falta (11).
func (h *Handler) Month(c *gin.Context) {
	m, err := domain.ParseMonth(c.Query("month"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid_month"})
		return
	}
	v, err := h.svc.Month(c.Request.Context(), m)
	if err != nil {
		fail(c, err)
		return
	}
	out := monthJSON{Month: v.Month.String(), Expenses: []*expenseJSON{}, Incomes: []incomeJSON{}, Withdrawals: []*withdrawalJSON{}}
	for _, e := range v.Expenses {
		out.Expenses = append(out.Expenses, toExpenseJSON(e))
	}
	for _, e := range v.Incomes {
		out.Incomes = append(out.Incomes, toIncomeJSON(e))
	}
	for _, w := range v.Withdrawals {
		out.Withdrawals = append(out.Withdrawals, toWithdrawalJSON(w))
	}
	c.JSON(http.StatusOK, out)
}

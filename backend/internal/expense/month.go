package expense

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

type monthJSON struct {
	Month          string            `json:"month"`
	Expenses       []*expenseJSON    `json:"expenses"`
	Incomes        []incomeJSON      `json:"incomes"`
	Withdrawals    []*withdrawalJSON `json:"withdrawals"`
	Balance        int64             `json:"balance"`
	Composition    compositionJSON   `json:"composition"`
	ReservedByUser map[string]int64  `json:"reserved_by_user"`
}

// compositionJSON são as três parcelas do saldo na Gestão (acumuladas, D1).
type compositionJSON struct {
	ReservedAwaiting   int64 `json:"reserved_awaiting"`
	WithdrawalsToRepay int64 `json:"withdrawals_to_repay"`
	PaidLeftovers      int64 `json:"paid_leftovers"`
}

// Month atende GET /api/month?month=AAAA-MM: a lista limpa do mês, com as
// fantasmas e sem as excluídas. Despesas com tudo derivado (estado, pessoa e
// valor efetivos); o front só soma, agrupa e filtra (ADR 0004). Os saques
// com data no mês, sem os excluídos, com o que voltou e o que falta (11).
// E o saldo com a composição e o separado por pessoa, acumulados (D1), que
// a Gestão mostra (13).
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
	out := monthJSON{
		Month: v.Month.String(), Expenses: []*expenseJSON{}, Incomes: []incomeJSON{}, Withdrawals: []*withdrawalJSON{},
		Balance: v.Balance,
		Composition: compositionJSON{
			ReservedAwaiting:   v.Composition.ReservedAwaiting,
			WithdrawalsToRepay: v.Composition.WithdrawalsToRepay,
			PaidLeftovers:      v.Composition.PaidLeftovers,
		},
		ReservedByUser: v.ReservedByUser,
	}
	if out.ReservedByUser == nil {
		out.ReservedByUser = map[string]int64{}
	}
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

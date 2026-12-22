package expense

import (
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/ledger"
)

const (
	historyLimit    = 50
	historyMaxLimit = 100
)

// os tipos que o filtro aceita (vazio = todos)
var historyKinds = map[string]domain.TxKind{
	"reservation": domain.KindReservation, "payment": domain.KindPayment, "withdrawal": domain.KindWithdrawal,
	"repayment": domain.KindRepayment, "reversal": domain.KindReversal,
}

type historyItemJSON struct {
	ID           string           `json:"id"`
	Kind         string           `json:"kind"`
	Amount       int64            `json:"amount"` // com sinal, como entra no saldo
	Date         string           `json:"date"`
	CreatedAt    string           `json:"created_at,omitempty"`
	UserID       string           `json:"user_id"` // a pessoa da transação
	ExpenseID    string           `json:"expense_id,omitempty"`
	WithdrawalID string           `json:"withdrawal_id,omitempty"`
	ReversesID   string           `json:"reverses_id,omitempty"`
	ReversesKind string           `json:"reverses_kind,omitempty"`
	Reversed     bool             `json:"reversed"`
	Name         string           `json:"name"`
	Installment  *installmentJSON `json:"installment,omitempty"`
	CategoryID   string           `json:"category_id"`
	Deleted      bool             `json:"deleted"`
	// saque sem devolução (feature 20); omitido no resto
	FromLeftovers bool `json:"from_leftovers,omitempty"`
}

type historyJSON struct {
	Items       []historyItemJSON          `json:"items"`
	Expenses    map[string]*expenseJSON    `json:"expenses"`
	Withdrawals map[string]*withdrawalJSON `json:"withdrawals"`
	NextCursor  string                     `json:"next_cursor"`
}

// History atende GET /api/history?kind=&user=&cursor=&limit= (feature 18):
// uma página do histórico de transações, mais recente primeiro, com a vista
// atual dos lançamentos da página. Ler é permitido aos dois.
func (h *Handler) History(c *gin.Context) {
	var f ledger.HistoryFilter
	if k := c.Query("kind"); k != "" {
		kind, ok := historyKinds[k]
		if !ok {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid_kind"})
			return
		}
		f.Kind = kind
	}
	f.UserID = c.Query("user")
	limit := historyLimit
	if l := c.Query("limit"); l != "" {
		n, err := strconv.Atoi(l)
		if err != nil || n < 1 || n > historyMaxLimit {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid_limit"})
			return
		}
		limit = n
	}
	p, err := h.svc.History(c.Request.Context(), f, c.Query("cursor"), limit)
	if err != nil {
		if errors.Is(err, ledger.ErrInvalidCursor) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "invalid_cursor"})
			return
		}
		fail(c, err)
		return
	}
	out := historyJSON{
		Items: make([]historyItemJSON, 0, len(p.Items)), Expenses: map[string]*expenseJSON{},
		Withdrawals: map[string]*withdrawalJSON{}, NextCursor: p.NextCursor,
	}
	for _, it := range p.Items {
		j := historyItemJSON{
			ID: it.ID, Kind: string(it.Kind), Amount: it.Delta, Date: it.Date.String(), UserID: it.PersonID,
			ExpenseID: it.ExpenseID, WithdrawalID: it.WithdrawalID, ReversesID: it.ReversesID,
			ReversesKind: string(it.ReversesKind), Reversed: it.Reversed, Name: it.Name, CategoryID: it.CategoryID,
			Deleted: it.Deleted, FromLeftovers: it.FromLeftovers,
		}
		if !it.CreatedAt.IsZero() {
			j.CreatedAt = it.CreatedAt.UTC().Format(time.RFC3339Nano)
		}
		if it.Installment != nil {
			j.Installment = &installmentJSON{N: it.Installment.N, Of: it.Installment.Of}
		}
		out.Items = append(out.Items, j)
	}
	for id, v := range p.Expenses {
		out.Expenses[id] = toExpenseJSON(v)
	}
	for id, v := range p.Withdrawals {
		out.Withdrawals[id] = toWithdrawalJSON(v)
	}
	c.JSON(http.StatusOK, out)
}

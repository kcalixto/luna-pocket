package expense

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/kcalixto/luna-pocket/backend/internal/ledger"
)

// batchItemJSON é uma conta do lote, com o valor que a pessoa confirmou.
type batchItemJSON struct {
	ID     string `json:"id"`
	Amount int64  `json:"amount"`
}

type reserveManyJSON struct {
	UserID string          `json:"user_id"`
	Items  []batchItemJSON `json:"items"`
}

type batchJSON struct {
	Items []batchItemJSON `json:"items"`
}

func toBatch(in []batchItemJSON) []ledger.BatchItem {
	out := make([]ledger.BatchItem, len(in))
	for i, it := range in {
		out[i] = ledger.BatchItem{ID: it.ID, Amount: it.Amount}
	}
	return out
}

// ReserveMany atende POST /api/expenses/reserve/batch: separa várias despesas
// por uma pessoa, tudo ou nada (feature 25, ADR 0008). Devolve {count}.
func (h *Handler) ReserveMany(c *gin.Context) {
	var in reserveManyJSON
	if !bind(c, &in) {
		return
	}
	n, err := h.svc.ReserveMany(c.Request.Context(), in.UserID, toBatch(in.Items))
	respondCount(c, n, err)
}

// PayMany atende POST /api/expenses/pay/batch.
func (h *Handler) PayMany(c *gin.Context) {
	var in batchJSON
	if !bind(c, &in) {
		return
	}
	n, err := h.svc.PayMany(c.Request.Context(), toBatch(in.Items))
	respondCount(c, n, err)
}

// RepayMany atende POST /api/withdrawals/repay/batch: só os saques de quem
// está logado (um user_id no corpo é ignorado).
func (h *Handler) RepayMany(c *gin.Context) {
	var in batchJSON
	if !bind(c, &in) {
		return
	}
	n, err := h.svc.RepayMany(c.Request.Context(), h.userID(c), toBatch(in.Items))
	respondCount(c, n, err)
}

func respondCount(c *gin.Context, n int, err error) {
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"count": n})
}

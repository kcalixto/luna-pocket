package expense

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

type newWithdrawalJSON struct {
	Date              string `json:"date"`
	Name              string `json:"name"`
	Description       string `json:"description"`
	CategoryID        string `json:"category_id"`
	Amount            int64  `json:"amount"`
	ResponsibleUserID string `json:"responsible_user_id"`
	FromLeftovers     bool   `json:"from_leftovers"` // sem devolução (feature 20)
}

// editWithdrawalJSON não tem responsável: ele não muda depois de lançado
// (um responsible_user_id no corpo é ignorado).
type editWithdrawalJSON struct {
	ID          string `json:"id"`
	Date        string `json:"date"`
	Name        string `json:"name"`
	Description string `json:"description"`
	CategoryID  string `json:"category_id"`
	Amount      int64  `json:"amount"`
}

type repayJSON struct {
	ID     string `json:"id"`
	Amount int64  `json:"amount"`
}

// CreateWithdrawal atende POST /api/withdrawals: lança o saque (o saldo cai o
// valor) e devolve 201 {withdrawal}. O responsável pode ser qualquer um dos dois.
func (h *Handler) CreateWithdrawal(c *gin.Context) {
	var in newWithdrawalJSON
	if !bind(c, &in) {
		return
	}
	date, ok := parseDate(c, in.Date)
	if !ok {
		return
	}
	v, err := h.svc.CreateWithdrawal(c.Request.Context(), domain.NewWithdrawal{
		Date: date, Name: in.Name, Description: in.Description, CategoryID: in.CategoryID,
		Amount: in.Amount, ResponsibleUserID: in.ResponsibleUserID, FromLeftovers: in.FromLeftovers,
	})
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"withdrawal": toWithdrawalJSON(v)})
}

// EditWithdrawal atende PUT /api/withdrawals. Só o responsável (403).
func (h *Handler) EditWithdrawal(c *gin.Context) {
	var in editWithdrawalJSON
	if !bind(c, &in) {
		return
	}
	date, ok := parseDate(c, in.Date)
	if !ok {
		return
	}
	v, err := h.svc.EditWithdrawal(c.Request.Context(), h.userID(c), in.ID, domain.WithdrawalEdit{
		Date: date, Name: in.Name, Description: in.Description, CategoryID: in.CategoryID, Amount: in.Amount,
	})
	respondWithdrawal(c, v, err)
}

// DeleteWithdrawal atende POST /api/withdrawals/delete: 204. Só o responsável.
func (h *Handler) DeleteWithdrawal(c *gin.Context) {
	var in undoJSON
	if !bind(c, &in) {
		return
	}
	if err := h.svc.DeleteWithdrawal(c.Request.Context(), h.userID(c), in.ID); err != nil {
		fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

// Repay atende POST /api/withdrawals/repay: restitui e devolve {withdrawal}.
func (h *Handler) Repay(c *gin.Context) {
	var in repayJSON
	if !bind(c, &in) {
		return
	}
	v, err := h.svc.Repay(c.Request.Context(), h.userID(c), in.ID, in.Amount)
	respondWithdrawal(c, v, err)
}

// UndoRepayment atende POST /api/withdrawals/undo: desfaz a última restituição.
func (h *Handler) UndoRepayment(c *gin.Context) {
	var in undoJSON
	if !bind(c, &in) {
		return
	}
	v, err := h.svc.UndoRepayment(c.Request.Context(), h.userID(c), in.ID)
	respondWithdrawal(c, v, err)
}

func respondWithdrawal(c *gin.Context, v domain.WithdrawalView, err error) {
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"withdrawal": toWithdrawalJSON(v)})
}

// Leftovers atende GET /api/leftovers: as sobras disponíveis para um saque
// sem devolução, {available} em centavos (pode ser ≤ 0; feature 20).
func (h *Handler) Leftovers(c *gin.Context) {
	n, err := h.svc.Leftovers(c.Request.Context())
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"available": n})
}

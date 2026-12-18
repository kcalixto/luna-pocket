package expense

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

// incomeJSON é a receita na API: os campos da despesa, sem estado nem
// separação (receita não tem). O ID de uma fantasma é "<modelo>@<data>".
type incomeJSON struct {
	ID                string           `json:"id"`
	Name              string           `json:"name"`
	Description       string           `json:"description"`
	Date              string           `json:"date"`
	Frequency         string           `json:"frequency"`
	CategoryID        string           `json:"category_id"`
	Amount            int64            `json:"amount"`
	ResponsibleUserID string           `json:"responsible_user_id"`
	Installment       *installmentJSON `json:"installment,omitempty"`
	CreatedAt         string           `json:"created_at,omitempty"`
}

func toIncomeJSON(e domain.Entry) incomeJSON {
	j := incomeJSON{
		ID: e.ID, Name: e.Name, Description: e.Description, Date: e.Date.String(),
		Frequency: string(e.Frequency), CategoryID: e.CategoryID, Amount: e.Amount,
		ResponsibleUserID: e.ResponsibleUserID, CreatedAt: e.CreatedAt.String(),
	}
	if e.Installment != nil {
		j.Installment = &installmentJSON{N: e.Installment.N, Of: e.Installment.Of}
	}
	return j
}

// CreateIncome atende POST /api/incomes: o mesmo corpo de POST /api/expenses,
// 201 {count}. Receita nunca mexe no saldo.
func (h *Handler) CreateIncome(c *gin.Context) {
	h.create(c, h.svc.CreateIncome)
}

// EditIncome atende PUT /api/incomes: edita com o alcance e devolve {income}
// (com o ID novo, se era fantasma). Qualquer um dos dois edita.
func (h *Handler) EditIncome(c *gin.Context) {
	id, scope, in, ok := parseEdit(c)
	if !ok {
		return
	}
	e, err := h.svc.EditIncome(c.Request.Context(), id, scope, in)
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"income": toIncomeJSON(e)})
}

// DeleteIncome atende POST /api/incomes/delete: exclui com o alcance (204).
func (h *Handler) DeleteIncome(c *gin.Context) {
	remove(c, h.svc.DeleteIncome)
}

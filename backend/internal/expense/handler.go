// Package expense expõe os lançamentos por HTTP. Despesa: lançar e a lista
// "Contas a pagar" (feature 07); separar, pagar, desfazer e o saldo (08);
// editar e excluir com alcance (09). Receita (10, income.go) e a lista limpa
// do mês (10, month.go). Saque e restituição (11, withdrawal.go). A regra fica no ledger e no domínio; aqui só a borda.
package expense

import (
	"context"
	"errors"
	"log/slog"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/ledger"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

const maxBody = 1 << 12 // 4 KiB

// Service é o que o handler precisa do ledger (ledger.Service cumpre).
type Service interface {
	CreateExpense(ctx context.Context, in domain.NewExpense) (int, error)
	Bills(ctx context.Context, userID string, m domain.Month) ([]domain.Bill, error)
	Reserve(ctx context.Context, expenseID, userID string, amount int64) (domain.ExpenseView, error)
	Pay(ctx context.Context, expenseID string, amount int64) (domain.ExpenseView, error)
	Undo(ctx context.Context, expenseID string) (domain.ExpenseView, error)
	Balance(ctx context.Context) (int64, error)
	EditExpense(ctx context.Context, expenseID string, scope domain.Scope, in domain.ExpenseEdit) (domain.ExpenseView, error)
	DeleteExpense(ctx context.Context, expenseID string, scope domain.Scope) error
	Month(ctx context.Context, m domain.Month) (ledger.MonthView, error)
	CreateIncome(ctx context.Context, in domain.NewExpense) (int, error)
	EditIncome(ctx context.Context, incomeID string, scope domain.Scope, in domain.ExpenseEdit) (domain.Entry, error)
	DeleteIncome(ctx context.Context, incomeID string, scope domain.Scope) error
	CreateWithdrawal(ctx context.Context, in domain.NewWithdrawal) (domain.WithdrawalView, error)
	Repay(ctx context.Context, userID, withdrawalID string, amount int64) (domain.WithdrawalView, error)
	UndoRepayment(ctx context.Context, userID, withdrawalID string) (domain.WithdrawalView, error)
	EditWithdrawal(ctx context.Context, userID, withdrawalID string, in domain.WithdrawalEdit) (domain.WithdrawalView, error)
	DeleteWithdrawal(ctx context.Context, userID, withdrawalID string) error
	History(ctx context.Context, f ledger.HistoryFilter, cursor string, limit int) (ledger.HistoryPage, error)
	Leftovers(ctx context.Context) (int64, error)
	ReserveMany(ctx context.Context, userID string, items []ledger.BatchItem) (int, error)
	PayMany(ctx context.Context, items []ledger.BatchItem) (int, error)
	RepayMany(ctx context.Context, userID string, items []ledger.BatchItem) (int, error)
}

// Handler expõe as rotas de despesa (atrás da sessão).
type Handler struct {
	svc    Service
	userID func(*gin.Context) string // quem está logado (auth.CurrentUser)
}

// NewHandler cria o handler. userID devolve o user_id da sessão.
func NewHandler(svc Service, userID func(*gin.Context) string) *Handler {
	return &Handler{svc: svc, userID: userID}
}

type createJSON struct {
	Frequency         string `json:"frequency"`
	Amount            int64  `json:"amount"`
	Date              string `json:"date"`
	Name              string `json:"name"`
	Description       string `json:"description"`
	CategoryID        string `json:"category_id"`
	ResponsibleUserID string `json:"responsible_user_id"`
	Installments      int    `json:"installments"`
}

// Create atende POST /api/expenses: 201 {count}.
func (h *Handler) Create(c *gin.Context) {
	h.create(c, h.svc.CreateExpense)
}

// create lê o formulário de lançamento (despesa ou receita) e responde 201 {count}.
func (h *Handler) create(c *gin.Context, do func(context.Context, domain.NewExpense) (int, error)) {
	var in createJSON
	if !bind(c, &in) {
		return
	}
	date, ok := parseDate(c, in.Date)
	if !ok {
		return
	}
	n, err := do(c.Request.Context(), domain.NewExpense{
		Frequency: domain.Frequency(in.Frequency), Amount: in.Amount, Date: date,
		Name: in.Name, Description: in.Description, CategoryID: in.CategoryID,
		ResponsibleUserID: in.ResponsibleUserID, Installments: in.Installments,
	})
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"count": n})
}

// parseDate lê a data do corpo (vazia fica zero, para o domínio recusar com
// invalid_date); com formato errado já responde 400.
func parseDate(c *gin.Context, s string) (domain.Date, bool) {
	if s == "" {
		return domain.Date{}, true
	}
	d, err := domain.ParseDate(s)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid_date"})
		return domain.Date{}, false
	}
	return d, true
}

type installmentJSON struct {
	N  int `json:"n"`
	Of int `json:"of"`
}

type expenseJSON struct {
	ID                string           `json:"id"`
	Name              string           `json:"name"`
	Description       string           `json:"description"`
	Date              string           `json:"date"`
	Frequency         string           `json:"frequency"`
	CategoryID        string           `json:"category_id"`
	Amount            int64            `json:"amount"`
	ResponsibleUserID string           `json:"responsible_user_id"`
	Installment       *installmentJSON `json:"installment,omitempty"`
	Status            string           `json:"status"`
	Overdue           bool             `json:"overdue"`
	EffectiveUserID   string           `json:"effective_user_id"`
	EffectiveAmount   int64            `json:"effective_amount"`
	Reservation       *reservationJSON `json:"reservation,omitempty"`
	Payment           *paymentJSON     `json:"payment,omitempty"`
	CreatedAt         string           `json:"created_at,omitempty"`
}

type reservationJSON struct {
	UserID string `json:"user_id"`
	Amount int64  `json:"amount"`
	Date   string `json:"date"`
}

type paymentJSON struct {
	Amount int64  `json:"amount"`
	Date   string `json:"date"`
}

type withdrawalJSON struct {
	ID                string          `json:"id"`
	Date              string          `json:"date"`
	Name              string          `json:"name"`
	Description       string          `json:"description"`
	CategoryID        string          `json:"category_id"`
	Amount            int64           `json:"amount"`
	ResponsibleUserID string          `json:"responsible_user_id"`
	Repaid            int64           `json:"repaid"`
	Remaining         int64           `json:"remaining"`
	Repayments        []repaymentJSON `json:"repayments"`
	FromLeftovers     bool            `json:"from_leftovers"` // sem devolução (feature 20)
}

// repaymentJSON é uma restituição ativa (da mais antiga para a mais recente).
type repaymentJSON struct {
	Amount int64  `json:"amount"`
	Date   string `json:"date"`
}

type billJSON struct {
	Kind       string          `json:"kind"`
	Expense    *expenseJSON    `json:"expense,omitempty"`
	Withdrawal *withdrawalJSON `json:"withdrawal,omitempty"`
}

func toExpenseJSON(v domain.ExpenseView) *expenseJSON {
	j := &expenseJSON{
		ID: v.ID, Name: v.Name, Description: v.Description, Date: v.Date.String(),
		Frequency: string(v.Frequency), CategoryID: v.CategoryID, Amount: v.Amount,
		ResponsibleUserID: v.ResponsibleUserID, Status: string(v.Status), Overdue: v.Overdue,
		EffectiveUserID: v.EffectiveUserID, EffectiveAmount: v.EffectiveAmount, CreatedAt: v.CreatedAt.String(),
	}
	if v.Installment != nil {
		j.Installment = &installmentJSON{N: v.Installment.N, Of: v.Installment.Of}
	}
	if r := v.Reservation; r != nil {
		j.Reservation = &reservationJSON{UserID: r.UserID, Amount: r.Amount, Date: r.Date.String()}
	}
	if p := v.Payment; p != nil {
		j.Payment = &paymentJSON{Amount: p.Amount, Date: p.Date.String()}
	}
	return j
}

func toWithdrawalJSON(v domain.WithdrawalView) *withdrawalJSON {
	return &withdrawalJSON{
		ID: v.ID, Date: v.Date.String(), Name: v.Name, Description: v.Description, CategoryID: v.CategoryID,
		Amount: v.Amount, ResponsibleUserID: v.ResponsibleUserID, Repaid: v.Repaid, Remaining: v.Remaining,
		Repayments: repaymentsJSON(v.Repayments), FromLeftovers: v.FromLeftovers,
	}
}

func repaymentsJSON(rs []domain.Repayment) []repaymentJSON {
	out := make([]repaymentJSON, 0, len(rs))
	for _, r := range rs {
		out = append(out, repaymentJSON{Amount: r.Amount, Date: r.Date.String()})
	}
	return out
}

// Bills atende GET /api/bills?month=AAAA-MM[&user=<id>]: as contas a pagar de
// quem está logado (ou da pessoa pedida), na ordem da lista (atrasadas
// primeiro), com tudo já derivado.
func (h *Handler) Bills(c *gin.Context) {
	m, err := domain.ParseMonth(c.Query("month"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid_month"})
		return
	}
	// ?user=: a home da outra pessoa (feature 12), ou all para os dois (a
	// Gestão, 13). Ler é permitido aos dois (conta conjunta); agir no saque
	// da outra pessoa a API recusa.
	user := c.Query("user")
	if user == "" {
		user = h.userID(c)
	}
	bills, err := h.svc.Bills(c.Request.Context(), user, m)
	if err != nil {
		fail(c, err)
		return
	}
	out := make([]billJSON, 0, len(bills))
	for _, b := range bills {
		switch {
		case b.Expense != nil:
			out = append(out, billJSON{Kind: "expense", Expense: toExpenseJSON(*b.Expense)})
		case b.Withdrawal != nil:
			out = append(out, billJSON{Kind: "withdrawal", Withdrawal: toWithdrawalJSON(*b.Withdrawal)})
		}
	}
	c.JSON(http.StatusOK, out)
}

// O ID da despesa vai no corpo, não na URL: o de uma fixa já gravada tem "#"
// (occ#<modelo>@<data>), e o "#" decodificado no caminho viraria fragmento.
type reserveJSON struct {
	ID     string `json:"id"`
	Amount int64  `json:"amount"`
	UserID string `json:"user_id"`
}

type payJSON struct {
	ID     string `json:"id"`
	Amount int64  `json:"amount"`
}

type undoJSON struct {
	ID string `json:"id"`
}

// Reserve atende POST /api/expenses/reserve: separa e devolve {expense}. O id
// pode ser de fantasma; a resposta traz o ID gravado (occ#...).
func (h *Handler) Reserve(c *gin.Context) {
	var in reserveJSON
	if !bind(c, &in) {
		return
	}
	v, err := h.svc.Reserve(c.Request.Context(), in.ID, in.UserID, in.Amount)
	respond(c, v, err)
}

// Pay atende POST /api/expenses/pay. Qualquer um dos dois pode pagar.
func (h *Handler) Pay(c *gin.Context) {
	var in payJSON
	if !bind(c, &in) {
		return
	}
	v, err := h.svc.Pay(c.Request.Context(), in.ID, in.Amount)
	respond(c, v, err)
}

// Undo atende POST /api/expenses/undo: volta um passo.
func (h *Handler) Undo(c *gin.Context) {
	var in undoJSON
	if !bind(c, &in) {
		return
	}
	v, err := h.svc.Undo(c.Request.Context(), in.ID)
	respond(c, v, err)
}

type editJSON struct {
	ID                string `json:"id"`
	Scope             string `json:"scope"`
	Amount            int64  `json:"amount"`
	Date              string `json:"date"`
	Name              string `json:"name"`
	Description       string `json:"description"`
	CategoryID        string `json:"category_id"`
	ResponsibleUserID string `json:"responsible_user_id"`
}

type deleteJSON struct {
	ID    string `json:"id"`
	Scope string `json:"scope"`
}

// Edit atende PUT /api/expenses: edita com o alcance e devolve {expense}, a
// despesa editada (com o ID novo, se era fantasma). Qualquer um dos dois edita.
func (h *Handler) Edit(c *gin.Context) {
	id, scope, in, ok := parseEdit(c)
	if !ok {
		return
	}
	v, err := h.svc.EditExpense(c.Request.Context(), id, scope, in)
	respond(c, v, err)
}

// parseEdit lê o corpo da edição (despesa ou receita).
func parseEdit(c *gin.Context) (string, domain.Scope, domain.ExpenseEdit, bool) {
	var in editJSON
	if !bind(c, &in) {
		return "", "", domain.ExpenseEdit{}, false
	}
	date, ok := parseDate(c, in.Date)
	if !ok {
		return "", "", domain.ExpenseEdit{}, false
	}
	return in.ID, domain.Scope(in.Scope), domain.ExpenseEdit{
		Amount: in.Amount, Date: date, Name: in.Name, Description: in.Description,
		CategoryID: in.CategoryID, ResponsibleUserID: in.ResponsibleUserID,
	}, true
}

// Delete atende POST /api/expenses/delete: exclui com o alcance (204).
// Qualquer um dos dois exclui; o que foi separado e pago volta por estorno.
func (h *Handler) Delete(c *gin.Context) {
	remove(c, h.svc.DeleteExpense)
}

// remove lê {id, scope}, exclui e responde 204.
func remove(c *gin.Context, do func(context.Context, string, domain.Scope) error) {
	var in deleteJSON
	if !bind(c, &in) {
		return
	}
	if err := do(c.Request.Context(), in.ID, domain.Scope(in.Scope)); err != nil {
		fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

// Balance atende GET /api/balance: o saldo materializado.
func (h *Handler) Balance(c *gin.Context) {
	b, err := h.svc.Balance(c.Request.Context())
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"balance": b})
}

func respond(c *gin.Context, v domain.ExpenseView, err error) {
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"expense": toExpenseJSON(v)})
}

// bind exige JSON (um formulário de outro site não manda JSON sem preflight)
// e lê o corpo com limite.
func bind(c *gin.Context, dst any) bool {
	if c.ContentType() != "application/json" {
		c.JSON(http.StatusUnsupportedMediaType, gin.H{"error": "unsupported_media_type"})
		return false
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxBody)
	if err := c.ShouldBindJSON(dst); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid_body"})
		return false
	}
	return true
}

var badRequests = []struct {
	err  error
	code string
}{
	{domain.ErrInvalidFrequency, "invalid_frequency"},
	{domain.ErrInvalidAmount, "invalid_amount"},
	{domain.ErrInvalidDate, "invalid_date"},
	{domain.ErrInvalidName, "invalid_name"},
	{domain.ErrInvalidDescription, "invalid_description"},
	{domain.ErrExceedsRemaining, "exceeds_remaining"},
	{domain.ErrBelowRepaid, "below_repaid"},
	{domain.ErrExceedsLeftovers, "exceeds_leftovers"},
	{domain.ErrNotRepayable, "not_repayable"},
	{domain.ErrInvalidInstallments, "invalid_installments"},
	{domain.ErrInvalidScope, "invalid_scope"},
	{domain.ErrDateOutsideMonth, "date_outside_month"},
	{ledger.ErrInvalidResponsible, "invalid_responsible"},
	{ledger.ErrInvalidCategory, "invalid_category"},
	{ledger.ErrInvalidUser, "invalid_user"},
	{ledger.ErrInvalidBatch, "invalid_batch"},
}

var conflicts = []struct {
	err  error
	code string
}{
	{domain.ErrNotPending, "not_pending"},
	{domain.ErrNotReserved, "not_reserved"},
	{domain.ErrNothingToUndo, "nothing_to_undo"},
	{store.ErrConflict, "conflict"},
}

func fail(c *gin.Context, err error) {
	for _, b := range badRequests {
		if errors.Is(err, b.err) {
			c.JSON(http.StatusBadRequest, gin.H{"error": b.code})
			return
		}
	}
	for _, b := range conflicts {
		if errors.Is(err, b.err) {
			c.JSON(http.StatusConflict, gin.H{"error": b.code})
			return
		}
	}
	if errors.Is(err, ledger.ErrNotResponsible) {
		c.JSON(http.StatusForbidden, gin.H{"error": "not_responsible"})
		return
	}
	if errors.Is(err, ledger.ErrNotFound) {
		c.JSON(http.StatusNotFound, gin.H{"error": "not_found"})
		return
	}
	slog.ErrorContext(c.Request.Context(), "lançamento falhou", "err", err)
	c.JSON(http.StatusInternalServerError, gin.H{"error": "internal"})
}

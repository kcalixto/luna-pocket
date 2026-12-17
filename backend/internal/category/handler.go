package category

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

const maxBody = 1 << 12 // 4 KiB

// Handler expõe o cadastro para o Gin (as rotas ficam atrás da sessão).
type Handler struct{ svc *Service }

// NewHandler cria o handler.
func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

type categoryJSON struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Color string `json:"color"`
	Icon  string `json:"icon"`
	Count *int   `json:"count,omitempty"`
}

func toJSON(c domain.Category) categoryJSON {
	return categoryJSON{ID: c.ID, Name: c.Name, Color: c.Color, Icon: c.Icon}
}

type inputJSON struct {
	Name  string `json:"name"`
	Color string `json:"color"`
	Icon  string `json:"icon"`
}

// List atende GET /api/categories.
func (h *Handler) List(c *gin.Context) {
	views, err := h.svc.List(c.Request.Context())
	if err != nil {
		fail(c, err)
		return
	}
	out := make([]categoryJSON, 0, len(views))
	for _, v := range views {
		j := toJSON(v.Category)
		j.Count = &v.Count
		out = append(out, j)
	}
	c.JSON(http.StatusOK, out)
}

// Create atende POST /api/categories {name,color,icon}.
func (h *Handler) Create(c *gin.Context) {
	var in inputJSON
	if !bind(c, &in) {
		return
	}
	cat, err := h.svc.Create(c.Request.Context(), Input(in))
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"category": toJSON(cat)})
}

// Update atende PUT /api/categories/:id {name,color,icon}.
func (h *Handler) Update(c *gin.Context) {
	var in inputJSON
	if !bind(c, &in) {
		return
	}
	cat, err := h.svc.Update(c.Request.Context(), c.Param("id"), Input(in))
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"category": toJSON(cat)})
}

// Move atende POST /api/categories/:id/move {to}.
func (h *Handler) Move(c *gin.Context) {
	var in struct {
		To string `json:"to"`
	}
	if !bind(c, &in) {
		return
	}
	if in.To == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid_body"})
		return
	}
	n, err := h.svc.Move(c.Request.Context(), c.Param("id"), in.To)
	if err != nil {
		fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"moved": n})
}

// Delete atende DELETE /api/categories/:id: 204, ou 409 com a contagem.
func (h *Handler) Delete(c *gin.Context) {
	if err := h.svc.Delete(c.Request.Context(), c.Param("id")); err != nil {
		fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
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

func fail(c *gin.Context, err error) {
	var inUse *InUseError
	switch {
	case errors.As(err, &inUse):
		c.JSON(http.StatusConflict, gin.H{"error": "category_in_use", "count": inUse.Count})
	case errors.Is(err, ErrNotFound):
		c.JSON(http.StatusNotFound, gin.H{"error": "not_found"})
	case errors.Is(err, ErrInvalidName):
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid_name"})
	case errors.Is(err, ErrInvalidColor):
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid_color"})
	case errors.Is(err, ErrInvalidIcon):
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid_icon"})
	case errors.Is(err, domain.ErrSameCategory):
		c.JSON(http.StatusBadRequest, gin.H{"error": "same_category"})
	case errors.Is(err, ErrNameTaken):
		c.JSON(http.StatusConflict, gin.H{"error": "name_taken"})
	case errors.Is(err, store.ErrConflict):
		c.JSON(http.StatusConflict, gin.H{"error": "conflict"})
	default:
		slog.ErrorContext(c.Request.Context(), "categoria falhou", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal"})
	}
}

package auth

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

const (
	cookieName = "luna_session"
	cookiePath = "/api"
	ctxUser    = "auth.user"
	ctxToken   = "auth.token"
	maxBody    = 1 << 12 // 4 KiB (login e perfil)
)

// Handler expõe o login, a sessão e o middleware para o Gin.
type Handler struct{ svc *Service }

// NewHandler cria o handler.
func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

type userJSON struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Color string `json:"color"`
}

func toJSON(u domain.User) userJSON { return userJSON{ID: u.ID, Name: u.Name, Color: u.Color} }

// Login atende POST /api/login {password}.
func (h *Handler) Login(c *gin.Context) {
	// só JSON: um formulário de outro site não manda JSON sem preflight
	if c.ContentType() != "application/json" {
		c.JSON(http.StatusUnsupportedMediaType, gin.H{"error": "unsupported_media_type"})
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxBody)
	var body struct {
		Password string `json:"password"`
	}
	if err := c.ShouldBindJSON(&body); err != nil || body.Password == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid_body"})
		return
	}
	user, token, err := h.svc.Login(c.Request.Context(), body.Password)
	switch {
	case errors.Is(err, ErrWrongPassword):
		c.JSON(http.StatusUnauthorized, gin.H{"error": "wrong_password"})
		return
	case err != nil:
		slog.ErrorContext(c.Request.Context(), "login falhou", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal"})
		return
	}
	setCookie(c, token, int(sessionTTL.Seconds()))
	c.JSON(http.StatusOK, gin.H{"user": toJSON(user)})
}

// Me atende GET /api/me: o usuário da sessão, os dois usuários e o "hoje"
// (AAAA-MM-DD em São Paulo), de onde o front tira o mês atual.
func (h *Handler) Me(c *gin.Context) {
	users, err := h.svc.Users(c.Request.Context())
	if err != nil {
		slog.ErrorContext(c.Request.Context(), "me falhou", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal"})
		return
	}
	list := make([]userJSON, 0, len(users))
	for _, u := range users {
		list = append(list, toJSON(u))
	}
	c.JSON(http.StatusOK, gin.H{"user": toJSON(CurrentUser(c)), "users": list, "today": h.svc.Today().String()})
}

// UpdateProfile atende PUT /api/me {name,color}: só o perfil de quem está
// logado (a rota não recebe id).
func (h *Handler) UpdateProfile(c *gin.Context) {
	if c.ContentType() != "application/json" {
		c.JSON(http.StatusUnsupportedMediaType, gin.H{"error": "unsupported_media_type"})
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxBody)
	var body struct {
		Name  string `json:"name"`
		Color string `json:"color"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid_body"})
		return
	}
	user, err := h.svc.UpdateProfile(c.Request.Context(), CurrentUser(c).ID, Profile(body))
	switch {
	case errors.Is(err, ErrInvalidName):
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid_name"})
	case errors.Is(err, ErrInvalidColor):
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid_color"})
	case errors.Is(err, ErrNameTaken):
		c.JSON(http.StatusConflict, gin.H{"error": "name_taken"})
	case err != nil:
		slog.ErrorContext(c.Request.Context(), "perfil falhou", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal"})
	default:
		c.JSON(http.StatusOK, gin.H{"user": toJSON(user)})
	}
}

// Logout atende POST /api/logout: encerra a sessão e apaga o cookie.
func (h *Handler) Logout(c *gin.Context) {
	// o cookie sai mesmo se revogar falhar: o navegador não fica com a sessão
	setCookie(c, "", -1)
	if err := h.svc.Logout(c.Request.Context(), c.GetString(ctxToken)); err != nil {
		slog.ErrorContext(c.Request.Context(), "logout falhou", "err", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "internal"})
		return
	}
	c.Status(http.StatusNoContent)
}

// RequireSession barra a requisição sem sessão válida com 401 e deixa o
// usuário no contexto (CurrentUser).
func (h *Handler) RequireSession(c *gin.Context) {
	token, _ := c.Cookie(cookieName)
	user, err := h.svc.Session(c.Request.Context(), token)
	if err != nil {
		if !errors.Is(err, ErrNoSession) {
			slog.ErrorContext(c.Request.Context(), "sessão falhou", "err", err)
		}
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "unauthorized"})
		return
	}
	c.Set(ctxUser, user)
	c.Set(ctxToken, token)
	c.Next()
}

// CurrentUser é o usuário da sessão (depois do RequireSession).
func CurrentUser(c *gin.Context) domain.User {
	u, _ := c.Get(ctxUser)
	user, _ := u.(domain.User)
	return user
}

func setCookie(c *gin.Context, value string, maxAge int) {
	http.SetCookie(c.Writer, &http.Cookie{
		Name: cookieName, Value: value, Path: cookiePath, MaxAge: maxAge,
		HttpOnly: true, Secure: true, SameSite: http.SameSiteStrictMode,
	})
}

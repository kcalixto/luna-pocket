// Package httpapi monta o engine Gin com as rotas da API. Toda rota vive sob
// /api, porque o CloudFront encaminha /api/* para a Lambda (ADR 0003).
package httpapi

import (
	"crypto/subtle"
	"net/http"

	"github.com/gin-gonic/gin"
)

// Auth são as rotas e o middleware de sessão (auth.Handler cumpre).
type Auth interface {
	Login(c *gin.Context)
	Logout(c *gin.Context)
	Me(c *gin.Context)
	UpdateProfile(c *gin.Context)
	RequireSession(c *gin.Context)
}

// Categories são as rotas do cadastro de categorias (category.Handler cumpre).
type Categories interface {
	List(c *gin.Context)
	Create(c *gin.Context)
	Update(c *gin.Context)
	Move(c *gin.Context)
	Delete(c *gin.Context)
}

// Expenses são as rotas dos lançamentos: despesa, receita e o mês (expense.Handler cumpre).
type Expenses interface {
	Create(c *gin.Context)
	Bills(c *gin.Context)
	Reserve(c *gin.Context)
	Pay(c *gin.Context)
	Undo(c *gin.Context)
	Balance(c *gin.Context)
	Edit(c *gin.Context)
	Delete(c *gin.Context)
	Month(c *gin.Context)
	CreateIncome(c *gin.Context)
	EditIncome(c *gin.Context)
	DeleteIncome(c *gin.Context)
	CreateWithdrawal(c *gin.Context)
	EditWithdrawal(c *gin.Context)
	DeleteWithdrawal(c *gin.Context)
	Repay(c *gin.Context)
	UndoRepayment(c *gin.Context)
	History(c *gin.Context)
	Leftovers(c *gin.Context)
	ReserveMany(c *gin.Context)
	PayMany(c *gin.Context)
	RepayMany(c *gin.Context)
}

// Config carrega o que o router precisa saber do ambiente. É injetada pelo
// main: o pacote não lê variável de ambiente.
type Config struct {
	Stage string
	Auth  Auth // nil só nos testes do health
	// Categories fica nil nos testes que não a usam.
	Categories Categories
	// Expenses fica nil nos testes que não a usam.
	Expenses Expenses
	// OriginSecret é o valor do header X-Luna-Origin que só o CloudFront
	// manda. Vazio (local) desliga a conferência.
	OriginSecret string
}

// NewRouter devolve o engine com as rotas registradas. Só /api/health e
// /api/login são abertas; todo o resto exige sessão.
func NewRouter(cfg Config) *gin.Engine {
	gin.SetMode(gin.ReleaseMode)

	r := gin.New()
	r.Use(gin.Recovery())
	// Não confiar em X-Forwarded-For: o cliente falsifica a entrada da
	// esquerda. Hoje nada usa o IP de quem chama.
	_ = r.SetTrustedProxies(nil)
	if cfg.OriginSecret != "" {
		r.Use(requireOrigin(cfg.OriginSecret))
	}
	// Não ligar HandleMethodNotAllowed: o default (false) manda método sem
	// rota para o NoRoute abaixo, em JSON. Ligado, o Gin responde 405 em texto.

	api := r.Group("/api")
	api.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok", "stage": cfg.Stage})
	})

	notFound := func(c *gin.Context) {
		c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
	}
	if cfg.Auth == nil {
		r.NoRoute(notFound)
		return r
	}

	api.POST("/login", cfg.Auth.Login)
	private := api.Group("", cfg.Auth.RequireSession)
	private.GET("/me", cfg.Auth.Me)
	private.PUT("/me", cfg.Auth.UpdateProfile)
	private.POST("/logout", cfg.Auth.Logout)
	if cat := cfg.Categories; cat != nil {
		private.GET("/categories", cat.List)
		private.POST("/categories", cat.Create)
		private.PUT("/categories/:id", cat.Update)
		private.POST("/categories/:id/move", cat.Move)
		private.DELETE("/categories/:id", cat.Delete)
	}
	if exp := cfg.Expenses; exp != nil {
		private.POST("/expenses", exp.Create)
		private.GET("/bills", exp.Bills)
		private.POST("/expenses/reserve", exp.Reserve)
		private.POST("/expenses/pay", exp.Pay)
		private.POST("/expenses/undo", exp.Undo)
		private.PUT("/expenses", exp.Edit)
		private.POST("/expenses/delete", exp.Delete)
		private.GET("/balance", exp.Balance)
		private.GET("/month", exp.Month)
		private.POST("/incomes", exp.CreateIncome)
		private.PUT("/incomes", exp.EditIncome)
		private.POST("/incomes/delete", exp.DeleteIncome)
		private.POST("/withdrawals", exp.CreateWithdrawal)
		private.PUT("/withdrawals", exp.EditWithdrawal)
		private.POST("/withdrawals/delete", exp.DeleteWithdrawal)
		private.POST("/withdrawals/repay", exp.Repay)
		private.POST("/withdrawals/undo", exp.UndoRepayment)
		private.GET("/history", exp.History)
		private.GET("/leftovers", exp.Leftovers)
		private.POST("/expenses/reserve/batch", exp.ReserveMany)
		private.POST("/expenses/pay/batch", exp.PayMany)
		private.POST("/withdrawals/repay/batch", exp.RepayMany)
	}

	// sem sessão, nem a existência de uma rota é revelada: 401 antes do 404
	r.NoRoute(cfg.Auth.RequireSession, notFound)
	return r
}

// requireOrigin recusa quem não veio pelo CloudFront: a URL execute-api é
// pública (docs/infra.md, "Segredo de origem").
func requireOrigin(secret string) gin.HandlerFunc {
	want := []byte(secret)
	return func(c *gin.Context) {
		if subtle.ConstantTimeCompare([]byte(c.GetHeader("X-Luna-Origin")), want) != 1 {
			c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"error": "forbidden"})
			return
		}
		c.Next()
	}
}

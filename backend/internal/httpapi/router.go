// Package httpapi monta o engine Gin com as rotas da API. Toda rota vive sob
// /api, porque o CloudFront encaminha /api/* para a Lambda (ADR 0003).
package httpapi

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

// Config carrega o que o router precisa saber do ambiente. É injetada pelo
// main: o pacote não lê variável de ambiente.
type Config struct {
	Stage string
}

// NewRouter devolve o engine com as rotas registradas.
func NewRouter(cfg Config) *gin.Engine {
	gin.SetMode(gin.ReleaseMode)

	r := gin.New()
	r.Use(gin.Recovery())
	// Sem isso o Gin responde 405 em texto para método sem rota. A API só
	// fala JSON, e 404 basta para dois usuários.
	r.HandleMethodNotAllowed = false

	api := r.Group("/api")
	api.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok", "stage": cfg.Stage})
	})

	r.NoRoute(func(c *gin.Context) {
		c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
	})

	return r
}

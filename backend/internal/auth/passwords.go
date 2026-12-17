package auth

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/ssm"
)

// SSMAPI é o pedaço do cliente SSM que o auth usa.
type SSMAPI interface {
	GetParametersByPath(ctx context.Context, in *ssm.GetParametersByPathInput, opts ...func(*ssm.Options)) (*ssm.GetParametersByPathOutput, error)
}

const passwordCacheTTL = 5 * time.Minute

// SSMPasswords lê as senhas de /luna/{stage}/password/{user_id} (SecureString,
// em texto: ADR 0006) e guarda em memória por 5 minutos. Trocar uma senha
// vale em até 5 minutos sem novo deploy.
type SSMPasswords struct {
	client SSMAPI
	path   string
	now    func() time.Time

	mu      sync.Mutex
	cached  map[string]string
	fetched time.Time
}

// NewSSMPasswords cria a fonte de senhas do stage.
func NewSSMPasswords(client SSMAPI, stage string, now func() time.Time) *SSMPasswords {
	return &SSMPasswords{client: client, path: "/luna/" + stage + "/password/", now: now}
}

// Passwords devolve user_id → senha.
func (h *SSMPasswords) Passwords(ctx context.Context) (map[string]string, error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.cached != nil && h.now().Sub(h.fetched) < passwordCacheTTL {
		return h.cached, nil
	}
	out := map[string]string{}
	in := &ssm.GetParametersByPathInput{Path: aws.String(h.path), WithDecryption: aws.Bool(true)}
	for {
		page, err := h.client.GetParametersByPath(ctx, in)
		if err != nil {
			return nil, fmt.Errorf("lendo senhas: %w", err)
		}
		for _, p := range page.Parameters {
			out[strings.TrimPrefix(aws.ToString(p.Name), h.path)] = aws.ToString(p.Value)
		}
		if page.NextToken == nil {
			break
		}
		in.NextToken = page.NextToken
	}
	h.cached, h.fetched = out, h.now()
	return out, nil
}

// MatchUser descobre de quem é a senha. Confere contra todas, sem sair no
// primeiro que bate, comparando o sha256 dos dois lados em tempo constante
// (tamanho fixo: não vaza o comprimento). Senha guardada vazia nunca confere,
// e senha que bate com mais de um usuário é recusada: com senhas iguais, o
// login viraria um sorteio (a ordem de um map é aleatória).
func MatchUser(passwords map[string]string, password string) (string, bool) {
	typed := sha256.Sum256([]byte(password))
	found, matches := "", 0
	for id, stored := range passwords {
		want := sha256.Sum256([]byte(stored))
		if subtle.ConstantTimeCompare(typed[:], want[:]) == 1 && stored != "" {
			found = id
			matches++
		}
	}
	if matches != 1 {
		return "", false
	}
	return found, true
}

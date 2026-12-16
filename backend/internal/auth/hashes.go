package auth

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/ssm"
	ssmtypes "github.com/aws/aws-sdk-go-v2/service/ssm/types"
)

// SSMAPI é o pedaço do cliente SSM que o auth usa.
type SSMAPI interface {
	GetParametersByPath(ctx context.Context, in *ssm.GetParametersByPathInput, opts ...func(*ssm.Options)) (*ssm.GetParametersByPathOutput, error)
	PutParameter(ctx context.Context, in *ssm.PutParameterInput, opts ...func(*ssm.Options)) (*ssm.PutParameterOutput, error)
}

const hashCacheTTL = 5 * time.Minute

// SSMHashes lê os hashes de senha de /luna/{stage}/password-hash/{user_id}
// (SecureString) e guarda em memória por 5 minutos: trocar uma senha vale
// em até 5 minutos sem novo deploy.
type SSMHashes struct {
	client SSMAPI
	path   string
	now    func() time.Time

	mu      sync.Mutex
	cached  map[string]string
	fetched time.Time
}

// NewSSMHashes cria a fonte de hashes do stage.
func NewSSMHashes(client SSMAPI, stage string, now func() time.Time) *SSMHashes {
	return &SSMHashes{client: client, path: "/luna/" + stage + "/password-hash/", now: now}
}

// Hashes devolve user_id → hash.
func (h *SSMHashes) Hashes(ctx context.Context) (map[string]string, error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.cached != nil && h.now().Sub(h.fetched) < hashCacheTTL {
		return h.cached, nil
	}
	out := map[string]string{}
	in := &ssm.GetParametersByPathInput{Path: aws.String(h.path), WithDecryption: aws.Bool(true)}
	for {
		page, err := h.client.GetParametersByPath(ctx, in)
		if err != nil {
			return nil, fmt.Errorf("lendo hashes de senha: %w", err)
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

// Put grava (ou troca) o hash da senha de um usuário.
func (h *SSMHashes) Put(ctx context.Context, userID, hash string) error {
	_, err := h.client.PutParameter(ctx, &ssm.PutParameterInput{
		Name: aws.String(h.path + userID), Value: aws.String(hash),
		Type: ssmtypes.ParameterTypeSecureString, Overwrite: aws.Bool(true),
	})
	if err != nil {
		return fmt.Errorf("gravando hash de senha: %w", err)
	}
	h.mu.Lock()
	h.cached = nil
	h.mu.Unlock()
	return nil
}

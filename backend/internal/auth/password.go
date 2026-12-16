// Package auth cuida do login por senha, da sessão em cookie e do limite de
// tentativas (ADR 0003). A senha identifica o usuário.
package auth

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"strings"

	"golang.org/x/crypto/argon2"
)

// Parâmetros do argon2id (mínimo recomendado pela OWASP): 19 MiB, 2 passadas.
const (
	argonMemory  = 19 * 1024
	argonTime    = 2
	argonThreads = 1
	argonKeyLen  = 32
	argonSaltLen = 16
)

var errMalformedHash = errors.New("hash de senha em formato inválido")

var b64 = base64.RawStdEncoding

// HashPassword devolve o hash argon2id no formato PHC
// ($argon2id$v=19$m=...,t=...,p=...$sal$hash).
func HashPassword(password string) (string, error) {
	salt := make([]byte, argonSaltLen)
	if _, err := rand.Read(salt); err != nil {
		return "", fmt.Errorf("gerando sal: %w", err)
	}
	key := argon2.IDKey([]byte(password), salt, argonTime, argonMemory, argonThreads, argonKeyLen)
	return fmt.Sprintf("$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s",
		argon2.Version, argonMemory, argonTime, argonThreads, b64.EncodeToString(salt), b64.EncodeToString(key)), nil
}

// VerifyPassword confere a senha com o hash, em tempo constante.
func VerifyPassword(hash, password string) (bool, error) {
	parts := strings.Split(hash, "$")
	if len(parts) != 6 || parts[1] != "argon2id" {
		return false, errMalformedHash
	}
	var version int
	if _, err := fmt.Sscanf(parts[2], "v=%d", &version); err != nil || version != argon2.Version {
		return false, errMalformedHash
	}
	var m, t uint32
	var p uint8
	if _, err := fmt.Sscanf(parts[3], "m=%d,t=%d,p=%d", &m, &t, &p); err != nil {
		return false, errMalformedHash
	}
	// t=0 ou p=0 fazem o argon2 entrar em pânico; memória acima de 64 MiB
	// estoura a Lambda de 256 MB
	if t < 1 || t > 10 || p < 1 || m < 8 || m > 64*1024 {
		return false, errMalformedHash
	}
	salt, err := b64.DecodeString(parts[4])
	if err != nil {
		return false, errMalformedHash
	}
	want, err := b64.DecodeString(parts[5])
	if err != nil || len(want) == 0 {
		return false, errMalformedHash
	}
	got := argon2.IDKey([]byte(password), salt, t, m, p, uint32(len(want))) // #nosec G115 -- tamanho do hash (32)
	return subtle.ConstantTimeCompare(got, want) == 1, nil
}

// VerifyFunc confere uma senha com um hash (VerifyPassword em produção).
type VerifyFunc func(hash, password string) (bool, error)

// MatchUser descobre de quem é a senha. Confere contra todos os hashes, sem
// sair no primeiro que bate, para o tempo não revelar de quem ela é. Hash
// inválido conta como não conferir.
func MatchUser(hashes map[string]string, password string, verify VerifyFunc) (string, bool) {
	found := ""
	for id, h := range hashes {
		if ok, err := verify(h, password); err == nil && ok {
			found = id
		}
	}
	return found, found != ""
}

# backend — como mexer aqui

Go numa única Lambda (`provided.al2023`, arm64), router Gin via `aws-lambda-go-api-proxy/gin` (`ginadapter.NewV2`), DynamoDB, `sa-east-1`, deploy com Serverless Framework v3 ([ADR 0002](../docs/decisions/0002-go-lambda-serverless-v3.md)). As **regras de negócio** estão no `CLAUDE.md` da raiz; este arquivo é só o que é específico deste pacote.

> Estado: ainda vazio. A feature 00 cria o esqueleto e completa os comandos abaixo.

## Layout

```
backend/
  cmd/api/main.go        entrada: monta o engine Gin; Lambda quando em Lambda, HTTP local fora dela
  internal/
    domain/              regras puras, sem IO (porta do dominio.mjs) — o coração
    <modulo>/            handler.go (HTTP) + service.go (regra) + store.go (DynamoDB)
  Makefile               test, lint, build (bootstrap arm64), run
  serverless.yml         Lambda + DynamoDB + S3/CloudFront do site
  package.json           só o serverless@3 (deploy)
```

## Padrões

- **Sem estado global**: dependências injetadas no `main.go`.
- **`internal/domain` não importa nada de AWS nem de HTTP.** Recebe dados, devolve dados. É testado sem mock nenhum: entra dado, sai dado.
- **Erros embrulhados**: `fmt.Errorf("reserve expense: %w", err)`. Nunca descartar contexto.
- **Logs**: `slog.InfoContext(ctx, "msg", "key", value)`. Sempre estruturado e com contexto. Nunca logar senha, hash ou cookie.
- **Contexto**: sempre `r.Context()` na requisição; nada de `context.Background()` em handler.
- **Dinheiro** em `int64` (centavos). Nunca `float64`.
- **Datas**: `time.Time` com `America/Sao_Paulo` para "hoje"; datas de negócio trafegam como `AAAA-MM-DD`. O "hoje" é injetado (relógio como dependência) para os testes fixarem 16/12/2026 como no seed.
- **Escrita de dinheiro** sempre por `TransactWriteItems`: transação + item de saldo (+ objeto afetado) juntos.
- **Testes** ao lado do código (`service_test.go`), table-driven quando há mais de um cenário, testify para asserções. Handler testado com `httptest` sobre o engine Gin.
- **Store com mock do DynamoDB** (o equivalente Go do `aws-sdk-client-mock` do Livraria): o store depende de uma interface pequena com só os métodos que usa (`PutItem`, `Query`, `TransactWriteItems`...), que o `*dynamodb.Client` satisfaz em produção. No teste entra um mock (testify/mock) e a asserção é sobre a **entrada do comando**: por exemplo, a `TransactWriteItemsInput` de uma separação tem a transação **e** a atualização do saldo. Chamada não esperada faz o mock falhar (não devolve vazio em silêncio, como no Livraria).
- **Dependências entram quando a primeira feature precisar**, não antes.

## Comandos

```sh
make test     # go test ./...
make lint     # golangci-lint
make build    # bootstrap linux/arm64
make run      # servidor HTTP local
```

## Armadilhas deste pacote

(registre aqui, com `file:line`, o que custar tempo)

# backend — como mexer aqui

Go numa única Lambda (`provided.al2023`, arm64), router Gin via `aws-lambda-go-api-proxy/gin` (`ginadapter.NewV2`), DynamoDB, `sa-east-1`, deploy com Serverless Framework v3 ([ADR 0002](../docs/decisions/0002-go-lambda-serverless-v3.md)). As **regras de negócio** estão no `CLAUDE.md` da raiz; este arquivo é só o que é específico deste pacote.

> Estado: features 00 a 25 (o backend mudou na 18: histórico de transações e `created_at` na transação; e na 20: saque sem devolução, `GET /api/leftovers` e a condição sobre o saldo, [ADR 0007](../docs/decisions/0007-condicao-no-saldo.md); e na 25: separar, pagar e restituir em lote, `ledger/batch.go`, [ADR 0008](../docs/decisions/0008-lote-num-commit-so.md)). Rotas em `internal/httpapi` (login, sessão e perfil em `internal/auth`, `docs/auth.md`; categorias em `internal/category`; despesa, contas a pagar, separar/pagar/desfazer, saldo, editar e excluir, receita, saque e restituição, a lista do mês e o histórico em `internal/expense`, sobre o `ledger`, que trata despesa e receita por tipo), regras puras em `internal/domain` (`docs/dominio.md`), DynamoDB em `internal/store` e serviço em `internal/ledger` (`docs/dados.md`), entrada em `cmd/api`. Infra e deploy em `docs/infra.md`.

## Layout

```
backend/
  cmd/api/main.go        entrada: monta o engine Gin; Lambda quando em Lambda, HTTP local fora dela
  internal/
    httpapi/             engine Gin e registro das rotas (tudo sob /api)
    seed/                converte o seed.json do handoff para o modelo do domínio
    domain/              regras puras, sem IO (porta do dominio.mjs) — o coração
    clock/               o "hoje" em America/Sao_Paulo
    store/               DynamoDB: codec, leituras por partição, Commit (TransactWriteItems)
    ledger/              serviço: store + domínio (lista limpa do mês, ações)
    auth/                login por senha (SSM, em texto), sessão em cookie, perfil; colors.json = paleta do perfil (o front importa)
    category/            cadastro de categorias; options.json = cores e ícones aceitos (o front importa)
    expense/             HTTP dos lançamentos: despesa (lançar, contas a pagar, separar/pagar/desfazer, saldo, editar/excluir), receita (income.go), saque (withdrawal.go) e o mês (month.go); a regra fica no ledger e no domain
    <modulo>/            handler.go (HTTP) + service.go (regra) + store.go (DynamoDB)
  scripts/               cargas de uso único: seed-users.sh e seed-categories.sh (dev e prd), seed-data.sh (só dev)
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
make test     # go test -race ./...
make lint     # golangci-lint v2.15.0 (compilado com o Go local; a 1ª vez demora)
make build    # bin/bootstrap.zip linux/arm64 para a Lambda
make run      # servidor HTTP local em :8080 (PORT muda a porta)
npx serverless package --stage dev   # gera o template sem deploy (rode make build antes)
```

## Armadilhas deste pacote

- **Não ligue `HandleMethodNotAllowed`** no engine: o default manda método sem rota para o `NoRoute` em JSON (`internal/httpapi/router.go`); ligado, o Gin responde 405 em texto. Rota nova entra no grupo `/api`, senão o CloudFront nunca a encaminha.
- **`scripts/seed-data.json` e `scripts/seed-categories.json` são gerados** pelos testes golden (`internal/store/seed_golden_test.go`); nunca edite à mão. Regrave com `go test ./internal/store -run Golden -update`.
- `make build` gera o zip que o `serverless.yml` empacota (`artifact`): deploy sem `make build` antes sobe o binário velho ou falha.

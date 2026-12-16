# Testes — convenções e armadilhas

> Regra: TDD estrito, testes e lint verdes antes de commit — ver [`CLAUDE.md`](../CLAUDE.md). Aqui: como os testes deste repo funcionam e o que já fez teste passar ou falhar pelo motivo errado.

Estado atual: backend 5 casos (2 arquivos), frontend 4 casos (1 arquivo).

## Backend — Go

- `testing` + testify; table-driven quando há mais de um cenário ([`router_test.go`](../backend/internal/httpapi/router_test.go)).
- Handler testado com `httptest` sobre o engine Gin. A configuração (stage, e depois relógio e store) é **injetada** em `httpapi.Config`: nada de ler variável de ambiente dentro do pacote.
- A ligação com a Lambda é testada sem AWS: um `events.APIGatewayV2HTTPRequest` passa pelo adaptador ([`cmd/api/main_test.go`](../backend/cmd/api/main_test.go)). Se esse teste quebrar, o deploy sobe mas toda rota responde errado.
- Store (a partir da feature 02): mock da interface do cliente DynamoDB, afirmando sobre a entrada do comando. Ver `backend/CLAUDE.md`.

## Frontend — vitest + Testing Library

- `jsdom`, `globals: true`, `TZ=America/Sao_Paulo` em [`vite.config.ts`](../frontend/vite.config.ts).
- `fetch` mockado com `vi.stubGlobal('fetch', vi.fn<typeof fetch>(...))`. O oxlint exige o parâmetro de tipo no `vi.fn`.
- [`test-setup.ts`](../frontend/src/test-setup.ts) faz `cleanup`, `restoreAllMocks` e `unstubAllGlobals` no `afterEach`: mock restaurado no fim do corpo do teste vaza quando o teste falha antes (aconteceu no Livraria).

## Verificação

```sh
make -C backend test lint
npm --prefix frontend test && npm --prefix frontend run check && npm --prefix frontend run lint
```

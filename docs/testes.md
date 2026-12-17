# Testes — convenções e armadilhas

> Regra: TDD estrito, testes e lint verdes antes de commit — ver [`CLAUDE.md`](../CLAUDE.md). Aqui: como os testes deste repo funcionam e o que já fez teste passar ou falhar pelo motivo errado.

Estado atual: backend 122 funções de teste (189 casos com subtestes), frontend 87 casos.

## Backend — Go

- `testing` + testify; table-driven quando há mais de um cenário ([`router_test.go`](../backend/internal/httpapi/router_test.go)).
- Handler testado com `httptest` sobre o engine Gin. A configuração (stage, e depois relógio e store) é **injetada** em `httpapi.Config`: nada de ler variável de ambiente dentro do pacote.
- A ligação com a Lambda é testada sem AWS: um `events.APIGatewayV2HTTPRequest` passa pelo adaptador ([`cmd/api/main_test.go`](../backend/cmd/api/main_test.go)). Se esse teste quebrar, o deploy sobe mas toda rota responde errado.
- Domínio: os testes carregam o seed do handoff (`internal/domain/helpers_test.go`) e montam a lista limpa como o store fará. O `oracle_test.go` confere os números de `07-aceite.md`.
- Ações recebem um gerador de IDs; nos testes ele é sequencial (`novo-1`, `novo-2`...), então a transação inteira pode ser comparada com `assert.Equal`.
- Store: mock (testify/mock) da interface do cliente DynamoDB, afirmando sobre a entrada do comando (`internal/store/store_test.go`). A ida e volta do codec usa os itens que o próprio `Commit` montou como resposta do `Query`.
- Serviço (`internal/ledger`): store **falso em memória** que aplica as mesmas condições do `Commit` (`fake_test.go`), para provar conflitos de ponta a ponta. Corrida se testa com o `gate` (barreira no `Commit`), nunca contando com a ordem das goroutines.
- Testes golden (`internal/store/seed_golden_test.go`): `TestSeedDataGolden` e `TestSeedCategoriesGolden` geram e conferem o `scripts/seed-data.json` e o `scripts/seed-categories.json`. Se falhar depois de mudar o codec ou o seed, regrave com `go test ./internal/store -run Golden -update` e revise o diff do JSON.
- Auth: senhas por um `PasswordSource` falso (mapa em memória) e o SSM pela mesma estratégia de mock do DynamoDB (`internal/auth/mock_test.go`).
- `make test` roda com `-race`.

## Frontend — vitest + Testing Library

- `jsdom`, `globals: true`, `TZ=America/Sao_Paulo` em [`vite.config.ts`](../frontend/vite.config.ts).
- `fetch` mockado por rota com `mockApi` ([`test-api.ts`](../frontend/src/test-api.ts)): uma lista de respostas vira sequência e rota não declarada falha o teste. O oxlint exige o parâmetro de tipo no `vi.fn`.
- Foco: depois de uma ação que some com o botão focado (mover, excluir), afirme com `toHaveFocus()` para onde o foco foi; sem isso ele cai no `body` sem ninguém notar.
- [`test-setup.ts`](../frontend/src/test-setup.ts) faz `cleanup`, `restoreAllMocks` e `unstubAllGlobals` no `afterEach`: mock restaurado no fim do corpo do teste vaza quando o teste falha antes (aconteceu no Livraria).

## Verificação

```sh
make -C backend test lint
npm --prefix frontend test && npm --prefix frontend run check && npm --prefix frontend run lint
```

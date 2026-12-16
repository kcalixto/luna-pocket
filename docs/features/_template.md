# NN · Nome da feature

> Status: spec · Roteiro: [`docs/roadmap.md`](../roadmap.md)

## Objetivo
Uma ou duas frases: o que o usuário consegue fazer quando isto estiver pronto.

## Escopo
- O que entra.

## Fora do escopo
- O que fica para outra feature (e qual).

## Referências
- Regras: trechos de `docs/produto/luna.md` e do `CLAUDE.md` que esta feature toca.
- Handoff: telas (`docs/handoff/reference/capturas/*.png`), fluxos (`05-fluxos.md`), itens de `07-aceite.md`.

## Contrato da API
| Método e rota | Entrada | Saída | Erros |
|---|---|---|---|
| `GET /api/...` | | | `401` sem sessão |

## Dados
Tabelas, chaves e atributos novos ou alterados (snake_case inglês). Transações e itens de saldo afetados.

## Critérios de aceite
Cada critério é verificável e vira teste. Use os números do `seed.json` quando houver.
- [ ] ...

## Plano de testes (TDD)
Os testes que nascem RED, na ordem em que serão escritos.
1. Go `internal/...`: ...
2. Front `src/...`: ...

## Verificação em dev
Como provar no ambiente dev depois do deploy (curl, navegador).

## Perguntas em aberto
Itens que precisam do dono antes ou durante a implementação. Vazio = pronto para aprovar.

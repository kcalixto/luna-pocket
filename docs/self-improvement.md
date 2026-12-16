# Protocolo: manter estes docs vivos

Documentação de projeto pequeno apodrece por um motivo só: ninguém sabe **quando** atualizá-la. Este arquivo define os gatilhos. O resumo está no [`CLAUDE.md`](../CLAUDE.md).

## Gatilho → ação

| Quando | Faça | Onde |
|---|---|---|
| Fechou uma feature | Status `feita`, critérios marcados na spec, doc do escopo atualizado | `docs/roadmap.md`, `docs/features/`, `docs/<escopo>.md` |
| Mudou comportamento de um escopo | Atualize o doc do escopo. Se a **regra** mudou, atualize o `CLAUDE.md` também | `docs/<escopo>.md` + `CLAUDE.md` |
| Tomou decisão estrutural, ou descartou uma alternativa por um motivo que não é óbvio | Novo ADR | `docs/decisions/` |
| Perdeu tempo com uma armadilha (mock, layout, ambiente) | Registre o gotcha **com `file:line`** | doc do escopo dono |
| Descobriu que um doc contradiz o código | O código ganha: corrija o doc | onde estiver |
| Rota nova na API | Exige sessão (menos login e health) + teste de 401 sem sessão + linha no doc do escopo | — |
| Atributo novo no DynamoDB | Atualize `docs/dados.md` e a spec da feature | — |
| Script novo | Cabeçalho explicando o porquê + linha no `README.md` | — |
| Ideia fora do escopo da feature atual | "Fora do roteiro" no `docs/roadmap.md` | — |
| A própria estrutura não cobriu seu caso | Anote em "Gaps" no fim de `docs/README.md` | `docs/README.md` |

## Fim de sessão (checklist de 30 segundos)

Se a sessão mexeu em código de produção:

1. A regra mudou? → `CLAUDE.md`.
2. Aprendi algo que me custou tempo? → gotcha no doc do escopo, com `file:line`.
3. Decidi algo que alguém vai querer reverter sem saber o porquê? → ADR.
4. O roadmap e a spec refletem onde a feature parou?
5. Algum `file:line` que eu citei antes mudou de lugar? → conferir e corrigir.

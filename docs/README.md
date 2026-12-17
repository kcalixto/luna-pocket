# docs — mapa do código, o porquê e as armadilhas

As **regras** vivem no [`CLAUDE.md`](../CLAUDE.md) da raiz, que é sempre carregado. Estes arquivos carregam o que ele não tem:

- **onde** cada coisa está no código (com `file:line`),
- **por que** a regra é assim (e o que ela protege),
- os **gotchas** que já custaram retrabalho,
- a **receita de verificação** de cada escopo.

Nenhum doc aqui reescreve uma regra. Se algum contradisser o `CLAUDE.md`, o `CLAUDE.md` ganha e o doc está desatualizado: corrija-o.

## Material de origem

| Pasta | O que é |
|---|---|
| [produto/luna.md](produto/luna.md) | produto e modelo técnico do dono |
| [produto/design-brief.md](produto/design-brief.md) | brief que gerou o design (histórico) |
| [handoff/](handoff/README.md) | design aprovado: regras, dados, design system, telas, fluxos, aceite, lógica de referência com testes, tokens e assets |

## Trabalho

- [roadmap.md](roadmap.md): a ordem das features e o status de cada uma.
- [features/](features/): uma spec por feature, a partir de [`_template.md`](features/_template.md).
- [decisions/](decisions/README.md): decisões estruturais datadas.
- [self-improvement.md](self-improvement.md): o protocolo que impede estes docs de apodrecerem.

## Escopos

Um doc por escopo, criado pela feature que o inaugura. Os que ainda não existem estão sem link.

| Doc | Cobre | Núcleo do código | Nasce na feature |
|---|---|---|---|
| [dominio.md](dominio.md) | regras derivadas, recorrência, saldo | `backend/internal/domain/` | 01 |
| [dados.md](dados.md) | tabela, transações, saldo materializado | `backend/internal/store/`, `backend/internal/ledger/` | 02 |
| [auth.md](auth.md) | login, sessão, senhas no SSM | `backend/internal/auth/`, `frontend/src/telas/Login.tsx` | 03 |
| [ui.md](ui.md) | casca, componentes, armadilhas de layout | `frontend/src/componentes/`, `frontend/src/App.tsx` | 04 |
| [infra.md](infra.md) | serverless.yml, CloudFront, CI/CD, deploy | `backend/serverless.yml`, `.github/workflows/` | 00 |
| [testes.md](testes.md) | convenções de teste e armadilhas | — | 00 |

## Gaps desta estrutura

Anote aqui o que a estrutura não cobriu bem, em vez de improvisar em silêncio.

- Não há auditoria automática dos docs (links e `file:line`). O Livraria tem `scripts/check-docs.mjs`; portar quando houver docs de escopo.

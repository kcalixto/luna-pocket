---
name: feature
description: Rito para levar uma feature do Luna do roteiro até o deploy dev — spec aprovada, TDD, verificação, docs e commit na development. Use quando o usuário pedir para "começar a próxima feature", "fazer a feature NN", "seguir o roadmap" ou retomar uma feature em andamento.
---

# Rito de uma feature

O projeto anda uma feature por vez. Este rito tem **duas paradas obrigatórias com o dono**: aprovar a spec (passo 2) e fechar a feature (passo 6). Não pule nenhuma.

## 1. Escolher

- Leia `docs/roadmap.md`. Se o usuário não nomeou a feature, a próxima é a primeira que não está `feita`.
- Se houver uma feature `em andamento`, retome-a em vez de começar outra.
- Leia o `CLAUDE.md` da raiz, o `CLAUDE.md` do pacote que vai mexer e as referências da linha do roteiro (handoff e `docs/produto/luna.md`).

## 2. Spec (parada: aprovação do dono)

- Feature que ainda não está no roteiro (um pedido novo do dono)? Comece pela skill `nova-feature`: ela faz o levantamento e escreve a spec. Volte para cá no passo 3, depois da aprovação.
- Copie `docs/features/_template.md` para `docs/features/NN-nome.md` e preencha. Critérios de aceite verificáveis, com números do `seed.json` quando houver.
- Tudo que for ambíguo vai em **Perguntas em aberto**, com a sua recomendação. Não invente regra.
- Mude o status no roteiro para `spec` e **apresente a spec ao dono**. Só siga com a aprovação dele (status `aprovada`).

## 3. Implementar em TDD

- Status `em andamento`.
- Siga o **Plano de testes** da spec: cada teste nasce **RED**, roda e falha pelo motivo certo, e só então vem o código mínimo para ficar verde. Refatore com tudo verde.
- Commit pequeno na `development` a cada passo verde (testes + lint passando).
- Algo fora do escopo apareceu? Anote em "Fora do roteiro" no `docs/roadmap.md` e siga.
- Descobriu que a spec estava errada? Pare, corrija a spec e avise o dono antes de seguir.

## 4. Verificar

```sh
make -C backend test lint
npm --prefix frontend test -- --run && npm --prefix frontend run check
```

Tudo verde. Depois, o `code-reviewer` (agente) no diff da feature; corrija o que ele achar de real.

## 5. Deploy dev

- Push na `development` (o CI testa e faz o deploy dev).
- Rode a seção **Verificação em dev** da spec contra o ambiente real.
- **Nunca** push ou merge na `main` sem autorização explícita do dono.

## 6. Fechar (parada: o dono confere)

- Marque os critérios de aceite da spec e mude o status no roteiro para `feita`.
- Siga o checklist de fim de sessão em `docs/self-improvement.md` (doc do escopo, gotchas, ADR).
- Resuma para o dono: o que foi entregue, como conferir em dev e o que ficou anotado para depois. Pergunte se pode seguir para a próxima feature.

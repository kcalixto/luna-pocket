---
name: nova-feature
description: Levantamento de uma feature nova do Luna, antes da spec. Lê o código e as regras, caça contradições, pergunta ao dono em rodadas (sempre com uma recomendação), registra as respostas e escreve a spec para aprovar; depois entrega para a skill `feature`. Use quando o dono trouxer um pedido ou uma ideia que ainda não está no roteiro ("nova feature", "quero que…", "dá para…", uma mudança de comportamento ou de tela).
---

# Levantar uma feature nova

O objetivo é chegar a uma spec que o dono aprova sem surpresas. **Nesta skill não se escreve código.** Ela termina com a spec apresentada; a aprovação e o resto do caminho são da skill `feature`, a partir do passo 3.

## 1. Entender o pedido

- Reescreva o pedido em uma frase, com as palavras do dono. Separe três coisas: o que ele pediu, o que está implícito e o que é só exemplo.
- Se o pedido tiver várias features, cada uma ganha a sua linha no roteiro e a sua spec.
- Pedido junto com outra tarefa (como "e crie X")? Faça as duas, mas mantenha cada uma no seu passo.

## 2. Ler antes de perguntar

- Leia o `CLAUDE.md` da raiz e `docs/produto/luna.md` para as regras, e `docs/roadmap.md` para saber se a feature já existe, foi descartada ou está em "Fora do roteiro".
- Leia também as specs das features vizinhas, `docs/ui.md` e o `CLAUDE.md` do pacote que vai mudar.
- Ache no código **cada coisa que o pedido nomeia**: tela, botão, texto, rota, campo. Anote o `file:line`. Se a área for desconhecida, use o agente `explorer`.
- Levante o que já existe e pode ser reaproveitado: linhas, folhas, filtros, somas, rotas da API.
- Diga de onde vêm os dados, se a feature é só front ou se precisa de backend, e o que é regra derivada, que mora no Go ([ADR 0004](../../../docs/decisions/0004-regra-derivada-no-backend.md)).

## 3. Caçar contradições

Faça a lista **antes** de perguntar. Para cada ponto do pedido, confira contra:

- **As regras** (`CLAUDE.md` e `luna.md`):
  - "do usuário" quer dizer pessoa efetiva;
  - o mês de um lançamento é o mês da data dele;
  - o saque da outra pessoa é só leitura;
  - o estado é derivado;
  - nada que esteja fora do MVP.
- **O que já existe**:
  - o nome que o dono usou existe na tela? Por exemplo, ele fala "Despesas" e a tela diz "A pagar";
  - a feature duplica uma tela que já existe?
  - mexer numa peça compartilhada (uma linha, uma folha) muda outra tela sem querer?
- **O próprio pedido**: trechos que se contradizem e casos que ele não cobre, como a home da outra pessoa, lista vazia, sem conexão, erro de carga, outro mês, ou um item que muda com a tela aberta.
- **O handoff**: tela ou texto que não existe lá vira **texto novo** para o dono aprovar.
- **As bordas**:
  - toque ≥ 44 px, teclado e leitor de tela;
  - 390 px;
  - o voltar do Android e a recarga;
  - `prefers-reduced-motion`.

O que uma regra já decide **não vira pergunta**. Vira uma nota na spec, como "pela regra X, fica Y", e entra no resumo para o dono.

## 4. Perguntar em rodadas

- Use o `AskUserQuestion`, com até 4 perguntas por rodada. Na primeira rodada vai o que muda a estrutura (por onde se entra, de quem são os dados, qual período, quais filtros); os detalhes ficam para depois.
- **Cada pergunta se sustenta sozinha**, porque o dono pode estar vendo só o diálogo. Diga em uma frase o que você achou no código, por exemplo: "A Home não tem 'Despesas'; o card do topo tem 'A pagar'".
- As opções são concretas e se excluem. A recomendada vem primeiro, com "(Recommended)" no rótulo e o porquê na descrição. Quando a dúvida for visual, use `preview`.
- Não pergunte o que tem um padrão óbvio no projeto, como reaproveitar a linha e a folha que já existem. Isso vai para a spec como recomendação.
- Depois de cada rodada, veja se as respostas criaram contradição nova ou abriram outra pergunta. Se sim, faça mais uma rodada. Pare quando tudo o que sobrar tiver uma recomendação razoável: isso vai para a spec, marcado como recomendação.
- Se o dono responder "Other" com texto livre, leia de novo à procura de contradição antes de seguir.

## 5. Registrar e escrever a spec

- No `docs/roadmap.md`, a linha da feature vai com status `spec`, numa rodada nova se for o caso. As respostas entram em "Respostas da rodada N (AAAA-MM-DD)", com as palavras do dono.
- Escreva a spec em `docs/features/NN-nome.md`, a partir do `_template.md`. Ela traz:
  - o que o dono respondeu;
  - o que ainda é recomendação sua, marcado como tal;
  - os textos novos da interface, numa lista para aprovar;
  - as notas do tipo "pela regra X";
  - os critérios de aceite com números do `seed.json`;
  - um **Fora do escopo** explícito, dizendo o que ficou de fora e por quê;
  - o plano de testes, na ordem do TDD.
- Commit "docs: spec da NN" na `development`.

## 6. Apresentar (parada: o dono aprova)

- Mostre ao dono em poucas linhas:
  - o que a feature faz;
  - as contradições encontradas e como cada uma ficou;
  - as recomendações que ele ainda não viu;
  - os textos novos.
- Termine perguntando se pode aprovar a spec.
- Se o dono aprovar, a spec passa para `aprovada` e você segue a skill `feature` a partir do passo 3, com TDD. Se ele pedir mudança, volte ao passo 3 desta skill com o que mudou.

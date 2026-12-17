# 05 · Categorias

> Status: feita (aprovada pelo dono em 2026-12-17, com o plano) · Roteiro: [`docs/roadmap.md`](../roadmap.md)

## Objetivo
Em Ajustes, criar, editar e excluir categorias (nome, cor, ícone Lucide). Excluir é bloqueado enquanto houver lançamentos; o caminho guiado move tudo para outra categoria antes.

## Referências
`docs/produto/luna.md` (Categoria), `docs/handoff/docs/01-produto.md`, `02-dados.md`, `04-telas.md` (Ajustes, ExcluirCategoria), `05-fluxos.md` (Excluir categoria), `07-aceite.md` ("Móveis"), `reference/capturas/{Ajustes,ExcluirCategoria}.png`, `reference/logica/dominio.mjs` (`lancamentosDaCategoria`, `moverLancamentos`).

## Regras
- Uma lista única para receita, despesa e saque (`CLAUDE.md`, `luna.md`).
- **"Lançamentos da categoria"**, o número que a tela mostra e que bloqueia a exclusão, conta:
  - despesas e receitas **registradas e não excluídas**, inclusive cada parcela e cada ocorrência materializada;
  - saques;
  - modelos fixos (cada modelo conta 1).

  As fantasmas não contam: são infinitas e herdam do modelo.
- **Excluir** é bloqueado (`409 category_in_use`) se a contagem for > 0.
- A exclusão é **lógica** (`deleted: true`):
  - a Lambda continua sem `DeleteItem` (ADR 0001);
  - lançamentos excluídos que ainda apontem para ela continuam resolvendo o nome.
- **Mover** transfere **tudo** que aponta para a categoria, inclusive os excluídos, para não sobrar referência.
  - Cada item é regravado com a trava de versão (`version`) em `Commit`s de até 100 itens.
  - Se alguém gravou no meio, dá `409` e a pessoa repete. O mover é idempotente: só pega o que ainda está na categoria de origem.
- **Validação**:
  - nome sem espaços nas pontas, com 1 a 40 caracteres e único entre as não excluídas (sem diferenciar maiúsculas) → `409 name_taken`;
  - cor ∈ paleta;
  - ícone ∈ lista curada.

  As listas canônicas ficam em `backend/internal/category/options.json` (embutido no Go), e um teste do front confere que o mapa de ícones cobre a lista.

## Contrato da API (tudo atrás de sessão)
| Rota | Entrada | Saída | Erros |
|---|---|---|---|
| `GET /api/categories` | | `200 [{id,name,color,icon,count}]` (só as não excluídas) | |
| `POST /api/categories` | `{name,color,icon}` | `201 {category}` | `400 invalid_name/invalid_color/invalid_icon`, `409 name_taken` |
| `PUT /api/categories/:id` | `{name,color,icon}` | `200 {category}` | `404`, `400`, `409 name_taken`, `409 conflict` |
| `POST /api/categories/:id/move` | `{to}` | `200 {moved}` | `400 same_category`, `404` (origem ou destino), `409 conflict` |
| `DELETE /api/categories/:id` | | `204` | `404`, `409 {error:"category_in_use", count}` |

## Dados
- Partição `CATEGORY`, `sk` = id, com `name`, `color`, `icon`, `deleted?` e `version`.
- O id novo é `cat_` + texto aleatório (`crypto/rand`), gerado no `cmd/api/main.go` e injetado no serviço (o gerador do ledger ainda não está ligado no main).
- Os 10 do seed mantêm os ids do handoff (`moradia`, `contas`...).
- Nenhuma transação nem saldo é tocado.

## Front (Ajustes; edição e criação não foram desenhadas, seguem o padrão)
- **Lista "Categorias · N"** com o botão "+ Nova", ordenada por nome (`Intl.Collator('pt-BR')`, que é apresentação).
  - Cada linha tem ladrilho, nome, a contagem e `›`. A contagem aparece como "N lançamentos", "1 lançamento" ou "Nenhum lançamento".
  - Sair continua no fim.
- **Componente `Ladrilho`** (44×44, raio 14, fundo cor+`1F`, borda cor+`33`, ícone 20 na cor), reaproveitado nas features 07 e seguintes.
- **Folha "Nova categoria" / "Editar categoria"**:
  - campo Nome;
  - Cor: círculos da paleta, como rádio, com a selecionada em anel e check, como no perfil da captura;
  - Ícone: grade de rádio;
  - prévia do ladrilho ao vivo;
  - botão **Salvar**;
  - na edição, **Excluir** (variante perigo).
- **Excluir**:
  - com contagem 0: confirmação simples ("Excluir “X”?", Cancelar | Excluir), conforme `05-fluxos.md`;
  - com contagem > 0: folha **ExcluirCategoria** em 2 etapas, como na captura:
    1. aviso laranja "Esta categoria tem N lançamentos…", as etapas **1 Mover lançamentos → 2 Excluir categoria**, os destinos em rádio (todas as outras categorias) e **Mover N lançamentos para X**;
    2. depois de mover, **Excluir categoria** fica habilitado. Antes disso, ele aparece desabilitado com cadeado e "Libera quando ‘X’ ficar vazia.".
- **Textos não desenhados** (na seção Perguntas da spec):
  - "Dê um nome para a categoria.";
  - "Já existe uma categoria com esse nome.";
  - "Não deu para salvar. Tente de novo.";
  - "Alguém mexeu nesses lançamentos agora. Tente de novo.".

## Fora do escopo
- Perfil (feature 06).
- O seletor de categoria dentro dos formulários (07, 10, 11 reaproveitam o `Ladrilho` e o `GET`).
- Reordenar categorias à mão.

## Critérios de aceite
- [x] Domínio (porta de `lancamentosDaCategoria`/`moverLancamentos`, `07-aceite.md`):
  - "Móveis" não pode ser excluída; depois de mover para "Moradia", pode;
  - a contagem de Moradia passa a ser a soma das duas;
  - mover para a mesma categoria é erro.
- [x] A contagem ignora lançamentos excluídos e fantasmas; um modelo fixo conta 1.
- [x] O mover regrava inclusive os excluídos, com a versão lida; mais de 100 itens viram vários `Commit`s.
- [x] `DELETE` com lançamentos → `409 category_in_use` com `count`; vazia → `204` e some do `GET`, com o item gravado como `deleted`, nunca apagado.
- [x] Validação: nome vazio, só com espaços ou com mais de 40 caracteres → 400; nome repetido (sem diferenciar maiúsculas) → 409; cor ou ícone fora da lista → 400.
- [x] Front:
  - a lista com a contagem e "+ Nova";
  - criar e editar, com a prévia ao vivo;
  - excluir vazia pela confirmação simples;
  - "Móveis" pela folha de 2 etapas, com Excluir desabilitado até mover;
  - os erros aparecem inline.
- [x] Um teste do front confere que todo ícone de `options.json` tem componente Lucide e que as cores batem.
- [x] `make test lint` e os testes, check, lint e build do front verdes.

## Plano de testes (TDD)
1. `internal/domain/category_test.go`: contagem e mover sobre o seed (o oráculo de "Móveis").
2. `internal/store`: `Categories()` e `CategoryWrite` no `Commit` (mock DynamoDB: condições de versão, `deleted`).
3. `internal/category/service_test.go`: validação, contagem, mover em lotes (store falso como o do ledger), excluir bloqueado ou lógico.
4. `internal/category/handler_test.go`: códigos e corpos.
5. `httpapi/router_test.go`: as rotas atrás da sessão.
6. Front:
   - `api/categorias.test.ts`;
   - `Ladrilho.test.tsx`;
   - `opcoes.test.ts` (cobertura do `options.json`);
   - `FormCategoria.test.tsx`;
   - `ExcluirCategoria.test.tsx`;
   - `Ajustes.test.tsx`.

## Carga
- O golden do store passa a gerar também `scripts/seed-categories.json`: as 10 categorias, saídas do mesmo codec.
- Novo `scripts/seed-categories.sh <dev|prd>`:
  - confere cada cor e ícone contra `internal/category/options.json` e recusa se algum estiver fora (categoria fora das listas não se edita depois);
  - grava item a item com `put-item` e `attribute_not_exists(pk)`;
  - **recusa** se a partição `CATEGORY` já tiver itens, para não pisar em categorias editadas;
  - em dev, roda antes ou depois do `seed-data.sh`.
- O `seed-data.json` não muda.

## Verificação em dev
- Depois do push e do CI verde:
  - `/api/categories` sem cookie → 401;
  - `/ajustes` devolve o `index.html` (200);
  - a partição `CATEGORY` de `luna-tb-main-dev` tem as 10 do seed.
- No celular, o dono confere a lista, criar e editar, a exclusão simples e a guiada.

**Resultado (2026-12-17, CI `3ea47e8` verde):** `/api/categories` e `/api/me` sem cookie 401; `/` e `/ajustes` 200. A partição `CATEGORY` em dev tem as 10 do seed e mais uma criada pela tela ("teste"); "Saúde" está gravada com `deleted: true` (exclusão lógica, não apagada), o que mostra o caminho de criar, mover e excluir rodando no ambiente real.

**Revisão (`code-reviewer`)**: achados corrigidos em `3ea47e8`. Ficou no roadmap: lançar só em categoria viva (07, 10, 11).

## Perguntas em aberto (seguindo a recomendação; o dono pediu para seguir sem perguntas)
- Ícones: lista curada (~40, casa e finanças) em `options.json`, em vez de todos os do Lucide.
- Cores: paleta fixa com as 10 cores das categorias do handoff.
- prd começa com as 10 categorias do handoff (`scripts/seed-categories.sh prd`); o dono pode editar o JSON antes ou mudar tudo pela tela.
- Ordem da lista: por nome (a captura segue a ordem do mock).
- Textos não desenhados: os quatro listados em Front, mais os que a implementação pediu:
  - "Não deu para mover. Tente de novo." e "Não deu para excluir. Tente de novo.";
  - "Não deu para carregar as categorias." com o botão "Tentar de novo";
  - "Crie outra categoria para receber os lançamentos." (quando só existe uma);
  - "Pronto: “X” ficou vazia." (anunciado depois de mover, na etapa 2);
  - a contagem 0 aparece como "Nenhum lançamento";
  - confirmação simples: título "Excluir “X”?", botões Cancelar | Excluir (o padrão "Cancelar | **Ação**" do handoff).
- Cores e ícones ganham nomes em pt-BR para o leitor de tela (Azul, Ciano... / Casa, Lâmpada...), em `frontend/src/categorias/opcoes.ts`.

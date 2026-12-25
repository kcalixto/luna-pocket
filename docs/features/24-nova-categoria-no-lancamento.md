# 24 · Nova categoria dentro de "Escolher categoria"

> Status: feita · Roteiro: [`docs/roadmap.md`](../roadmap.md) (rodada 5)

## Objetivo
Quem está lançando e não acha a categoria cria uma ali mesmo, na folha "Escolher categoria", sem perder o que já preencheu. Hoje é preciso abandonar o formulário, ir a Ajustes, criar e recomeçar.

## Escopo

### O que o dono respondeu (2026-12-25)
- **Onde**: em todos os formulários que usam a folha (despesa, receita e saque, ao lançar e ao editar).
- **Ao salvar**: a categoria nova já fica escolhida e volta para o formulário.
- **Posição**: botão no fim da lista. Ele rola com ela, não é fixo.

### Comportamento
1. No fim da folha "Escolher categoria" há o botão **"Nova categoria"** (ícone `Plus`, no estilo do "Nova receita" da folha A receber).
2. Ele abre, empilhada, a **mesma folha "Nova categoria" de Ajustes** (nome, cor, ícone, prévia e os mesmos erros). O `x`, o Esc, o véu e o voltar do Android voltam para a lista, sem criar nada.
3. Salvar cria, escolhe a categoria, limpa o erro "Escolha a categoria." e fecha as duas folhas. Valor, nome, data e o resto continuam preenchidos.

### Recomendações aprovadas com o plano
- **A lista da folha vem por nome**, como em Ajustes. Antes vinha na ordem do `id` no banco, e uma categoria nova (`cat_…`) cairia num lugar sem lógica.
- **Lista vazia**: o botão aparece logo abaixo do texto. **Carregando ou com erro**: sem botão.
- **Fechar "Nova categoria" com o salvamento em curso**: se a criação der certo, a categoria entra na lista, mas não é escolhida. Sem isso, a resposta atrasada trocaria uma categoria escolhida nesse meio-tempo.
  - Reabrir "Nova categoria" com o primeiro salvamento em curso é o mesmo caso: a resposta não fecha a folha nem apaga o que está sendo digitado (achado da revisão).
- **Ajustes atrás do "+"**: a lista de Ajustes recarrega quando uma categoria é criada pelo "+" e quando um lançamento é salvo (a contagem também ficava velha).
  - Ela usa a `versao` do app, que também sobe quando a conexão volta: Ajustes passou a reler aí também, como as outras telas. De duas leituras em curso, só a mais nova escreve na tela (achado da revisão).

### Pelas regras que já existem
- A categoria criada **fica criada** mesmo se o lançamento for cancelado: é cadastro, não rascunho.
- A lista é única: a categoria criada numa receita serve a despesas e saques.
- Nome repetido: "Já existe uma categoria com esse nome.", com a folha aberta. Sem conexão: "Não deu para salvar. Tente de novo.".

### Textos novos (aprovados)
- Botão: **"Nova categoria"** (já é o título da folha).
- Lista vazia: **"Nenhuma categoria ainda."**, no lugar de "Crie uma categoria em Ajustes.".

## Fora do escopo
- Editar, excluir ou mover categoria pela folha: continua em Ajustes.
- Busca na lista.
- Sugerir a categoria existente quando o nome se repete.
- Backend: nada muda.

## Referências
- Regras: `docs/produto/luna.md` (Categoria), [05](05-categorias.md) (validação e textos do formulário), [07](07-despesa-lancar-e-listar.md) (a folha "Escolher categoria").
- Handoff: nem o seletor nem a criação de categoria foram desenhados (`06-decisoes.md`, "Telas não desenhadas"); seguem os padrões que já existem no app.

## Contrato da API
Nada novo. Usa o `POST /api/categories` da [05](05-categorias.md), que devolve `201 {category}`.

## Dados
Nenhuma mudança.

## Critérios de aceite
- [x] A lista vem por nome. As 10 do seed mais "Carro": Carro, Contas da casa, Freela, Lazer, Mercado, Moradia, Móveis, Pets, Presentes, Salário, Saúde.
- [x] O botão "Nova categoria" vem depois da lista; com a lista vazia, vem depois de "Nenhuma categoria ainda."; carregando ou com erro, não aparece.
- [x] Criar "Carro" escolhe a categoria, mantém valor e nome digitados, e o lançamento vai com o `category_id` da nova (despesa, receita e saque; lançar e editar).
- [x] Reabrir a folha mostra "Carro" marcada, sem novo `GET`.
- [x] Fechar "Nova categoria" volta para a lista, sem criar.
- [x] Fechar com o `POST` em curso acrescenta a categoria sem escolher.
- [x] `409 name_taken` mantém a folha aberta com o aviso.
- [x] Depois de criar, o foco volta para o campo Categoria, nada fica `inert` e não sobra voltar "morto".
- [x] Em Ajustes, "+" → Despesa → criar categoria → cancelar o lançamento: a lista de Ajustes já mostra a nova.

## Plano de testes (TDD)
1. `src/categorias/ordem.test.ts`: a ordem por nome.
2. `src/telas/ajustes/FormCategoria.test.tsx`: `onSalvo` recebe a categoria criada, e a editada na edição.
3. `src/componentes/Folha.test.tsx`: duas empilhadas fecham juntas; o foco vai para quem abriu a de baixo. O jsdom ignora `inert` no foco: o teste simula isso.
4. `src/telas/despesa/EscolherCategoria.test.tsx` (novo): ordem, botão, vazio, carregando, erro, fechar e fechar com o `POST` em curso.
5. `src/telas/despesa/FormDespesa.test.tsx` e `src/telas/saque/FormSaque.test.tsx`: criar e escolher, reabrir, nome repetido, edição.
6. `src/App.test.tsx`: Ajustes atrás do "+".

## Verificação em dev
No navegador, em 390 px:
- "+" → Despesa, preencher valor e nome, Categoria → rolar → Nova categoria → salvar: volta com tudo preenchido e o foco no campo Categoria.
- O voltar do navegador com as três folhas abertas fecha uma por vez.
- Repetir em Nova receita, Novo saque e Editar despesa.
- Em Ajustes, criar pelo "+" e cancelar: a lista atualiza.
- Apagar no fim as categorias e os lançamentos de teste.

Em 2026-12-25 o roteiro acima rodou no navegador com a API simulada, antes das correções da revisão (que têm só teste automatizado). Em dev foi conferido só o que não pede login (site publicado e API no ar); o dono mandou fechar e publicar em prd.

## Perguntas em aberto
Nenhuma.

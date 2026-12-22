# 21 · Lançamentos da categoria nos Gráficos

> Status: feita · Roteiro: [`docs/roadmap.md`](../roadmap.md) (rodada 3)

## Objetivo
Nos Gráficos, tocar numa categoria da legenda e ver os lançamentos que formam aquele valor, com os filtros da tela aplicados (período, pessoa, status ou estado). Tocar num lançamento o abre para ver ou editar.

## Escopo
- **Legenda tocável**:
  - cada linha da legenda (`Legenda.tsx`) vira um botão da linha inteira (≥ 44 px), com `aria-label` "Ver lançamentos de {categoria}";
  - o anel não é tocável (fatias pequenas não dão 44 px).
- **Folha da categoria** (`FolhaCategoria`, sobre a `Folha`):
  - **título**: o nome da categoria ("Sem categoria" quando ela não existe mais);
  - **subtítulo**: a aba e o recorte, por exemplo "Despesas · 1 a 15 de dez." ou "Saques · dezembro" (o mesmo `rotuloPeriodo`/`nomeMes` do anel);
  - **topo**: "N lançamentos · R$ X" ("1 lançamento" no singular). **R$ X é o valor da categoria na legenda.**
- **A lista**, em ordem de data (a mais antiga primeiro), com as linhas que já existem:
  - **despesa**: `LinhaDespesa`, com a pessoa efetiva e as pílulas Separar e Pagar;
  - **saque**: `LinhaSaque`, com Restituir, ou só leitura se for da outra pessoa;
  - **receita**: a linha de `Receitas.tsx`, extraída para `componentes/LinhaReceita.tsx`.
- **Os mesmos filtros do anel**: entram exatamente os lançamentos que somam a fatia (pessoa, categoria, status ou estado e período).
  - Saques com Estado **Pendente** somam o que falta; com **Restituído**, o que voltou. A linha continua mostrando "R$ x de R$ y devolvidos" e o que falta.
  - Um saque com 0 no estado (por exemplo, Restituído sem nada devolvido) fica de fora, como no anel.
- **Tocar num lançamento** abre as folhas que já existem, empilhadas sobre a folha da categoria:
  - **despesa**: o Detalhe, com editar e excluir; a pílula abre Separar ou Pagar;
  - **saque próprio**: o Editar saque; a pílula abre Restituir;
  - **saque da outra pessoa**: o saque só leitura (`SaqueSoLeitura`);
  - **receita**: o Editar receita (`FormDespesa tipo="receita"`, com a lixeira e o `ExcluirLancamento`, como na folha Receitas).
- **Depois de uma ação** (salvar, separar, pagar, restituir, excluir), os Gráficos recarregam e a pílula do saldo relê.
  - A folha da categoria continua aberta, e a lista e o total saem dos dados novos.
  - Se a lista ficar vazia (por exemplo, com Status Pendente, depois de separar a única pendente), aparece "Nada mais com esses filtros.".
- **Trocar de aba, de mês ou de filtro** não acontece com a folha aberta (ela é modal). Fechar volta aos Gráficos como estavam.

## Fora do escopo
- Tocar nas fatias do anel; filtrar ou ordenar dentro da folha; abrir lançamentos a partir do "% da renda" ou do "Cada saque, dividido".
- Backend: nada muda. A lista é filtro sobre o `/api/month` ([ADR 0004](../decisions/0004-regra-derivada-no-backend.md)).

## Referências
- Regras: `CLAUDE.md` (o front só soma, agrupa e filtra; pessoa efetiva; saque da outra pessoa só leitura).
- Handoff: `Graficos.png`, `GraficosSaques.png` e as linhas de `03-design-system.md`. A folha da categoria não está desenhada: segue a `Folha` e as linhas da Home.
- Código:
  - `frontend/src/telas/graficos/` (`Graficos.tsx`, `agrupar.ts`, `Legenda.tsx`, `periodo.ts`);
  - `telas/home/FolhaConta.tsx`, `telas/home/Receitas.tsx` e `telas/saque/SaqueSoLeitura.tsx`;
  - o jeito de abrir do Histórico (`telas/historico/Historico.tsx`).

## Contrato da API
Sem mudança. Usa `GET /api/month?month=` e as rotas das folhas que já existem.

## Dados
Sem mudança.

## Critérios de aceite
Fixtures de dezembro do seed (`telas/gestao/fixtures-teste.ts`, hoje 16/12/2026, logado como UserA).

- [x] **Despesas › Contas da casa**, mês inteiro:
  - a folha tem o título "Contas da casa", o subtítulo "Despesas · dezembro" e "4 lançamentos · R$ 555,00";
  - em ordem: Luz (10), Gás (14), Internet (20) e Água (22).
- [x] **Com Período de 1 a 15 de dez. e Pessoa UserA**: "2 lançamentos · R$ 340,00" (Luz e Gás; Gás entra por UserA, que separou), igual à legenda. O subtítulo é "Despesas · 1 a 15 de dez.".
- [x] **Com Pessoa UserB**: "1 lançamento · R$ 95,00" (Água; Gás é de UserA, pela pessoa efetiva).
- [x] **Com Status Pendente**: "2 lançamentos · R$ 305,00" (Luz e Água).
- [x] **Moradia**: "2 lançamentos · R$ 3.080,00", com Aluguel (5) antes de Condomínio (8), as duas "Paga", sem pílula.
- [x] **Saques › Saúde**:
  - sem estado: "1 lançamento · R$ 200,00" (Farmácia);
  - com Estado Pendente: "1 lançamento · R$ 50,00";
  - com Estado Restituído: "1 lançamento · R$ 150,00".
- [x] **Saques › Presentes** (de UserB): a linha é só leitura, e tocar abre o saque só leitura.
- [x] **Receitas › Salário**: "3 lançamentos · R$ 12.500,00"; com Pessoa UserB, "2 lançamentos · R$ 6.000,00". Tocar abre o "Editar receita".
- [x] **Tocar em Luz** abre o Detalhe; a pílula Separar abre o Separar. Tocar em Farmácia abre o Editar saque.
- [x] **Depois de separar** a Luz com Status Pendente, os Gráficos recarregam e a folha fica com "1 lançamento · R$ 95,00" (Água). Separada também a Água, aparece "Nada mais com esses filtros.".
- [x] A linha da legenda é um botão de ≥ 44 px com "Ver lançamentos de {categoria}". Esc, véu e x fecham a folha, e o foco volta à linha.

## Plano de testes (TDD)
1. `src/telas/graficos/agrupar.test.ts`:
   - os filtros de cada aba viram predicados (`passaDespesa`, `passaSaque`, `passaReceita`), e os testes de `porCategoria*` que já existem continuam verdes;
   - `lancamentosDaCategoria(aba, dados, filtro, categoriaId)` nas três abas, com pessoa, status, estado (pendente, restituído, sem devolução) e período;
   - a soma de cada lista é igual à fatia de `porCategoria*`.
2. `src/componentes/LinhaReceita.test.tsx`: a linha extraída, com o `Receitas` continuando verde.
3. `src/telas/graficos/Legenda` (no `Graficos.test.tsx`): a linha é botão, tem o `aria-label` e chama `onAbrir`.
4. `src/telas/graficos/FolhaCategoria.test.tsx`: título, subtítulo, "N lançamentos · R$ X", ordem por data e o vazio.
5. `src/telas/graficos/Graficos.test.tsx`: os critérios acima com o `MES_API`, incluindo abrir cada tipo e a recarga depois de separar (o `mockApi` declara as rotas).
6. `App.test.tsx` continua verde com a Casca passando `eu`, `today` e `onMudou` aos Gráficos.

## Verificação em dev
- CI verde no push da `development`.
- O bundle tem "Ver lançamentos de" e "Nada mais com esses filtros.".
- No celular, em Gráficos de dezembro em dev: filtrar por período e pessoa, tocar numa categoria, conferir que o total bate com a legenda, abrir um lançamento e voltar.

## Perguntas em aberto
Nenhuma: as respostas da rodada 3 fecham o escopo. Decisões de tela para o dono aprovar junto com esta spec:
- **Textos**: "Ver lançamentos de {categoria}" (leitor de tela), "N lançamentos · R$ X" / "1 lançamento · R$ X" e "Nada mais com esses filtros.".
- **Linhas com ação**: a folha usa as mesmas linhas da Home, com Separar, Pagar e Restituir. Recomendação: manter, porque é o mesmo jeito de agir em todo o app.
- **Ordem por data**, a mais antiga primeiro, como no "Cada saque, dividido".

## Decisões na implementação
- **Recarga que falha** depois de uma ação (achado da revisão): os Gráficos guardam a última leitura boa do mês. A folha da categoria continua aberta com a lista de antes e mostra "Não deu para carregar os gráficos." com "Tentar de novo" (o mesmo texto da tela); sem folha aberta, o aviso fica no topo. Antes da 21 não havia ação nos Gráficos, então isso não acontecia.
- **Leitor de tela**: o botão da legenda se chama "Ver lançamentos de {categoria}" (o texto da spec) e descreve o valor e o % (`aria-describedby`), que de outro modo deixariam de ser lidos.
- **Saque da outra pessoa na folha**: a linha só leitura ganhou `onVer`, que abre a vista só leitura. Na Home, o só leitura continua sem abrir.
- **Ajuste de CSS da feature 18**: a classe da vista só leitura (`.so-leitura`) também pegava a linha de saque só leitura e a virava em coluna (na Home da outra pessoa e na folha). A vista virou `.saque-so-leitura`.
- **Foco**: ao fechar a folha, o foco volta à linha da legenda. Se a linha sumiu (a categoria saiu do gráfico depois de uma ação), o foco fica no corpo da página, como já acontece na Home quando a conta paga sai da lista.


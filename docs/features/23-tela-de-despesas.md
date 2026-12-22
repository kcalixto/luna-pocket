# 23 · Tela de Despesas

> Status: spec · Roteiro: [`docs/roadmap.md`](../roadmap.md) (rodada 4, respostas de 2026-12-22)

## Objetivo
Uma tela para ver as despesas e os saques do mês, em qualquer estado: pendente, separada ou paga, e a restituir, restituído ou sem devolução. Ela tem filtros e um total. Pela Gestão mostra os dois; pela Home, a pessoa da home que está aberta.

## Escopo

### Por onde se entra
- **Home**: a coluna **"A pagar"** do card do topo fica tocável, com a seta (`ChevronRight`), como o "A receber". Ela abre a tela da **pessoa da home aberta**, que pode ser a outra pessoa, pelo seletor do topo.
- **Gestão**: no card "Totais do mês", a linha **"Despesas"** abre a tela dos dois com Tipo Tudo. A linha **"Saques"** abre a mesma tela já filtrada em Saques. A linha "Receitas" continua sem toque.

### A tela
- **Rotas** (recomendação): `/despesas` pela Home e `/gestao/despesas` pela Gestão. A Gestão abre com Tipo Saques por `?tipo=saques`.
  - A aba acesa é a de onde se veio: Home ou Gestão.
  - O voltar da barra ("Voltar para a Home" ou "Voltar para a Gestão", como no Histórico) e o voltar do Android voltam para a tela anterior.
- **A home escolhida passa a morar na `Casca`, como o mês** (recomendação).
  - Hoje a pessoa da home é estado da `Home`, que desmonta ao navegar. Sem essa mudança, voltar da tela de Despesas da UserB cairia na própria home.
  - Recarregar a página continua voltando para a própria home, como já acontece hoje.
- **Barra superior**: "Luna · Despesas". À direita, os dois avatares pela Gestão (como na Gestão) ou o avatar da pessoa pela Home. Depois vem o seletor de mês.
- **O mês** é o compartilhado do app (recomendação): trocar o mês aqui troca na Home e na Gestão também.

### Filtros
São os chips dos Gráficos (`ChipFiltro`, `FolhaFiltro`, `FolhaPeriodo`), mais um chip novo, Tipo.
- **Tipo**: Tudo · Despesas · Saques.
- **Status**, com Tipo Tudo ou Despesas: Todos · Pendente · Separada · Paga.
  - Com **Tipo Tudo**, os saques entram assim: **Pendente** traz os saques a restituir, **Paga** traz os restituídos e os sem devolução, e **Separada** não traz nenhum saque.
- **Estado**, com Tipo Saques (o chip troca de nome, como nos Gráficos): Todos · Pendente · Restituído · Sem devolução.
  - **O estado de cada saque é um só** (recomendação): Pendente se falta algo; Restituído se não falta nada e não é sem devolução; Sem devolução se saiu das sobras.
  - Nos Gráficos, um saque restituído em parte conta nos dois estados, pela parte de cada um. Aqui a linha aparece inteira, num estado só.
  - Ao trocar de Tipo, o Status ou Estado que não existe no Tipo novo volta para Todos.
- **Pessoa**: Todos · UserA · UserB, **só pela Gestão**. Pela Home, a pessoa é a da home.
- **Categoria**: Todas · as categorias que aparecem no mês, como nos Gráficos.
- **Período**: os dias do mês, como na feature 19. Trocar de mês volta para "Mês inteiro", como nos Gráficos. Os outros filtros ficam.
- Os filtros começam limpos a cada vez que a tela abre (recomendação).

### Total e lista
- No topo: **"N lançamentos · R$ X"** ("1 lançamento" no singular), com os filtros aplicados.
  - A despesa conta pelo **valor efetivo** (`effective_amount`) e o saque pelo **valor do saque** (`amount`), como você respondeu.
  - Nos Gráficos, o Pendente soma só o que falta; aqui o saque conta inteiro.
- **Lista em ordem de data**, do dia 1 ao fim do mês (recomendação). As linhas são as que já existem:
  - **Despesa**: a `LinhaDespesa`, com o selo da pessoa efetiva e a pílula Separar ou Pagar (a paga não tem pílula).
  - **Saque**: a `LinhaSaque`. O pendente mostra a barra do devolvido, "FALTA R$ x" e Restituir; o restituído mostra "VALOR R$ y" e o check Restituído; o sem devolução, "VALOR" e o selo Sem devolução, como já é.
  - **O saque da outra pessoa é só leitura** (selo "Só leitura", sem Restituir), pela Gestão ou pela home da outra pessoa.
- **Tocar abre o lançamento** (recomendação, como nas features 18 e 21):
  - despesa: o Detalhe;
  - saque seu: o Editar saque;
  - saque da outra pessoa: o `SaqueSoLeitura`.
  
  As pílulas abrem Separar, Pagar e Restituir. Tudo usa as folhas da Home (`FolhaConta`). Depois de uma ação, a lista recarrega e a pílula do saldo relê.
- **Vazio**: sem filtros, "Nada lançado em {mês}.", texto que já existe nos Gráficos; com algum filtro, "Nada com esses filtros.".
- **Carregando**: os esqueletos de sempre.
- **Erro**: "Não deu para carregar as despesas." com "Tentar de novo". Uma recarga que falha mantém a última leitura boa, com o aviso, como nos Gráficos.
- **Offline**: a leitura vem do cache do `/api/month` (feature 16); as ações pedem conexão, como em toda parte.

### "VALOR" no saque restituído, em toda parte
- A `LinhaSaque` com `remaining = 0` e sem a marca sem devolução passa a mostrar **"Valor"** e o valor do saque, no lugar de "Falta R$ 0,00". O check "Restituído" continua.
  - O nome lido pelo leitor de tela passa a ser "{nome}: saque restituído, R$ y".
- Isso muda a lista "N restituídos este mês" da Gestão e os saques restituídos da folha da categoria dos Gráficos (feature 21). A Home não muda, porque só mostra saques com falta.

## Notas pelas regras (não viraram pergunta)
- **"Do usuário" é a pessoa efetiva**: quem separou, senão o responsável. Uma conta da UserB separada pela UserA aparece na tela da UserA. No seed é o Gás. É a mesma regra do "A pagar".
- **O mês de um lançamento é o mês da data dele.** Uma despesa atrasada de novembro aparece em novembro, não em dezembro, mesmo que continue em "Contas a pagar". O mesmo vale para um saque de novembro que ainda falta restituir.
- **Saque não tem pessoa efetiva**: ele é sempre do responsável. Assim é no filtro Pessoa e na home.
- **Separar uma conta da outra pessoa é permitido** (separar é o pagamento de fato). Por isso as despesas da outra pessoa têm pílula; só os saques dela são só leitura, e a API recusa.
- **A tela só filtra e soma** (ADR 0004). Estado, pessoa efetiva e valor efetivo vêm prontos do `/api/month`.

## Fora do escopo
- **Mais de um mês ou um período livre entre meses**: precisaria de uma rota nova no backend. Você escolheu o mês.
- **Selecionar e somar (feature 22) nesta tela**: a soma do que está filtrado já aparece no topo.
- **A linha "Receitas" da Gestão abrir alguma coisa**: não foi pedido; as receitas da pessoa já abrem pelo "A receber" da Home.
- **Busca por texto e outra ordem** (por valor ou por estado).
- **Mudar as listas "Despesas em aberto" e "Saques a restituir" da Gestão**: ficam como estão, salvo o "VALOR" acima.

## Referências
- Regras: `CLAUDE.md` (pessoa efetiva, valor efetivo, mês do lançamento, saque da outra pessoa só leitura, sem devolução) e `docs/produto/luna.md` (Despesas, Saques, Gestão).
- Telas que servem de base: Gestão (`telas/gestao/Gestao.tsx`, `TotaisMes.tsx`), Home (`telas/home/ResumoMes.tsx:105-120`), Histórico (`telas/historico/Historico.tsx:137`, o voltar), Gráficos (`telas/graficos/Graficos.tsx`, os chips), folha da categoria (`telas/graficos/FolhaCategoria.tsx`, o total).
- O handoff não tem esta tela: os textos novos estão abaixo, para aprovar.

## Textos novos da interface (para aprovar)
- Título: "Despesas" (na barra, "Luna · Despesas").
- Voltar: "Voltar para a Home" e "Voltar para a Gestão" (só no `aria-label`; o da Gestão já existe no Histórico).
- Chip "Tipo", com "Tudo", "Despesas" e "Saques".
- Vazio com filtro: "Nada com esses filtros.".
- Erro: "Não deu para carregar as despesas.".
- Saque restituído: "Valor" (o rótulo já existe no sem devolução) e o nome lido "{nome}: saque restituído, R$ y".
- Já existem e são reaproveitados: "N lançamentos · R$ X", "Nada lançado em {mês}.", Status, Estado, Pessoa, Categoria, Período e os estados.

## Contrato da API
Nenhuma rota nova. A tela lê `GET /api/month?month=AAAA-MM` (despesas dos dois, saques com data no mês) e `GET /api/categories`. As ações usam as rotas que já existem (separar, pagar, restituir e editar). Toda rota segue exigindo sessão: `401` sem cookie.

## Dados
Nenhuma mudança.

## Critérios de aceite
Dezembro do seed, hoje 16/12/2026, com a UserA logada.

**Pela Gestão**
- [ ] Abrir pela linha "Despesas", com Tipo Tudo e sem filtros: "12 lançamentos · R$ 5.629,90". São as 10 despesas (R$ 5.129,90) e os 2 saques (R$ 500,00).
- [ ] Ordem: Farmácia (02), Aluguel (05), Presente da mãe (06), Condomínio (08), Luz (10), Gás (14), Sofá (15), Streaming (18), Internet (20), Água (22), Plano pet (25), Mercado (28).
- [ ] Abrir pela linha "Saques" abre com o chip Tipo em "Saques" e o chip Estado no lugar do Status: "2 lançamentos · R$ 500,00".
- [ ] Status com Tipo Tudo:
  - [ ] Pendente: "7 lançamentos · R$ 1.399,90". São Luz, Sofá, Streaming, Água e Plano pet (R$ 899,90), mais Farmácia e Presente da mãe (R$ 500,00).
  - [ ] Separada: "3 lançamentos · R$ 1.150,00" (Gás, Internet e Mercado).
  - [ ] Paga: "2 lançamentos · R$ 3.080,00" (Condomínio e Aluguel). Com um saque restituído por inteiro no mês (Cinema, R$ 40,00 de R$ 40,00), ele entra aqui também.
- [ ] Estado com Tipo Saques:
  - [ ] Pendente: Farmácia e Presente da mãe.
  - [ ] Restituído: vazio, com "Nada com esses filtros.".
  - [ ] Sem devolução: só os da marca `from_leftovers`.
- [ ] Pessoa UserB: "5 lançamentos · R$ 2.064,00" (Água, Plano pet, Mercado, Condomínio e Presente da mãe).
- [ ] Categoria Contas: "4 lançamentos · R$ 555,00" (Luz, Gás, Internet e Água).
- [ ] Período de 1 a 15: "7 lançamentos · R$ 4.370,00". Trocar de mês volta para "Mês inteiro".
- [ ] O saque Presente da mãe (da UserB) aparece só leitura: tem o selo, não tem Restituir e abre o `SaqueSoLeitura`. A Farmácia (da UserA) tem Restituir e abre o Editar saque.
- [ ] Tocar no Luz abre o Detalhe. Pagar o Gás pela pílula recarrega a lista e a pílula do saldo.

**Pela Home**
- [ ] O "A pagar" da UserA (R$ 3.365,90) é tocável e abre "7 lançamentos · R$ 3.565,90". São as 6 despesas da pessoa efetiva UserA, com o Gás (separado por ela) e sem a Água, mais a Farmácia.
  - [ ] Não há chip Pessoa.
  - [ ] Com Tipo Despesas: "6 lançamentos · R$ 3.365,90", igual ao "A pagar".
- [ ] Na home da UserB, "A pagar" abre "5 lançamentos · R$ 2.064,00", com o Presente da mãe só leitura. Voltar cai na home da UserB, não na própria.

**Em toda parte**
- [ ] Na Gestão, em "N restituídos este mês", o Cinema mostra "Valor R$ 40,00" e "Restituído", não mais "Falta R$ 0,00". O nome lido é "Cinema: saque restituído, R$ 40,00".
- [ ] Vazio sem filtros num mês sem nada: "Nada lançado em {mês}.". Erro de carga: "Não deu para carregar as despesas." e "Tentar de novo"; numa recarga que falha, a lista continua lá, com o aviso.
- [ ] O voltar da barra e o do Android voltam para a tela de antes.
- [ ] Toques ≥ 44 px, os chips com nome acessível e o total num `<output>` que anuncia a mudança dos filtros.

## Plano de testes (TDD)
Front, `TZ=America/Sao_Paulo`, base `telas/gestao/fixtures-teste.ts` (o dezembro do seed). O backend não muda.
1. `src/telas/despesas/filtro.test.ts`, funções puras:
   - `estadoSaque` (Pendente, Restituído, Sem devolução);
   - `lancamentosDoMes(dados, recorte)`: Tipo, Status com o mapeamento do saque, Estado, Pessoa (efetiva na despesa, responsável no saque), Categoria e Período, em ordem de data;
   - `totalLancamentos`: os números acima.
2. `componentes/LinhaSaque.test.tsx`: o restituído com "Valor" e o nome lido novo; os outros casos continuam verdes. Atualizar `Gestao.test.tsx` e `FolhaCategoria.test.tsx` onde esperavam "Falta R$ 0,00".
3. `telas/home/ResumoMes.test.tsx` ou `Home.test.tsx`: "A pagar" é link para `/despesas`. `TotaisMes`: "Despesas" e "Saques" são links (`?tipo=saques`); "Receitas" não é.
4. `componentes/Casca` / `App.test.tsx`:
   - as rotas `/despesas` e `/gestao/despesas`, com a aba acesa certa;
   - a home escolhida mora na Casca: da home da UserB, abrir Despesas e voltar continua na UserB.
   
   Um teste com `BrowserRouter` e o `history.go` real, como `src/navegacao-selecao.test.tsx`, para o voltar.
5. `src/telas/despesas/Despesas.test.tsx`: os critérios pela Gestão e pela Home (chips, totais, ordem, só leitura, abrir as folhas, pagar e recarregar, vazio, erro com a última leitura boa, trocar de mês).

## Verificação em dev
- O bundle de dev tem "Nada com esses filtros." e "Voltar para a Home".
- `/api/month` sem cookie responde 401.
- No celular:
  - pela Gestão, tocar "Despesas", filtrar Pendente e conferir o total;
  - tocar "Saques" e ver o Estado;
  - pela Home, tocar "A pagar", conferir que Tipo Despesas dá o mesmo valor do card, e voltar;
  - na home da outra pessoa, ver o saque dela só leitura e voltar para a home dela.

## Perguntas em aberto
Nenhuma. As recomendações marcadas acima entram como estão, salvo se você pedir outra coisa ao aprovar.

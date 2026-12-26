# 23 · Tela de Despesas

> Status: feita · Roteiro: [`docs/roadmap.md`](../roadmap.md) (rodada 4, respostas de 2026-12-22)

## Objetivo
Uma tela para ver as despesas do mês em qualquer estado (pendente, separada ou paga) e os saques que vão ou foram restituídos (a restituir ou restituído). Ela tem filtros, um total e o selecionar e somar da Home (feature 22). Pela Gestão mostra os dois; pela Home, a pessoa da home que está aberta.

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
- **O saque sem devolução não entra nesta tela** (decisão do dono: "na prática ele é uma receita"). Ele continua na Gestão, nos Gráficos e no Histórico.

### Filtros
São os chips dos Gráficos (`ChipFiltro`, `FolhaFiltro`, `FolhaPeriodo`), mais um chip novo, Tipo.
- **Tipo**: Tudo · Despesas · Saques.
- **Status**, com Tipo Tudo ou Despesas: Todos · Pendente · Separada · Paga.
  - Com **Tipo Tudo**, os saques entram assim: **Pendente** traz os saques a restituir, **Paga** traz os restituídos e **Separada** não traz nenhum saque.
- **Estado**, com Tipo Saques (o chip troca de nome, como nos Gráficos): Todos · Pendente · Restituído.
  - **O estado de cada saque é um só** (recomendação): Pendente se falta algo, Restituído se não falta nada.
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
  - **Saque**: a `LinhaSaque`. O pendente mostra a barra do devolvido, "FALTA R$ x" e Restituir; o restituído mostra "VALOR R$ y" e o check Restituído.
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

### Selecionar e somar (o mesmo da Home, feature 22)
- **O gesto e a barra são os da Home**:
  - segurar uma linha (ou a tecla de menu, Shift+F10 ou o botão direito) entra no modo com ela marcada;
  - no modo, tocar marca ou desmarca, e o marcador redondo toma o lugar da pílula e do selo;
  - a barra fixa acima das abas mostra "1 selecionada" ou "N selecionadas" e a soma, com o x;
  - o "+" some enquanto o modo está aberto;
  - o x, o Esc, o voltar do Android e desmarcar a última saem do modo.
- **O que pode ser marcado e quanto soma** (respostas do dono):
  - **Despesa, em qualquer estado**: pendente, separada ou **paga**. Soma o valor efetivo, que é o valor da linha.
  - **Saque pendente**: soma **o que falta restituir**, como na Home. Um saque restituído em parte soma o que ainda falta; a Farmácia soma R$ 50,00. Isso vale também para o saque só leitura da outra pessoa, como na Home, porque somar não muda nada.
  - **O saque restituído não pode ser marcado.** Segurar nele não entra no modo. No modo, ele fica sem marcador e tocar nele não faz nada (recomendação: não abre a folha, para não sair do modo sem querer).
  - Por isso, com um saque restituído em parte na lista, marcar tudo dá menos que o total do topo, que conta o saque inteiro.
- **Quando a seleção zera** (recomendação, a mesma ideia da Home: a lista mudou):
  - trocar de mês, mudar qualquer filtro ou sair da tela;
  - uma recarga tira da seleção o que saiu da lista; uma recarga que falha zera tudo.
- **Navegar com o modo aberto** (o voltar da barra, outra aba) sai do modo e fica na tela nova, como o conserto da feature 22.
- **A mesma peça nas duas telas** (recomendação):
  - a lógica de seleção sai de `ContasAPagar` para um hook compartilhado (`useSelecao`), com o foco pelo teclado, o `useVoltar` e o aviso à `Casca`;
  - o `somaSelecao` passa a dizer o que pode ser marcado e quanto soma.
  
  Na Home nada muda, porque lá só aparecem saques com falta.

### "VALOR" no saque restituído, em toda parte
- A `LinhaSaque` com `remaining = 0` e sem a marca sem devolução passa a mostrar **"Valor"** e o valor do saque, no lugar de "Falta R$ 0,00". O check "Restituído" continua.
  - O nome lido pelo leitor de tela passa a ser "{nome}: saque restituído, R$ y".
- Isso muda a lista "N restituídos este mês" da Gestão e os saques restituídos da folha da categoria dos Gráficos (feature 21). A Home não muda, porque só mostra saques com falta.

## Notas pelas regras e pelas respostas (não viraram pergunta)
- **"Do usuário" é a pessoa efetiva**: quem separou, senão o responsável. Uma conta da UserB separada pela UserA aparece na tela da UserA. No seed é o Gás. É a mesma regra do "A pagar".
- **O mês de um lançamento é o mês da data dele.** Uma despesa atrasada de novembro aparece em novembro, não em dezembro, mesmo que continue em "Contas a pagar". O mesmo vale para um saque de novembro que ainda falta restituir.
- **Saque não tem pessoa efetiva**: ele é sempre do responsável. Assim é no filtro Pessoa e na home.
- **Separar uma conta da outra pessoa é permitido** (separar é o pagamento de fato). Por isso as despesas da outra pessoa têm pílula; só os saques dela são só leitura, e a API recusa.
- **O sem devolução fica fora, mas entra na linha "Saques" da Gestão.** O total dessa linha soma o sem devolução. Num mês que tenha algum, o total da tela fica menor que a linha. O detalhe da linha já mostra "sem devolução R$ y" à parte. O seed de dezembro não tem nenhum.
- **A tela só filtra e soma** (ADR 0004). Estado, pessoa efetiva, valor efetivo e o que falta vêm prontos do `/api/month`.

## Fora do escopo
- **Mais de um mês ou um período livre entre meses**: precisaria de uma rota nova no backend. Você escolheu o mês.
- **O saque sem devolução nesta tela** (decisão do dono).
- **Ações em lote com a seleção** (separar ou pagar várias de uma vez) e **"selecionar tudo"**: como na 22, a seleção só soma (as ações vieram na [25](25-acoes-em-lote.md)).
- **A linha "Receitas" da Gestão abrir alguma coisa**: não foi pedido; as receitas da pessoa já abrem pelo "A receber" da Home.
- **Busca por texto e outra ordem** (por valor ou por estado).
- **Mudar as listas "Despesas em aberto" e "Saques a restituir" da Gestão**: ficam como estão, salvo o "VALOR" acima.

## Referências
- Regras: `CLAUDE.md` (pessoa efetiva, valor efetivo, mês do lançamento, saque da outra pessoa só leitura, sem devolução) e `docs/produto/luna.md` (Despesas, Saques, Gestão).
- Telas que servem de base:
  - Gestão (`telas/gestao/Gestao.tsx`, `TotaisMes.tsx`);
  - Home (`telas/home/ResumoMes.tsx:105-120`);
  - Contas a pagar com a seleção (`telas/home/ContasAPagar.tsx`, `src/segurar.ts`, `telas/home/selecao.ts`, `componentes/BarraSelecao.tsx`);
  - Histórico (`telas/historico/Historico.tsx:137`, o voltar);
  - Gráficos (`telas/graficos/Graficos.tsx`, os chips);
  - folha da categoria (`telas/graficos/FolhaCategoria.tsx`, o total).
- Specs: [21](21-lancamentos-da-categoria.md) e [22](22-selecionar-e-somar.md).
- O handoff não tem esta tela: os textos novos estão abaixo, para aprovar.

## Textos novos da interface (para aprovar)
- Título: "Despesas" (na barra, "Luna · Despesas").
- Voltar: "Voltar para a Home" e "Voltar para a Gestão" (só no `aria-label`; o da Gestão já existe no Histórico).
- Chip "Tipo", com "Tudo", "Despesas" e "Saques".
- Vazio com filtro: "Nada com esses filtros.".
- Erro: "Não deu para carregar as despesas.".
- Saque restituído: "Valor" (o rótulo já existe no sem devolução) e o nome lido "{nome}: saque restituído, R$ y".
- Já existem e são reaproveitados:
  - "N lançamentos · R$ X" e "Nada lançado em {mês}.";
  - os chips Status, Estado, Pessoa, Categoria e Período, com os estados;
  - "N selecionadas" e "Sair da seleção".

## Contrato da API
Nenhuma rota nova. A tela lê `GET /api/month?month=AAAA-MM` (despesas dos dois, saques com data no mês) e `GET /api/categories`. As ações usam as rotas que já existem (separar, pagar, restituir e editar). Toda rota segue exigindo sessão: `401` sem cookie.

## Dados
Nenhuma mudança.

## Critérios de aceite
Dezembro do seed, hoje 16/12/2026, com a UserA logada. "Cinema" é um saque da UserB restituído por inteiro (R$ 40,00 de R$ 40,00), e "Pizza" um sem devolução, acrescentados ao mês nos testes que precisam deles.

**Pela Gestão**
- [x] Abrir pela linha "Despesas", com Tipo Tudo e sem filtros: "12 lançamentos · R$ 5.629,90". São as 10 despesas (R$ 5.129,90) e os 2 saques (R$ 500,00).
- [x] Ordem: Farmácia (02), Aluguel (05), Presente da mãe (06), Condomínio (08), Luz (10), Gás (14), Sofá (15), Streaming (18), Internet (20), Água (22), Plano pet (25), Mercado (28).
- [x] Abrir pela linha "Saques" abre com o chip Tipo em "Saques" e o chip Estado no lugar do Status: "2 lançamentos · R$ 500,00".
- [x] Status com Tipo Tudo:
  - [x] Pendente: "7 lançamentos · R$ 1.399,90". São Luz, Sofá, Streaming, Água e Plano pet (R$ 899,90), mais Farmácia e Presente da mãe (R$ 500,00).
  - [x] Separada: "3 lançamentos · R$ 1.150,00" (Gás, Internet e Mercado).
  - [x] Paga: "2 lançamentos · R$ 3.080,00" (Condomínio e Aluguel). Com o Cinema no mês, ele entra aqui também.
- [x] Estado com Tipo Saques: Pendente traz Farmácia e Presente da mãe. Restituído fica vazio, com "Nada com esses filtros." (com o Cinema no mês, traz só ele). Não há opção Sem devolução.
- [x] Com a Pizza no mês, ela não aparece em nenhum filtro e não entra no total.
- [x] Pessoa UserB: "5 lançamentos · R$ 2.064,00" (Água, Plano pet, Mercado, Condomínio e Presente da mãe).
- [x] Categoria Contas: "4 lançamentos · R$ 555,00" (Luz, Gás, Internet e Água).
- [x] Período de 1 a 15: "7 lançamentos · R$ 4.370,00". Trocar de mês volta para "Mês inteiro".
- [x] O saque Presente da mãe (da UserB) aparece só leitura: tem o selo, não tem Restituir e abre o `SaqueSoLeitura`. A Farmácia (da UserA) tem Restituir e abre o Editar saque.
- [x] Tocar no Luz abre o Detalhe. Pagar o Gás pela pílula recarrega a lista e a pílula do saldo.

**Selecionar e somar**
- [x] Pela Gestão, com Tipo Tudo:
  - [x] Segurar o Aluguel (pago) dá "1 selecionada R$ 2.400,00".
  - [x] Tocar na Farmácia dá "2 selecionadas R$ 2.450,00": ela soma o que falta, R$ 50,00.
  - [x] Tocar no Presente da mãe (só leitura, da UserB) dá "3 selecionadas R$ 2.750,00".
  - [x] O "+" fica escondido.
- [x] Com o Cinema no mês: segurar nele não entra no modo. No modo, ele não tem marcador e tocar nele não muda a soma nem abre a folha.
- [x] O x, o Esc, o voltar do Android e desmarcar a última saem do modo. Mudar um filtro ou trocar de mês também sai. Ir para outra aba com o modo aberto fica na aba nova.
- [x] Pela Home da UserA, segurar o Luz e tocar na Farmácia dá "2 selecionadas R$ 260,00".
- [x] A seleção da Home (feature 22) continua igual: os testes do `ContasAPagar` ficam verdes.

**Pela Home**
- [x] O "A pagar" da UserA (R$ 3.365,90) é tocável e abre "7 lançamentos · R$ 3.565,90". São as 6 despesas da pessoa efetiva UserA, com o Gás (separado por ela) e sem a Água, mais a Farmácia.
  - [x] Não há chip Pessoa.
  - [x] Com Tipo Despesas: "6 lançamentos · R$ 3.365,90", igual ao "A pagar".
- [x] Na home da UserB, "A pagar" abre "5 lançamentos · R$ 2.064,00", com o Presente da mãe só leitura. Voltar cai na home da UserB, não na própria.

**Em toda parte**
- [x] Na Gestão, em "N restituídos este mês", o Cinema mostra "Valor R$ 40,00" e "Restituído", não mais "Falta R$ 0,00". O nome lido é "Cinema: saque restituído, R$ 40,00".
- [x] Vazio sem filtros num mês sem nada: "Nada lançado em {mês}.". Erro de carga: "Não deu para carregar as despesas." e "Tentar de novo"; numa recarga que falha, a lista continua lá, com o aviso.
- [x] O voltar da barra e o do Android voltam para a tela de antes.
- [x] Toques ≥ 44 px, os chips com nome acessível e o total num `<output>` que anuncia a mudança dos filtros.

## Plano de testes (TDD)
Front, `TZ=America/Sao_Paulo`, base `telas/gestao/fixtures-teste.ts` (o dezembro do seed). O backend não muda.
1. `src/telas/despesas/filtro.test.ts`, funções puras:
   - `estadoSaque` (Pendente ou Restituído);
   - `lancamentosDoMes(dados, recorte)`: o sem devolução fica fora; Tipo, Status com o mapeamento do saque, Estado, Pessoa (efetiva na despesa, responsável no saque), Categoria e Período, em ordem de data;
   - `totalLancamentos`: os números acima.
2. `telas/home/selecao.test.ts`: o que pode ser marcado (a despesa paga sim, o saque restituído não) e quanto soma (a despesa pelo valor efetivo, o saque pelo que falta).
3. O hook `useSelecao`, extraído de `ContasAPagar`: os testes da seleção da Home continuam verdes. Mais um teste para a linha que não pode ser marcada: segurar não entra no modo e, no modo, tocar não faz nada.
4. `componentes/LinhaSaque.test.tsx`: o restituído com "Valor" e o nome lido novo; os outros casos continuam verdes. Atualizar `Gestao.test.tsx` e `FolhaCategoria.test.tsx` onde esperavam "Falta R$ 0,00".
5. `telas/home/ResumoMes.test.tsx` ou `Home.test.tsx`: "A pagar" é link para `/despesas`. `TotaisMes`: "Despesas" e "Saques" são links (`?tipo=saques`); "Receitas" não é.
6. `componentes/Casca` / `App.test.tsx`:
   - as rotas `/despesas` e `/gestao/despesas`, com a aba acesa certa e o "+" escondido no modo seleção;
   - a home escolhida mora na Casca: da home da UserB, abrir Despesas e voltar continua na UserB.
   
   Um teste com `BrowserRouter` e o `history.go` real, como `src/navegacao-selecao.test.tsx`, para o voltar e para navegar com o modo aberto.
7. `src/telas/despesas/Despesas.test.tsx`: os critérios pela Gestão, pela Home e da seleção (chips, totais, ordem, só leitura, abrir as folhas, pagar e recarregar, vazio, erro com a última leitura boa, trocar de mês, a seleção zerando ao mudar um filtro).

## Verificação em dev
- O bundle de dev tem "Nada com esses filtros." e "Voltar para a Home".
- `/api/month` sem cookie responde 401.
- No celular:
  - pela Gestão, tocar "Despesas", filtrar Pendente e conferir o total;
  - segurar uma despesa paga e um saque, e conferir a soma na barra;
  - tocar "Saques" e ver o Estado;
  - pela Home, tocar "A pagar", conferir que Tipo Despesas dá o mesmo valor do card, e voltar;
  - na home da outra pessoa, ver o saque dela só leitura e voltar para a home dela.

## Decisões na implementação (para o dono conferir no fechamento)
- **A home escolhida mora na `Casca`, só enquanto a rota é `/` ou `/despesas`.** A spec 12 manda trocar de aba e voltar abrir a minha home, e esta spec manda voltar da tela de Despesas para a home da UserB. As duas valem: em qualquer outra rota a home escolhida volta a ser a de quem está logado.
- **A aba Home fica acesa na tela de Despesas aberta por ela**, e a Gestão fica acesa em `/gestao/despesas`.
- **O voltar da barra é um link para a tela de origem**, como no Histórico. O histórico do navegador ganha uma entrada: na Home, um voltar do Android depois disso reabre a tela de Despesas. O voltar do Android dentro da tela volta para a tela de antes.
- **A tecla de menu (Shift+F10) entra no modo toda vez** (achado no teste da tela, bug latente da 22): a trava contra o disparo duplo do toque longo no Android só vale com o dedo apertado.
- **Recarga que falha** (achado da revisão): a lista continua na tela com o aviso, e segurar uma linha volta a entrar no modo. A falha que chega com o modo aberto o fecha.
- **O total é sempre a mesma região viva**: o vazio ("Nada com esses filtros.") é escrito no lugar do total, para o leitor de tela anunciar o vazio e a volta da lista.
- **A seta das linhas Despesas e Saques da Gestão fica ao lado do título**: no fim da linha, ela quebrava o detalhe de Despesas em mais uma linha em 390 px.
- **A Categoria escolhida fica guardada ao trocar de Tipo**, como nos Gráficos ao trocar de mês. Se o Tipo novo não tem nada dessa categoria, o chip mostra "Todas"; ao voltar, o filtro volta.

## Perguntas em aberto
Nenhuma. As recomendações marcadas acima entram como estão, salvo se você pedir outra coisa ao aprovar.

# Roteiro de features

Uma feature por vez, na ordem abaixo, salvo pedido do dono. Cada linha vira uma spec em `docs/features/NN-nome.md` (modelo em [`features/_template.md`](features/_template.md)) **aprovada antes de qualquer código**. O rito está na skill `feature`.

Status: `—` não começada · `spec` spec em revisão · `aprovada` · `em andamento` · `feita` (testes verdes, deploy dev verificado, docs atualizados).

| # | Feature | Entrega | Referências do handoff | Status |
|---|---|---|---|---|
| 00 | Fundação | Branch `development`; esqueleto do `backend/` (Go, Gin, adaptador Lambda, `GET /api/health`, Makefile, golangci-lint) e do `frontend/` (Vite + React + TS + PWA, tokens, fontes locais, vitest); `serverless.yml` com Lambda + S3 + CloudFront servindo o site e `/api/*`; CI no GitHub Actions; primeiro deploy dev | `03-design-system.md`, `tokens/` | feita |
| 01 | Domínio em Go | `internal/domain` puro: porta do `dominio.mjs` com os 11 testes passando com os mesmos números (estado, atrasada, pessoa efetiva, valor efetivo, saldo, parcelas, alcance, lista limpa) | `reference/logica/`, `02-dados.md`, `07-aceite.md` (Regras) | feita |
| 02 | Persistência | Desenho das tabelas (ADR), transações imutáveis + estorno, saldo materializado via `TransactWriteItems`, leitura de mês com ocorrências fantasma; testes com mock do cliente DynamoDB; carga do `seed.json` em dev | `docs/produto/luna.md` (Modelo técnico) | feita |
| 03 | Login e sessão | Dois usuários fixos, senha no SSM (ADR 0006), cookie httpOnly, logout; tela de Login | `04-telas.md` (Login), D6 | feita |
| 04 | Casca do app | Abas (Home, Gestão, Gráficos, Ajustes), botão "+" global, seletor de mês, fundo de estrelas, componente de avatar, marcadores de estado, estados vazio e carregando | `03-design-system.md`, `04-telas.md` | feita |
| 05 | Categorias | CRUD em Ajustes (nome, cor, ícone Lucide), mover lançamentos, exclusão bloqueada com o caminho guiado | Ajustes, ExcluirCategoria, `05-fluxos.md` | feita |
| 06 | Perfil | Nome e cor do usuário em Ajustes (muda o avatar) | Ajustes | feita |
| 07 | Despesa: lançar e listar | Formulário (única, fixa, parcelada) com a calculadora e lista "Contas a pagar" da Home | FormDespesa, NovoLancamento, Main, Calculadora | feita |
| 08 | Separar, pagar e desfazer | Folhas de separar e pagar com valor sugerido; desfazer um passo por vez | Separar, Detalhe, `05-fluxos.md` | feita |
| 09 | Editar e excluir com alcance | Diálogos "só esta" / "esta e as próximas" / "não finalizadas" | Alcance | feita |
| 10 | Receita | Formulário e folha de Receitas aberta por "A receber"; card do topo da Home (A pagar · A receber · Sobra); editar e excluir receita | Receitas, Main | feita |
| 11 | Saque e restituição | Formulário, linha na Home, restituição parcial, desfazer a última, editar e excluir; a API recusa a outra pessoa (a vista só leitura vem na 12) | Restituir, Main | feita |
| 12 | Home completa | % da renda, rodapé, pílula de saldo, home da outra pessoa com os saques só leitura (o card com A pagar / A receber / Sobra veio na 10); antes, o Nome obrigatório no saque (ajuste da 11) | Main, HomeOutro, `07-aceite.md` (Homes) | feita |
| 13 | Gestão | Saldo em destaque e composição, totais do mês, separado por pessoa, despesas dos dois | Gestao, `07-aceite.md` (Gestão) | feita |
| 14 | Gráficos | Despesas, saques e receitas por categoria com filtros; % da renda | Graficos, GraficosSaques | feita |
| 15 | Calculadora do valor | Calculadora no campo de valor | Calculadora, `calculadora.mjs` | feita na 07 (decisão do dono, 2026-12-17) |
| 16 | PWA e aceite final | Manifest, ícone da lua, cache de leitura offline, checklist completo de `07-aceite.md` | `07-aceite.md` (Interface) | feita |

## Rodada 2 (pós-MVP, pedida em 2026-12-18)

Ordem por complexidade, da mais simples para a mais complexa. Cada uma segue o mesmo rito (spec aprovada antes do código). As perguntas abaixo fecham o escopo antes das specs; a resposta do dono fica registrada em cada uma.

| # | Feature | Entrega | Por que nessa posição | Status |
|---|---|---|---|---|
| 17 | Rodapé de totais na Gestão | O mesmo rodapé da Home (Separado · Esperando separação · Pago até agora) no fim da seção Despesas da Gestão, somando os dois | Só front: os números já vêm no `/api/month` | feita |
| 18 | Histórico de transações | Botão "Histórico" na Gestão → tela própria com todas as transações, lista corrida agrupada por mês e dia, chips de Tipo e Pessoa; tocar abre o lançamento para editar | Rota nova de leitura paginada + tela nova; as transações já existem na partição `TX` | feita |
| 19 | Período nos Gráficos | Chip "Período" (De/Até, dentro do mês do seletor) em todos os gráficos | Recorte por dia sobre o `/api/month` + folha de datas + todos os cartões dos Gráficos | feita |
| 20 | Saque sem devolução | Opção no formulário de saque para sacar das "Sobras de contas pagas", limitado a elas, sem restituição | Mexe no modelo do saque, na composição do saldo, no limite (com corrida entre os dois), em Gestão, Gráficos, Histórico e formulário; **muda regras** do saque (CLAUDE.md) | feita |

Ajuste feito antes da rodada: a folha "Escolher categoria" cortava a lista e o dedo rolava o fundo (`583966a`).

Descartada pelo dono (2026-12-20): **Pagar direto** (pagar sem passar por "Separar"). A regra "pagar só a partir de separada" continua.

### Respostas da rodada 1 (2026-12-20)

As perguntas mantêm a numeração original (2 a 5 eram do Pagar direto, descartado).

**17 · Rodapé na Gestão**
1. **(a)** Um rodapé no fim da seção Despesas, somando os dois.

**18 · Histórico**

6. **(a)** Botão "Histórico" na Gestão, abaixo do card do saldo, abrindo uma tela própria com voltar.
7. **(b) + agrupado** Lista corrida de todas as transações, mais recente primeiro, carregando mais ao rolar, **agrupada por mês e por dia** (pela data da transação: o dia em que separou, pagou ou restituiu; no saque, a data do saque). Não depende do seletor de mês.
8. **(a)** Estorno em linha própria ("Estorno · Pagamento de Aluguel"); a original fica marcada "estornada".
9. **(a)** Chips de Tipo e Pessoa, como nos Gráficos.
10. **(b) com editar** Tocar numa linha abre o lançamento: o Detalhe da despesa (com editar) ou o Editar saque.

**19 · Período nos Gráficos**

11. **(b)** Só dentro do mês do seletor.
12. **(a)** Padrão é o mês inteiro; chip "Período" abre uma folha com De e Até; trocar o mês volta ao mês inteiro.
13. **(a)** "% da renda" com as despesas e receitas com data no período.
14. **(a)** Entram os saques com data no período; "falta restituir" é o que falta hoje.

**20 · Saque sem devolução**

15. **(a)** Limite = "Sobras de contas pagas" acumuladas de sempre, dos dois juntos, no momento do saque.
16. **(a)** (respondida na rodada 2) A linha "Sobras de contas pagas" mostra as sobras já descontados os saques sem devolução: o número é o limite do próximo.
17. **(a) + Histórico** Fora de "Contas a pagar" da Home; na lista de saques da Gestão com o selo "Sem devolução"; e no Histórico.
18. **(a)** Opção "Sem devolução" no filtro Estado de Gráficos › Saques; entra no total sem filtro, fora de Pendente e de Restituído.
19. **(a)** Como o saque normal (só o responsável); excluir lança estorno e devolve às sobras; editar o valor respeita o limite; a opção não muda depois de lançado.
20. **(a)** "Sacar das sobras · não precisa devolver", ajuda "Até R$ X, o que sobrou das contas pagas."; sem sobras, opção desligada e "Não há sobras para sacar."

### Respostas da rodada 2 (2026-12-20)

16. **(a)** "Sobras de contas pagas" mostra as sobras menos os saques sem devolução; é exatamente o limite do próximo. A composição continua com três linhas somando o saldo.
21. **(a)** Histórico: transação de lançamento excluído não abre nada (linha sem toque).
22. **(b)** Histórico: transação de saque da outra pessoa abre o saque **só leitura** (sem editar, restituir nem excluir; a API já recusa). Essa vista só leitura é nova e entra na spec da 18.

Escopo da rodada 2 fechado. Detalhes de tela e de texto que o handoff não cobre ficam na spec de cada feature, com recomendação, para o dono aprovar.

## Rodada 3 (pedida em 2026-12-22)

As duas são só front: os dados já vêm prontos do `/api/month` e do `/api/bills` ([ADR 0004](decisions/0004-regra-derivada-no-backend.md)). As specs foram aprovadas juntas; a implementação vai uma por vez.

| # | Feature | Entrega | Por que nessa posição | Status |
|---|---|---|---|---|
| 21 | Lançamentos da categoria nos Gráficos | Tocar numa categoria da legenda abre uma folha com os lançamentos que formam o valor, com os filtros aplicados; tocar num item abre o lançamento | Filtro que já existe + folha nova, reaproveitando as linhas e as folhas da Home e do Histórico | feita |
| 22 | Selecionar e somar contas a pagar | Segurar uma conta de "Contas a pagar" na Home entra no modo de seleção; tocar marca e desmarca; uma barra embaixo mostra quantas e a soma | Gesto novo (segurar), modo de seleção na lista e o voltar do Android ligado à pilha da `Folha` | feita |

### Respostas da rodada 3 (2026-12-22)

- **21 · toque no item**: abre o lançamento, como no Histórico (Detalhe da despesa, Editar receita, Editar saque; o saque da outra pessoa abre só leitura). Ao salvar, o gráfico recarrega.
- **22 · saques**: entram na seleção e somam o que falta restituir.
- **22 · soma**: numa barra fixa embaixo, acima das abas, com um x para sair; o voltar do Android também sai.

## Rodada 4 (pedida em 2026-12-22)

Levantada com a skill `nova-feature`. É só front: o `/api/month` já traz as despesas e os saques do mês com estado, pessoa e valor efetivos ([ADR 0004](decisions/0004-regra-derivada-no-backend.md)).

| # | Feature | Entrega | Por que nessa posição | Status |
|---|---|---|---|---|
| 23 | Tela de Despesas | Uma tela com as despesas (pagas, separadas e pendentes) e os saques a restituir ou restituídos do mês, com filtros, um total e o selecionar e somar da Home. Pela Gestão mostra os dois; pela Home, a pessoa da home aberta | Junta as linhas, as folhas, os chips e a seleção que já existem; a peça nova é a tela e o filtro de Tipo e Status | feita |

### Respostas da rodada 4 (2026-12-22)

- **Pedido**: "Nova tela para ver as despesas, tanto pagas, quanto pendente separação, pendente pagamento com filtros". Pela Gestão, "todas as despesas de ambos os usuários (pagas e pendentes) e saques"; pela Home, as despesas e os saques "do usuário". O saque pendente usa o card da Gestão (barra e "FALTA"); o restituído mostra o valor do saque com "VALOR" e o check de Restituído; o saque da outra pessoa é só leitura.
- **Por onde, na Home**: tocar em "A pagar", no card do topo, como o "A receber" faz.
- **De quem, na Home**: da home aberta. Na home da outra pessoa, a tela mostra a outra pessoa.
- **Período**: o mês, com o seletor de mês na própria tela.
- **Filtros**: os dos Gráficos (Status, Categoria, Período, e Pessoa só pela Gestão) mais um Tipo (Tudo, Despesas ou Saques).
- **Por onde, na Gestão**: as linhas "Despesas" e "Saques" do card Totais do mês. "Saques" abre a tela já filtrada em Saques.
- **"VALOR" no restituído**: em toda parte. A lista "N restituídos este mês" da Gestão também muda.
- **Status com Tipo Tudo**: valem os estados da despesa. Pendente traz as despesas pendentes e os saques a restituir; Paga traz as pagas e os saques restituídos ou sem devolução; Separada só traz despesas.
- **Total**: um só, "N lançamentos · R$ X", com os filtros aplicados.
- **Selecionar e somar** (pedido depois da spec): a tela tem o mesmo comportamento da Home (feature 22).
- **Quanto soma o saque marcado**: "Igual à Home: o pendente soma o que falta (Farmácia R$ 50); o restituído não é selecionável e o sem devolução não aparece aqui (na prática ele é uma receita). Com um saque restituído só em parte, marcar retorna para a soma o valor pendente de restituição".
- **Despesa paga na seleção**: pode ser marcada e soma o valor pago.

## Rodada 5 (pedida em 2026-12-25)

Levantada com a skill `nova-feature`. É só front: o `POST /api/categories` já existe e devolve a categoria criada.

| # | Feature | Entrega | Por que nessa posição | Status |
|---|---|---|---|---|
| 24 | Nova categoria no lançamento | Na folha "Escolher categoria", um botão cria a categoria e já a escolhe, sem perder o formulário | Junta duas folhas que já existem (05 e 07) | feita |

### Respostas da rodada 5 (2026-12-25)

- **Pedido**: "Fluxo para cadastrar uma categoria dentro do modal de escolher categoria aberto ao cadastrar uma nova receita ou despesa."
- **Onde**: em todos os formulários que usam a folha: despesa, receita e saque, ao lançar e ao editar.
- **Ao salvar**: já escolhe a categoria nova e volta para o formulário.
- **Posição**: botão no fim da lista.

## Rodada 6 (pedida em 2026-12-26)

Levantada com a skill `nova-feature`. Precisa de backend: três rotas de lote, cada uma num `Commit` só ([ADR 0008](decisions/0008-lote-num-commit-so.md)). Nenhuma regra de separar, pagar ou restituir muda.

| # | Feature | Entrega | Por que nessa posição | Status |
|---|---|---|---|---|
| 25 | Separar, pagar e restituir em lote | No modo seleção, tocar na barra da soma mostra as ações possíveis com as contas marcadas e faz cada uma em lote, com confirmação | Dá uso à seleção da 22 e da 23 com as ações da 08 e da 11 | em andamento |

### Respostas da rodada 6 (2026-12-26)

- **Pedido**: "Ao tocar e segurar, podemos selecionar uma despesa e depois selecionar várias, com uma informação no rodapé do valor total da soma do que foi selecionado. Quero que esse rodapé apresente um ícone indicando que podemos clicar nele e ao clicar abra as opções" (Separar, Pagar e Restituir, cada uma com quantas e quanto). "Cada linha vai indicar uma ação possível com base no que foi selecionado". "Ao clicar no botão, a ação deve ser realizada em lote, mas não sem antes um modal de confirmação da ação, indicando que ela não é reversível (por hora)".
- **O aviso**: "Não dá para desfazer em lote, só uma conta de cada vez", porque o Desfazer de cada conta já existe e continua.
- **Quem separa**: o modal pergunta uma vez, com quem está logado marcado; vale para o lote todo.
- **Uma conta que mudou no meio**: tudo ou nada; o app avisa e atualiza a lista.
- **Depois do lote**: sai da seleção.

## Fora do roteiro (anotado durante o trabalho)

Ideias e pedidos que surgirem no meio de uma feature entram aqui, não no código.

- ~~**Feature 16 (offline)**: separar "sem conexão" de "sem sessão" na `me()`~~: resolvido na 16.
- **`ConditionCheck` no `Commit`** (achado da revisão da 07): lançar regrava a categoria para travar a versão, o que dá `409` num rename simultâneo à toa. Um item de só conferência não subiria a versão.
- **Formulários de receita e saque** (10 e 11): reaproveitar `Calculadora` e `EscolherCategoria` de `frontend/src/telas/despesa/`.
- ~~**Desfazer a restituição final** (11)~~: resolvido na 13 (a linha "N restituídos este mês" da Gestão abre o Editar saque).
- **Trocar senha pela interface** (Ajustes): hoje só pelo `aws ssm put-parameter` (vale em até 5 min; não derruba sessões abertas).
- **Leitura do mês repetida** (revisão da 23): o `buscar` e o par `pedido`/`lido` da tela de Despesas são os mesmos dos Gráficos, e o filtro da despesa repete o `passaDespesa` de `graficos/agrupar.ts`. Dá para extrair um hook (`useMesLido`) e exportar o predicado.
- **Rótulo do responsável no saque sem devolução** (20): com o interruptor ligado, o campo continua "Responsável · quem devolve", mas não há devolução. Trocar o rótulo nesse caso (ex.: "Responsável") é um texto novo para o dono aprovar.
- **Recarregar a página com uma folha aberta** (achado da 25, vale para qualquer folha desde a 08): as entradas que ela pôs no histórico ficam, e o voltar gasta um toque sem efeito para cada uma. Limpar o `lunaFolha` do `history.state` ao abrir o app resolveria.

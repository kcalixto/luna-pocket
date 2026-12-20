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
| 17 | Rodapé de totais na Gestão | O mesmo rodapé da Home (Separado · Esperando separação · Pago até agora) no fim da seção Despesas da Gestão, somando os dois | Só front: os números já vêm no `/api/month` | — |
| 18 | Histórico de transações | Botão "Histórico" na Gestão → tela própria com todas as transações, lista corrida agrupada por mês e dia, chips de Tipo e Pessoa; tocar abre o lançamento para editar | Rota nova de leitura paginada + tela nova; as transações já existem na partição `TX` | — |
| 19 | Período nos Gráficos | Chip "Período" (De/Até, dentro do mês do seletor) em todos os gráficos | Recorte por dia sobre o `/api/month` + folha de datas + todos os cartões dos Gráficos | — |
| 20 | Saque sem devolução | Opção no formulário de saque para sacar das "Sobras de contas pagas", limitado a elas, sem restituição | Mexe no modelo do saque, na composição do saldo, no limite (com corrida entre os dois), em Gestão, Gráficos, Histórico e formulário; **muda regras** do saque (CLAUDE.md) | — |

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
16. Pendente: o dono pediu explicação (rodada 2).
17. **(a) + Histórico** Fora de "Contas a pagar" da Home; na lista de saques da Gestão com o selo "Sem devolução"; e no Histórico.
18. **(a)** Opção "Sem devolução" no filtro Estado de Gráficos › Saques; entra no total sem filtro, fora de Pendente e de Restituído.
19. **(a)** Como o saque normal (só o responsável); excluir lança estorno e devolve às sobras; editar o valor respeita o limite; a opção não muda depois de lançado.
20. **(a)** "Sacar das sobras · não precisa devolver", ajuda "Até R$ X, o que sobrou das contas pagas."; sem sobras, opção desligada e "Não há sobras para sacar."

### Perguntas (rodada 2) — [R] = recomendação

16. (de novo, explicada) O card do saldo da Gestão mostra o saldo e três linhas que somam exatamente ele. Exemplo: saldo R$ 1.000 = Separado, aguardando pagamento R$ 700 − Saques a restituir R$ 0 + Sobras de contas pagas R$ 300. Aí alguém faz um saque sem devolução de R$ 100: o saldo vai a R$ 900 e as linhas precisam continuar somando R$ 900. **(a) [R]** "Sobras de contas pagas" passa a mostrar R$ 200 (as sobras menos o que já foi sacado delas): o número da linha é exatamente o limite do próximo saque sem devolução · (b) "Sobras de contas pagas" continua R$ 300 e entra uma quarta linha "Saques sem devolução −R$ 100"; o limite (R$ 200) não aparece escrito em lugar nenhum, só na ajuda do formulário.
21. Histórico › tocar numa transação de lançamento **excluído** (a exclusão gera estornos; a despesa ou o saque não existe mais): **(a) [R]** a linha não abre nada (sem toque) · (b) abre um resumo só leitura.
22. Histórico › tocar numa transação de saque **da outra pessoa**: pela regra, editar nem aparece. **(a) [R]** a linha não abre nada, como na home da outra pessoa · (b) abre o saque só leitura.

## Fora do roteiro (anotado durante o trabalho)

Ideias e pedidos que surgirem no meio de uma feature entram aqui, não no código.

- ~~**Feature 16 (offline)**: separar "sem conexão" de "sem sessão" na `me()`~~: resolvido na 16.
- **`ConditionCheck` no `Commit`** (achado da revisão da 07): lançar regrava a categoria para travar a versão, o que dá `409` num rename simultâneo à toa. Um item de só conferência não subiria a versão.
- **Formulários de receita e saque** (10 e 11): reaproveitar `Calculadora` e `EscolherCategoria` de `frontend/src/telas/despesa/`.
- ~~**Desfazer a restituição final** (11)~~: resolvido na 13 (a linha "N restituídos este mês" da Gestão abre o Editar saque).
- **Trocar senha pela interface** (Ajustes): hoje só pelo `aws ssm put-parameter` (vale em até 5 min; não derruba sessões abertas).

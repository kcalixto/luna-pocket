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

Ordem por complexidade, da mais simples para a mais complexa. Cada uma segue o mesmo rito (spec aprovada antes do código). As perguntas abaixo fecham o escopo antes das specs; a resposta do dono fica registrada ao lado de cada uma.

| # | Feature | Entrega | Por que nessa posição | Status |
|---|---|---|---|---|
| 17 | Rodapé de totais na Gestão | O mesmo rodapé da Home (Separado · Esperando separação · Pago até agora) na Gestão | Só front: os números já vêm no `/api/month` | — |
| 18 | Pagar direto | Pagar uma despesa pendente sem passar por "Separar" | Uma ação nova no domínio + um botão; **muda a regra** "pagar só a partir de separada" (CLAUDE.md) | — |
| 19 | Histórico de transações | Lista de todas as transações (separação, pagamento, saque, restituição, estorno) | Rota nova de leitura + tela nova; as transações já existem na partição `TX` | — |
| 20 | Período nos Gráficos | Filtrar de um dia X a um dia Y em todos os gráficos | Leitura por período no backend (hoje tudo é por mês) + seletor de datas + todos os cartões dos Gráficos | — |
| 21 | Saque sem devolução | Opção no formulário de saque para sacar das "Sobras de contas pagas", limitado a elas, sem restituição | Mexe no modelo do saque, na composição do saldo, no limite (com corrida entre os dois), em Home, Gestão, Gráficos e formulário; **muda regras** do saque (CLAUDE.md) | — |

Ajuste feito antes da rodada: a folha "Escolher categoria" cortava a lista e o dedo rolava o fundo (`583966a`).

### Perguntas (rodada 1) — [R] = recomendação

**17 · Rodapé na Gestão**
1. Onde e de quem? **(a) [R]** um rodapé no fim da seção Despesas, somando os dois (a lista da Gestão já é dos dois) · (b) um rodapé por pessoa.

**18 · Pagar direto**

2. Quem fica como "quem separou" (define a pessoa efetiva, a home e o % da renda)? **(a) [R]** a folha pergunta, como no Separar · (b) sempre quem tocou · (c) sempre o responsável.
3. Efeito no saldo: **(a) [R]** é separar e pagar o mesmo valor juntos (uma transação de cada, na mesma escrita): o saldo não muda e a sobra é zero · (b) só um pagamento: o saldo cai (sai das sobras).
4. Desfazer depois de pagar direto: **(a) [R]** volta para separada, um passo por vez como hoje · (b) volta direto para pendente.
5. Onde aparece: **(a) [R]** no Detalhe da despesa pendente, um botão "Pagar direto" abaixo do "Separar" (a pílula da Home continua "Separar") · (b) também na pílula da Home.

**19 · Histórico**

6. Por onde se abre: **(a) [R]** um botão "Histórico" na Gestão, logo abaixo do card do saldo, que abre uma tela própria com voltar · (b) uma aba nova · (c) em Ajustes.
7. Recorte: **(a) [R]** pelo mês do seletor, mais recente primeiro (pela data da transação: o dia em que separou, pagou ou restituiu; no saque, a data do saque) · (b) tudo numa lista corrida, carregando mais ao rolar.
8. Estornos (desfazer e excluir): **(a) [R]** linha própria ("Estorno · Pagamento de Aluguel") e a original fica marcada "estornada" · (b) esconder os pares estornados e mostrar só o que vale.
9. Filtros: **(a) [R]** chips de Tipo e Pessoa, como nos Gráficos · (b) sem filtro nesta primeira versão.
10. Tocar numa linha: **(a) [R]** só leitura nesta versão · (b) abre o Detalhe da despesa ou o Editar saque.

**20 · Período nos Gráficos**

11. O período atravessa meses? **(a) [R]** sim, de qualquer dia a qualquer dia, até 12 meses · (b) só dentro do mês do seletor.
12. Convívio com o seletor de mês: **(a) [R]** o padrão é o mês do seletor inteiro; um chip "Período" abre uma folha com De e Até; trocar o mês volta ao mês inteiro · (b) o seletor de mês some dos Gráficos e fica só o período.
13. "% da renda" no período: **(a) [R]** despesas e receitas com data no período · (b) continua sendo do mês.
14. Saques no período: **(a) [R]** entram os saques com data no período, e "falta restituir" é o que falta hoje · (b) outra regra (diga qual).

**21 · Saque sem devolução**

15. O limite: **(a) [R]** as "Sobras de contas pagas" acumuladas de sempre (o número do card do saldo na Gestão, dos dois juntos), no momento do saque · (b) só as sobras do mês · (c) só as sobras da própria pessoa.
16. Na composição do saldo (Gestão): **(a) [R]** a linha "Sobras de contas pagas" já mostra descontados os saques sem devolução (o número é o que ainda dá para sacar) · (b) linha nova "Saques sem devolução −R$ X" e as sobras ficam brutas.
17. Onde aparece depois de lançado: **(a) [R]** fora de "Contas a pagar" da Home (não há o que restituir); na lista de saques da Gestão com o selo "Sem devolução" · (b) também em Contas a pagar.
18. Gráficos > Saques, filtro Estado: **(a) [R]** opção nova "Sem devolução"; entra no total sem filtro e fica fora de Pendente e de Restituído · (b) fica fora dos gráficos de saque.
19. Editar e excluir: **(a) [R]** como no saque normal (só o responsável); excluir lança estorno e o valor volta às sobras; editar o valor respeita o limite; a opção não muda depois de lançado (exclua e lance de novo) · (b) dá para ligar ou desligar a opção na edição.
20. Texto da opção no formulário: **(a) [R]** "Sacar das sobras · não precisa devolver", com a ajuda "Até R$ X, o que sobrou das contas pagas." (sem sobras: opção desligada e "Não há sobras para sacar.") · (b) outro texto (diga qual).

## Fora do roteiro (anotado durante o trabalho)

Ideias e pedidos que surgirem no meio de uma feature entram aqui, não no código.

- ~~**Feature 16 (offline)**: separar "sem conexão" de "sem sessão" na `me()`~~: resolvido na 16.
- **`ConditionCheck` no `Commit`** (achado da revisão da 07): lançar regrava a categoria para travar a versão, o que dá `409` num rename simultâneo à toa. Um item de só conferência não subiria a versão.
- **Formulários de receita e saque** (10 e 11): reaproveitar `Calculadora` e `EscolherCategoria` de `frontend/src/telas/despesa/`.
- ~~**Desfazer a restituição final** (11)~~: resolvido na 13 (a linha "N restituídos este mês" da Gestão abre o Editar saque).
- **Trocar senha pela interface** (Ajustes): hoje só pelo `aws ssm put-parameter` (vale em até 5 min; não derruba sessões abertas).

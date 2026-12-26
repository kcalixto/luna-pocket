# Dados: tabela, transações e saldo materializado

Como o modelo do domínio (`docs/dominio.md`) é gravado e lido no DynamoDB. O desenho está no [ADR 0005](decisions/0005-tabela-unica-por-tipo.md); as regras, no `CLAUDE.md` da raiz.

## Mapa

| O quê | Onde | Nota |
|---|---|---|
| Tabela | `backend/serverless.yml` (`MainTable`) | `luna-tb-main-{stage}`, `pk` + `sk`, `PAY_PER_REQUEST`, `Retain`, PITR, SSE |
| Itens (codec) | [`codec.go:13`](../backend/internal/store/codec.go) | snake_case; datas em texto; data zero não é gravada |
| Leitura por tipo | [`store.go:368`](../backend/internal/store/store.go) | `Query` da partição inteira, paginado, leitura consistente |
| Escrita | [`store.go:241`](../backend/internal/store/store.go) | `Commit(Change)`: uma `TransactWriteItems` |
| Carga do seed (dev) | [`seed_golden_test.go`](../backend/internal/store/seed_golden_test.go) → [`scripts/seed-data.json`](../backend/scripts/seed-data.json) | o seed do handoff passa pelo codec; o teste falha se o JSON ficar velho |
| "Hoje" | [`clock.go:25`](../backend/internal/clock/clock.go) | dia civil em São Paulo, `time/tzdata` embutido |
| Serviço | [`ledger.go:73`](../backend/internal/ledger/ledger.go) | `Month`, `Bills` (D3, [`ledger.go:101`](../backend/internal/ledger/ledger.go)), `CreateExpense`, `Balance`, `Reserve` (quem separa é um dos dois: `ErrInvalidUser`), `Pay`, `Undo`, `EditExpense`, `DeleteExpense`; receita: `CreateIncome`, `EditIncome`, `DeleteIncome` (feature 10) |
| Lançar despesa | [`ledger.go:121`](../backend/internal/ledger/ledger.go) | `PlanExpense` + responsável + categoria viva ([`ledger.go:168`](../backend/internal/ledger/ledger.go)); um `Commit` com os lançamentos ou o modelo **e a categoria com a versão lida**, sem transação nem saldo |
| Rotas de despesa | [`expense/handler.go:59`](../backend/internal/expense/handler.go) | `POST /api/expenses` → `201 {count}`; `GET /api/bills?month=[&user=]` com tudo derivado; `user` abre a lista da outra pessoa (feature 12); `user=all` (`domain.AllUsers`) são as contas dos dois para a Gestão (13), a mesma regra sem o filtro de pessoa; id desconhecido → `400 invalid_user` |
| Separar, pagar, desfazer | [`expense/handler.go:259`](../backend/internal/expense/handler.go) | `POST /api/expenses/reserve\|pay\|undo` com o `id` no corpo → `200 {expense}`; `GET /api/balance` → `{balance}`; mapa de erros em [`handler.go:383`](../backend/internal/expense/handler.go) |
| Editar e excluir | [`ledger.go:249`](../backend/internal/ledger/ledger.go) | `PlanEditExpense` / `PlanDeleteExpense` + um `Commit`: despesas e modelos com a versão lida (0 nos novos), a categoria travada (só editar), os estornos `rev#…` com o saldo (só excluir; [`ledger.go:299`](../backend/internal/ledger/ledger.go)) |
| Rotas de editar e excluir | [`expense/handler.go:306`](../backend/internal/expense/handler.go) | `PUT /api/expenses` com `{id, scope, …campos}` → `200 {expense}`; `POST /api/expenses/delete` com `{id, scope}` → `204` |
| Receita e mês | [`expense/income.go`](../backend/internal/expense/income.go), [`expense/month.go`](../backend/internal/expense/month.go) | `POST`/`PUT /api/incomes`, `POST /api/incomes/delete` (os mesmos corpos e erros da despesa; `{income}` sem estado); `GET /api/month?month=` → `{month, expenses, incomes, withdrawals, balance, composition, reserved_by_user}`, a lista limpa do mês (fantasmas sim, excluídas não); o saldo, a composição (`reserved_awaiting`, `withdrawals_to_repay`, `paid_leftovers`) e o separado por pessoa são acumulados (D1), para a Gestão (13) |
| Saque e restituição | [`ledger/withdrawal.go:19`](../backend/internal/ledger/withdrawal.go) | `CreateWithdrawal` (categoria travada, saque na versão 0, transação `withdrawal` e saldo), `Repay`, `UndoRepayment`, `EditWithdrawal`, `DeleteWithdrawal`: todos pelo `withdrawalAct` ([`withdrawal.go:116`](../backend/internal/ledger/withdrawal.go)), que acha o saque, recusa quem não é o responsável (`ErrNotResponsible` → `403 not_responsible`) e grava saque com a versão lida + transações + saldo num `Commit`; regras em [`domain/withdrawal.go`](../backend/internal/domain/withdrawal.go) (feature 11) |
| Rotas de saque | [`expense/withdrawal.go:36`](../backend/internal/expense/withdrawal.go) | `POST`/`PUT /api/withdrawals` → `{withdrawal}` (o responsável do `PUT` é ignorado), `POST /api/withdrawals/delete` → `204`, `POST /api/withdrawals/repay` com `{id, amount}` e `/undo` com `{id}` → `200 {withdrawal}`; o `withdrawal` traz `name`, `description` (opcional), `repaid`, `remaining`, `repayments` (as ativas, em ordem) e `from_leftovers` (feature 20; o `POST` aceita, o `PUT` ignora); `GET /api/leftovers` → `{available}`, as sobras disponíveis ([`expense/withdrawal.go:118`](../backend/internal/expense/withdrawal.go)); erros `400 exceeds_leftovers` e `400 not_repayable` |
| Ledger por tipo | [`ledger.go:453`](../backend/internal/ledger/ledger.go) | `st.of(kind)` dá as registradas, os modelos, as versões e o ledger de um tipo; `create`/`edit`/`delete`, `find`, `template` e `lockTemplate` recebem o tipo |
| Ligação | [`cmd/api/main.go:40`](../backend/cmd/api/main.go) | `ledger.New` com os `user_id` lidos na partida ([`main.go:65`](../backend/cmd/api/main.go)) e `newID` por `crypto/rand` |
| Histórico | [`ledger/history.go`](../backend/internal/ledger/history.go), [`expense/history.go`](../backend/internal/expense/history.go) | `History(filtro, cursor, limit)` lê tudo (`load`), ordena com `domain.History`, filtra por tipo e pessoa, corta a página depois do cursor (id; `ErrInvalidCursor` → `400 invalid_cursor`) e junta a vista atual dos lançamentos não excluídos da página; `GET /api/history?kind=&user=&cursor=&limit=` (padrão 50, máximo 100) → `{items, expenses, withdrawals, next_cursor}` (feature 18) |
| Hora da escrita | [`ledger/history.go`](../backend/internal/ledger/history.go) (`commit`) | toda escrita do ledger passa por `s.commit`, que carimba `CreatedAt` (o mesmo instante, UTC) em todas as transações da `Change` antes do `store.Commit` |
| Ação = uma Change | [`batch.go:108`](../backend/internal/ledger/batch.go) | `actMany`: as contas (trava de versão) + uma transação por conta + o saldo com a soma. `Reserve`, `Pay` e `Undo` são o lote de uma (`act`) |
| Ações em lote (feature 25) | [`batch.go:46`](../backend/internal/ledger/batch.go), [`expense/batch.go`](../backend/internal/expense/batch.go) | `POST /api/expenses/reserve/batch` `{user_id, items: [{id, amount}]}`, `/api/expenses/pay/batch` e `/api/withdrawals/repay/batch` `{items}` → `200 {count}`; tudo ou nada, com os erros da ação de uma conta valendo para o lote ([ADR 0008](decisions/0008-lote-num-commit-so.md)). `400 invalid_batch`: vazio, mais de 30 (`MaxBatch`) ou a mesma conta duas vezes |
| Achar despesa | [`ledger.go:463`](../backend/internal/ledger/ledger.go) | registrada pelo ID, fantasma por `<recurring_id>@<data>` |
| Script de carga | [`scripts/seed-data.sh`](../backend/scripts/seed-data.sh) | `batch-write-item` em lotes de 25 com reenvio; recusa stage diferente de dev |
| Categorias | [`internal/category/service.go`](../backend/internal/category/service.go) | `List` (com a contagem), `Create`, `Update`, `Move` (em lotes), `Delete` (lógica) |
| Contagem e mover | [`domain/category.go`](../backend/internal/domain/category.go) | `CategoryRefs.Usage` / `Move`, porta do oráculo |
| Carga das categorias | [`scripts/seed-categories.sh`](../backend/scripts/seed-categories.sh) | dev e prd; recusa se o stage já tiver categoria |

### Partições

| pk | sk | |
|---|---|---|
| `CATEGORY` | id | categorias (inclusive as excluídas, com `deleted`) |
| `EXPENSE` / `INCOME` | id | lançamentos registrados (inclusive os excluídos) |
| `RECURRING#EXPENSE` / `RECURRING#INCOME` | id | modelos fixos |
| `WITHDRAWAL` | id | saques |
| `TX` | id | transações imutáveis |
| `BALANCE` | `current` | saldo materializado (`amount`) |

## Por que é assim

- **Leitura da partição inteira**: o domínio precisa das registradas por `Date` **ou** `OccurrenceDate` (inclusive excluídas), de todas para a composição e das antigas para as atrasadas (D3). No volume de uma casa, ler tudo é mais simples e barato que manter índices.
- **Condições de escrita** em `Commit`:
  - item com `Version` 0 → `attribute_not_exists(pk)` (criação);
  - item lido na versão N → `version = :v` e grava N+1 (trava otimista);
  - transação → sempre `attribute_not_exists(pk)` (imutável);
  - saldo → `ADD amount :d` com a soma dos `Delta`.
  - Qualquer condição que falha vira `store.ErrConflict`, e nada é gravado.
  - Disputa pelo mesmo item (`TransactionConflict`, quase sempre o saldo, que toda ação atualiza) é refeita até 3 vezes; se persistir, vira `ErrConflict`. O SDK não refaz esse caso sozinho.
  - Antes de chamar a AWS: mais de 100 itens → `ErrTooManyItems`; o mesmo item duas vezes → `ErrDuplicateKey`.
- **IDs determinísticos onde há corrida**:
  - ocorrência materializada `occ#<recurring_id>@<data>` (`domain.OccurrenceID`, sempre por ele): duas ações simultâneas na mesma fantasma não criam duas registradas;
  - estorno `rev#<id original>`: desfazer duas vezes a mesma transação não estorna em dobro.
- **Toda ação regrava a despesa** com a versão lida, mesmo sem mudar campos: é o que impede duas separações simultâneas de uma despesa já registrada.
- **IAM da Lambda sem `DeleteItem`**: nada é apagado (ADR 0001). Os scripts de carga usam as credenciais de quem roda, não a Lambda.
- **Categoria excluída é marcada, não apagada** (`deleted: true`): some do `GET /api/categories`, mas lançamentos excluídos que ainda apontem para ela continuam achando o nome. O nome dela volta a ficar livre para uma categoria nova.
- **Mover categoria não cabe numa transação**: uma categoria pode ter mais de 100 itens. O serviço grava em `Commit`s de até 100, cada item com a versão lida (o mesmo `version = :v` das ações). Conflito no meio deixa o que já foi gravado; repetir termina, porque só pega o que ainda está na categoria de origem. Mover leva também os excluídos, para nenhuma referência ficar para trás.
- **Lançar trava a categoria**: a criação regrava a categoria (sem mudar nada) com a versão lida. A exclusão de categoria também trava a versão, então excluir entre a leitura e a gravação vira `409 conflict` em vez de deixar um lançamento numa categoria excluída. Por que não um `ConditionCheck`: o `Commit` ainda não tem esse tipo de item; o efeito colateral está em Armadilhas.
- **Fixa grava só o modelo; parcelada grava todas as parcelas** num `Commit` (48 parcelas + a categoria = 49 itens, abaixo do limite de 100). Lançar não mexe no saldo.
- **Os `user_id` são lidos uma vez na partida da Lambda** (`main.go`): são imutáveis e só nascem no `seed-users.sh`. Stage sem usuário não sobe.
- **O `id` das ações vai no corpo, não na URL** (feature 08): o da ocorrência gravada tem `#` (`occ#streaming@2026-12-18`). Não há garantia de que o API Gateway (HTTP API) entregue o `%23` sem decodificar no `rawPath`, e o adaptador monta a URL com ele: o `#` viraria fragmento e a ação daria 404.
- **`created_at` na transação** (feature 18): RFC 3339 com nanossegundos em UTC (`codec.go`, `omitempty`). Só nas gravadas a partir da 18; as antigas e as do seed não têm (o golden não muda) e nada é regravado. Serve só à ordem do histórico dentro do dia.
- **`created_at` só daqui pra frente** (feature 08, decisão do dono): a única e as parcelas gravam o dia do lançamento (em São Paulo). O modelo da fixa e a ocorrência gravada ao separar uma fantasma não têm; as do seed também não. Atributo opcional: zero não grava, e o golden não muda.
- **"Esta e as próximas" numa fixa reponta as registradas seguintes** (feature 09): o modelo antigo termina na véspera e nasce um novo; as ocorrências já gravadas dali em diante (separadas, pagas, editadas e as exceções de exclusão) ganham o `recurring_id` novo e a `occurrence_date` pela regra nova, **mantendo o ID**. Sem isso, a fantasma do modelo novo apareceria ao lado de uma ocorrência separada ou ressuscitaria uma excluída. Na 1ª ocorrência do modelo, ele é editado no lugar (um modelo encerrado antes de começar ficaria vazio e ainda contaria como uso da categoria).
- **Editar não mexe no saldo; excluir estorna** (feature 09): a edição regrava itens com versão e nenhuma transação. A exclusão marca `deleted` e lança o estorno de cada separação e pagamento vivos, com ID `rev#<original>` (o mesmo do desfazer): excluir e desfazer ao mesmo tempo conflitam em vez de estornar em dobro.
- **No lote, a repetição se confere pelo ID resolvido** (feature 25, [`batch.go`](../backend/internal/ledger/batch.go)): a fantasma `x@data` e a gravada `occ#x@data` são a mesma conta com dois IDs. E duas fantasmas do mesmo modelo travam o modelo uma vez só: a `TransactWriteItems` recusa dois itens com a mesma chave.
- **Gravar uma fantasma trava o modelo** (feature 09): separar, editar "só esta" ou excluir "só esta" numa fantasma regravam o modelo igual, com a versão lida ([`ledger.go`](../backend/internal/ledger/ledger.go), `lockTemplate`). Um "esta e as próximas" simultâneo reponta as registradas do modelo; sem a trava, a gravada agora ficaria no modelo antigo ao lado da fantasma do novo.
- **Na fixa, "esta e as próximas" muda o dia, não o mês** (`ErrDateOutsideMonth`): com o mês mudando, na edição no lugar o ID `occ#<modelo>@<data antiga>` passaria a ser o da ocorrência do mês seguinte, e o `find` traduziria a fantasma antiga para a despesa errada.
- **Excluir responde `204`** (feature 09): o `{count}` previsto não tinha número honesto (numa fixa, "esta e as próximas" leva fantasmas sem fim) e o front não usava.
- **Receita usa o mesmo caminho da despesa, por tipo** (feature 10): o domínio (`PlanExpense`, `PlanEditExpense`, `PlanDeleteExpense`) não sabe o tipo; o ledger escolhe a partição (`store.KindIncome`) e as versões dela. Receita nunca tem transação: a vista dela usa um ledger vazio, então toda receita é `pending` e "esta e todas as próximas" leva todas as seguintes, sem estorno. Um ID só é achado no próprio tipo: editar uma despesa pela rota de receita dá `404`.
- **`/api/month` devolve a lista, não os totais** (feature 10, ADR 0004): o card da Home soma A pagar (pessoa efetiva, valor efetivo) e A receber (responsável) no front. Os saques do mês (sem os excluídos) entram em `withdrawals` desde a 11; o saldo, a composição e o separado por pessoa (calculados no `ledger.Month` com `domain.Composition` e `domain.ReservedByUser`), desde a 13. Os totais da Gestão o front soma (`telas/gestao/totais.ts`).
- **A contagem de uma categoria** (o "N lançamentos" da tela, que bloqueia excluir) soma registradas não excluídas, saques não excluídos e modelos fixos (1 cada). Fantasma não conta: herda do modelo. O mover leva também os saques excluídos (não somem da categoria por baixo).
- **O saque é um objeto com versão; a restituição é só transação** (feature 11): restituir, desfazer, editar e excluir regravam o saque igual (ou com os campos novos) na versão lida, então duas ações simultâneas no mesmo saque conflitam (`409`) em vez de passar do que falta. O devolvido e o que falta são derivados das transações vivas, nunca gravados.
- **IDs determinísticos no saque**: a restituição é `rep#<saque>#<n>`, com `n` = maior entre o total de restituições já lançadas (incluindo as desfeitas) e a maior sequência vista, mais 1: uma restituição desfeita nunca devolve o ID a outra. O estorno é `rev#<original>`, como na despesa. "A última" para desfazer é a mais recente por data e, no mesmo dia, pelo `n`.
- **Editar o valor do saque estorna a transação dele e lança outra** (`rev#` da ativa + `withdrawal` nova): o saldo anda a diferença e o histórico fica imutável. Valor abaixo do já devolvido → `400 below_repaid`. Data, descrição e categoria não mexem no saldo.
- **O saque tem nome desde a 12**: `name` obrigatório (1–60) e `description` opcional (até 200), com os erros da despesa (`invalid_name`, `invalid_description`). Os saques gravados antes só têm `description`, que era o nome: o codec lê a `description` como nome quando falta `name` ([`codec.go`](../backend/internal/store/codec.go), `withdrawalItem.toDomain`). Não há script; a próxima gravação do saque já leva os dois campos.
- **Ler a home da outra pessoa é permitido** (feature 12, conta conjunta): `GET /api/bills?user=<id>` aceita qualquer um dos dois. Agir no saque dela continua recusado (`403 not_responsible`); separar e pagar as despesas dela, permitido.
- **Saque sem devolução** (feature 20): atributo `from_leftovers` (`omitempty`; o golden não muda). Criar um, ou aumentar o valor de um, lê o saldo **antes** de carregar (`balanceThenLoad`, [`ledger/withdrawal.go:162`](../backend/internal/ledger/withdrawal.go)) e manda `Change.ExpectBalance`: o `Update` do saldo leva `amount = :b` (ou `attribute_not_exists(amount) OR amount = :b` quando o lido é 0, [`store.go:289`](../backend/internal/store/store.go)). Se qualquer movimento de dinheiro acontecer no meio, a condição cai e a ação vira `409` ([ADR 0007](decisions/0007-condicao-no-saldo.md)). As outras escritas não levam condição.
- **Excluir saque** marca `deleted: true` (`omitempty`; o golden não muda) e estorna a transação do saque e cada restituição viva: o saldo sobe o que faltava. O saque excluído some de `Bills`, `Month` e da composição.

## Armadilhas

- **Data zero**: `Date{}` vira `""` no texto. Nos campos opcionais (`occurrence_date`, `end_date`) o codec omite o atributo; nos obrigatórios grava `""`. Ler `""` devolve data zero ([`date.go`](../backend/internal/domain/date.go), `UnmarshalText`).
- **`Recurring.ID` e `Entry.ID` coincidem no seed** (`internet`, `aluguel`, `condominio`): por isso o prefixo `RECURRING#` na `pk`.
- **O saldo do seed é calculado** das transações pelo teste golden e vai pronto no `seed-data.json`. Rodar o `seed-data.sh` de novo sobrescreve os mesmos itens, mas não apaga transações que o app gravou depois: aí o `BALANCE` deixa de bater com elas. Para voltar ao seed limpo, apague à mão as partições do seed em dev antes de rodar.
- **`seed-data.json` nunca é editado à mão**: mudou o codec ou o seed do handoff, regrave com `go test ./internal/store -run Golden -update`.
- **Nome fixo + `Retain`**: a tabela sobrevive à remoção da stack, e recriar a stack com o mesmo stage falha porque `luna-tb-main-{stage}` já existe. Importe a tabela na stack nova ou apague a antiga à mão (nunca em prd sem backup).
- **Teste de corrida precisa de barreira**: duas goroutines podem rodar em sequência e o teste passar por acaso. O store falso do `ledger` tem um `gate` que segura cada `Commit` até as duas leituras terminarem (`internal/ledger/fake_test.go`).
- **Lançar sobe a versão da categoria**: renomear uma categoria em Ajustes no mesmo instante em que o outro lança nela dá `409` no rename, sem ninguém ter mexido na categoria. Tentar de novo resolve. Um `ConditionCheck` no `Commit` (anotado no roadmap) evitaria.
- **O ID de uma ocorrência repontada não diz mais o modelo**: depois de um "esta e as próximas", `occ#streaming@2027-02-18` pode pertencer ao modelo novo e ter outra `occurrence_date`. O ID é só identidade; o modelo e a data estão nos atributos.
- **"Esta e as próximas" com muitas ocorrências gravadas pode passar de 100 itens** (anos de ocorrências separadas de uma fixa): o `Commit` recusa com `ErrTooManyItems` e a API responde `500`. No volume de uma casa demora anos; editar a partir de uma ocorrência mais recente resolve.
- **Contador de IDs no teste** precisa ser atômico: o `NewID` é chamado em paralelo no teste de corrida (`make test` roda com `-race`).

## Verificação

```sh
make -C backend test lint
cd backend && ./scripts/seed-users.sh dev && ./scripts/seed-data.sh dev   # credenciais AWS locais
aws dynamodb get-item --region sa-east-1 --table-name luna-tb-main-dev \
  --key '{"pk":{"S":"BALANCE"},"sk":{"S":"current"}}'
```

O `seed-data.sh` termina imprimindo `33 itens` e saldo `83740`. A composição (`115000 / 35000 / 3740`), o separado (`userA 25000 / userB 90000`) e o A pagar (`userA 336590 / userB 176400`) são conferidos nos testes do `domain` e do `ledger` sobre o mesmo seed.

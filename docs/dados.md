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
| Serviço | [`ledger.go:73`](../backend/internal/ledger/ledger.go) | `Month`, `Bills` (D3, [`ledger.go:101`](../backend/internal/ledger/ledger.go)), `CreateExpense`, `Balance`, `Reserve` (quem separa é um dos dois: `ErrInvalidUser`), `Pay`, `Undo` |
| Lançar despesa | [`ledger.go:116`](../backend/internal/ledger/ledger.go) | `PlanExpense` + responsável + categoria viva ([`ledger.go:145`](../backend/internal/ledger/ledger.go)); um `Commit` com os lançamentos ou o modelo **e a categoria com a versão lida**, sem transação nem saldo |
| Rotas de despesa | [`expense/handler.go:54`](../backend/internal/expense/handler.go) | `POST /api/expenses` → `201 {count}`; `GET /api/bills?month=` ([`handler.go:160`](../backend/internal/expense/handler.go)) com tudo derivado |
| Separar, pagar, desfazer | [`expense/handler.go:202`](../backend/internal/expense/handler.go) | `POST /api/expenses/reserve\|pay\|undo` com o `id` no corpo → `200 {expense}`; `GET /api/balance` → `{balance}`; mapa de erros em [`handler.go:289`](../backend/internal/expense/handler.go) |
| Ligação | [`cmd/api/main.go:40`](../backend/cmd/api/main.go) | `ledger.New` com os `user_id` lidos na partida ([`main.go:65`](../backend/cmd/api/main.go)) e `newID` por `crypto/rand` |
| Ação = uma Change | [`ledger.go:198`](../backend/internal/ledger/ledger.go) | despesa (trava de versão) + transação + saldo |
| Achar despesa | [`ledger.go:283`](../backend/internal/ledger/ledger.go) | registrada pelo ID, fantasma por `<recurring_id>@<data>` |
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
- **`created_at` só daqui pra frente** (feature 08, decisão do dono): a única e as parcelas gravam o dia do lançamento (em São Paulo). O modelo da fixa e a ocorrência gravada ao separar uma fantasma não têm; as do seed também não. Atributo opcional: zero não grava, e o golden não muda.
- **A contagem de uma categoria** (o "N lançamentos" da tela, que bloqueia excluir) soma registradas não excluídas, saques e modelos fixos (1 cada). Fantasma não conta: herda do modelo.

## Armadilhas

- **Data zero**: `Date{}` vira `""` no texto. Nos campos opcionais (`occurrence_date`, `end_date`) o codec omite o atributo; nos obrigatórios grava `""`. Ler `""` devolve data zero ([`date.go`](../backend/internal/domain/date.go), `UnmarshalText`).
- **`Recurring.ID` e `Entry.ID` coincidem no seed** (`internet`, `aluguel`, `condominio`): por isso o prefixo `RECURRING#` na `pk`.
- **O saldo do seed é calculado** das transações pelo teste golden e vai pronto no `seed-data.json`. Rodar o `seed-data.sh` de novo sobrescreve os mesmos itens, mas não apaga transações que o app gravou depois: aí o `BALANCE` deixa de bater com elas. Para voltar ao seed limpo, apague à mão as partições do seed em dev antes de rodar.
- **`seed-data.json` nunca é editado à mão**: mudou o codec ou o seed do handoff, regrave com `go test ./internal/store -run Golden -update`.
- **Nome fixo + `Retain`**: a tabela sobrevive à remoção da stack, e recriar a stack com o mesmo stage falha porque `luna-tb-main-{stage}` já existe. Importe a tabela na stack nova ou apague a antiga à mão (nunca em prd sem backup).
- **Teste de corrida precisa de barreira**: duas goroutines podem rodar em sequência e o teste passar por acaso. O store falso do `ledger` tem um `gate` que segura cada `Commit` até as duas leituras terminarem (`internal/ledger/fake_test.go`).
- **Lançar sobe a versão da categoria**: renomear uma categoria em Ajustes no mesmo instante em que o outro lança nela dá `409` no rename, sem ninguém ter mexido na categoria. Tentar de novo resolve. Um `ConditionCheck` no `Commit` (anotado no roadmap) evitaria.
- **Contador de IDs no teste** precisa ser atômico: o `NewID` é chamado em paralelo no teste de corrida (`make test` roda com `-race`).

## Verificação

```sh
make -C backend test lint
cd backend && ./scripts/seed-users.sh dev && ./scripts/seed-data.sh dev   # credenciais AWS locais
aws dynamodb get-item --region sa-east-1 --table-name luna-tb-main-dev \
  --key '{"pk":{"S":"BALANCE"},"sk":{"S":"current"}}'
```

O `seed-data.sh` termina imprimindo `33 itens` e saldo `83740`. A composição (`115000 / 35000 / 3740`), o separado (`userA 25000 / userB 90000`) e o A pagar (`userA 336590 / userB 176400`) são conferidos nos testes do `domain` e do `ledger` sobre o mesmo seed.

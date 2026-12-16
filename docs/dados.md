# Dados: tabela, transações e saldo materializado

Como o modelo do domínio (`docs/dominio.md`) é gravado e lido no DynamoDB. O desenho está no [ADR 0005](decisions/0005-tabela-unica-por-tipo.md); as regras, no `CLAUDE.md` da raiz.

## Mapa

| O quê | Onde | Nota |
|---|---|---|
| Tabela | `backend/serverless.yml` (`MainTable`) | `luna-tb-main-{stage}`, `pk` + `sk`, `PAY_PER_REQUEST`, `Retain`, PITR, SSE |
| Itens (codec) | [`codec.go:13`](../backend/internal/store/codec.go) | snake_case; datas em texto; data zero não é gravada |
| Leitura por tipo | [`store.go:343`](../backend/internal/store/store.go) | `Query` da partição inteira, paginado, leitura consistente |
| Escrita | [`store.go:217`](../backend/internal/store/store.go) | `Commit(Change)`: uma `TransactWriteItems` |
| Seed e reset | [`seed.go:19`](../backend/internal/store/seed.go) | lotes de 25 com reenvio; reset só das partições do seed; só para dev |
| "Hoje" | [`clock.go:25`](../backend/internal/clock/clock.go) | dia civil em São Paulo, `time/tzdata` embutido |
| Serviço | [`ledger.go:61`](../backend/internal/ledger/ledger.go) | `Month`, `Bills` (D3), `Reserve`, `Pay`, `Undo` |
| Ação = uma Change | [`ledger.go:128`](../backend/internal/ledger/ledger.go) | despesa (trava de versão) + transação + saldo |
| Achar despesa | [`ledger.go:212`](../backend/internal/ledger/ledger.go) | registrada pelo ID, fantasma por `<recurring_id>@<data>` |
| Comando seed | [`cmd/seed/main.go:28`](../backend/cmd/seed/main.go) | recusa stage diferente de dev |

### Partições

| pk | sk | |
|---|---|---|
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
- **IAM da Lambda sem `DeleteItem`**: nada é apagado (ADR 0001). O `Reset` do seed usa as credenciais de quem roda o comando, não a Lambda.

## Armadilhas

- **Data zero**: `Date{}` vira `""` no texto. Nos campos opcionais (`occurrence_date`, `end_date`) o codec omite o atributo; nos obrigatórios grava `""`. Ler `""` devolve data zero ([`date.go`](../backend/internal/domain/date.go), `UnmarshalText`).
- **`Recurring.ID` e `Entry.ID` coincidem no seed** (`internet`, `aluguel`, `condominio`): por isso o prefixo `RECURRING#` na `pk`.
- **O saldo do seed é calculado** das transações no `LoadSeed`; se você gravar transações por fora do `Commit`, o item `BALANCE` fica errado. Por isso o `cmd/seed` sempre apaga antes as partições do seed (`Reset` por `Query` em cada partição; usuários e categorias ficam).
- **Nome fixo + `Retain`**: a tabela sobrevive à remoção da stack, e recriar a stack com o mesmo stage falha porque `luna-tb-main-{stage}` já existe. Importe a tabela na stack nova ou apague a antiga à mão (nunca em prd sem backup).
- **Teste de corrida precisa de barreira**: duas goroutines podem rodar em sequência e o teste passar por acaso. O store falso do `ledger` tem um `gate` que segura cada `Commit` até as duas leituras terminarem (`internal/ledger/fake_test.go`).
- **Contador de IDs no teste** precisa ser atômico: o `NewID` é chamado em paralelo no teste de corrida (`make test` roda com `-race`).

## Verificação

```sh
make -C backend test lint
cd backend && go run ./cmd/seed -stage dev -check   # credenciais AWS locais
aws dynamodb get-item --region sa-east-1 --table-name luna-tb-main-dev \
  --key '{"pk":{"S":"BALANCE"},"sk":{"S":"current"}}'
```

O `-check` deve imprimir saldo `83740`, composição `115000 / 35000 / 3740`, separado `userA 25000 / userB 90000` e A pagar `userA 336590 / userB 176400`.

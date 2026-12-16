# Domínio — regras derivadas, transações e recorrência

> Regras no [`CLAUDE.md`](../CLAUDE.md); modelo em [ADR 0001](decisions/0001-transacoes-imutaveis-e-fantasmas.md); fronteira back/front em [ADR 0004](decisions/0004-regra-derivada-no-backend.md). Aqui: onde cada peça mora, por que é assim e o que já custou tempo.

O pacote `backend/internal/domain` é puro: entra dado, sai dado. Não importa AWS nem HTTP, e o "hoje" chega como parâmetro.

## Mapa

| Peça | Onde | Nota |
|---|---|---|
| Datas civis | [`date.go:15`](../backend/internal/domain/date.go) | `Date` (AAAA-MM-DD) e `Month` (AAAA-MM). `Month.Day` ajusta o dia 31 ao último dia do mês ([`date.go:118`](../backend/internal/domain/date.go)) |
| Modelo | [`model.go:37`](../backend/internal/domain/model.go) | `Entry` serve para despesa e receita; `Recurring` é o modelo fixo; `Withdrawal` é o saque |
| Transações | [`transactions.go:18`](../backend/internal/domain/transactions.go) | `Delta` já tem sinal; o `Ledger` sabe o que está ativo ([`transactions.go:47`](../backend/internal/domain/transactions.go)) |
| Lista limpa | [`expense.go:34`](../backend/internal/domain/expense.go) | `ViewExpense`: estado, atrasada, pessoa efetiva, valor efetivo |
| Saque | [`withdrawal.go:12`](../backend/internal/domain/withdrawal.go) | restituído, falta, pendente |
| Saldo | [`balance.go:6`](../backend/internal/domain/balance.go) | `Balance`, `BalanceAt` (D1), `Composition`, `ReservedByUser` |
| Recorrência | [`recurrence.go:27`](../backend/internal/domain/recurrence.go) | `OccurrencesBetween` junta fantasmas e registradas |
| Contas a pagar | [`bills.go:20`](../backend/internal/domain/bills.go) | ordem e D3 |
| Ações | [`actions.go:12`](../backend/internal/domain/actions.go) | `Reserve`, `Pay`, `Undo`, `DeleteExpense`, `Withdraw`, `Repay` devolvem transações novas |
| Alcance | [`scope.go:32`](../backend/internal/domain/scope.go) | `PlanDeleteExpense`, `SplitRecurring`, `FollowingInstallments` |
| Parcelas | [`installments.go:6`](../backend/internal/domain/installments.go) | centavos na última (D4) |
| Seed do handoff | `backend/internal/seed/seed.go` | converte `docs/handoff/mock/seed.json` para este modelo |

## Por que é assim

- **`Delta` com sinal em vez de valor + tipo**: o saldo é só a soma dos `Delta`, e um estorno anula a original somando o oposto. `BalanceAt` funciona sem nenhuma regra extra.
- **As ações devolvem transações e não alteram nada**: quem grava (store, feature 02) precisa juntar a transação e o item de saldo na mesma `TransactWriteItems`. O domínio só decide se pode e o que gravar.
- **Fantasma com ID estável** (`GhostID`, `recurring_id@AAAA-MM-DD`): o front age sobre uma ocorrência que não existe no banco. Na primeira ação, o store a materializa com esse `recurring_id` + `occurrence_date`, e a fantasma deixa de ser gerada.
- **A deduplicação usa a `OccurrenceDate`, não a `Date`**: uma ocorrência editada para outra data continua substituindo a fantasma original e aparece no mês da nova data.
- **Exclusão de ocorrência é um registro `Deleted`**: é o que impede a fantasma daquela data de voltar.

## Contrato com o store (feature 02)

- `Composition` e `ReservedByUser` precisam de **todas** as despesas registradas, não só as do mês.
- `BillsToPay` precisa das despesas dos meses anteriores ao mês atual, para as atrasadas (D3). Isso inclui as fantasmas desde o início de cada modelo: `OccurrencesBetween(início, mês atual)`.
- Despesas excluídas ficam fora das views. Os estornos delas já anulam o saldo.
- `Reserve` numa fantasma usa o ID da fantasma em `ExpenseID`. O store materializa a ocorrência antes de gravar a transação.

## Armadilhas

- **Nunca leia o "hoje" com `time.Now()` aqui.** Os testes fixam 16/12/2026, a data do seed. O relógio é injetado pela camada de cima, em `America/Sao_Paulo`.
- **As somas da Home, da Gestão e dos Gráficos não moram aqui** (ADR 0004). O [`oracle_test.go`](../backend/internal/domain/oracle_test.go) as reproduz só para provar que a lista limpa basta. Não promova esse helper para código de produção.
- **Os testes leem o seed no lugar**: `../../../docs/handoff/mock/seed.json`. Mover o handoff quebra os testes de `domain` e `seed`.

## Verificação

```sh
make -C backend test
node --test docs/handoff/reference/logica/dominio.test.mjs   # o oráculo continua verde
```

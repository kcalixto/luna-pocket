# Domínio — regras derivadas, transações e recorrência

> Regras no [`CLAUDE.md`](../CLAUDE.md); modelo em [ADR 0001](decisions/0001-transacoes-imutaveis-e-fantasmas.md); fronteira back/front em [ADR 0004](decisions/0004-regra-derivada-no-backend.md). Aqui: onde cada peça mora, por que é assim e o que já custou tempo.

O pacote `backend/internal/domain` é puro: entra dado, sai dado. Não importa AWS nem HTTP, e o "hoje" chega como parâmetro.

## Mapa

| Peça | Onde | Nota |
|---|---|---|
| Datas civis | [`date.go:15`](../backend/internal/domain/date.go) | `Date` (AAAA-MM-DD) e `Month` (AAAA-MM). `Month.Day` ajusta o dia 31 ao último dia do mês ([`date.go:122`](../backend/internal/domain/date.go)) |
| Modelo | [`model.go:37`](../backend/internal/domain/model.go) | `Entry` serve para despesa e receita; `Recurring` é o modelo fixo; `Withdrawal` é o saque |
| Transações | [`transactions.go:18`](../backend/internal/domain/transactions.go) | `Delta` já tem sinal; o `Ledger` sabe o que está ativo ([`transactions.go:47`](../backend/internal/domain/transactions.go)) |
| Lista limpa | [`expense.go:34`](../backend/internal/domain/expense.go) | `ViewExpense`: estado, atrasada, pessoa efetiva, valor efetivo |
| Saque | [`withdrawal.go:37`](../backend/internal/domain/withdrawal.go) | restituído, falta, pendente; o sem devolução (`FromLeftovers`, feature 20) tem falta 0 e não é pendente; `PlanWithdrawal` e `PlanEditWithdrawal` recebem as sobras disponíveis (`ErrExceedsLeftovers`), `Repay` recusa o sem devolução (`ErrNotRepayable`) |
| Saldo | [`balance.go:6`](../backend/internal/domain/balance.go) | `Balance`, `BalanceAt` (D1), `Composition`, `AvailableLeftovers` ([`balance.go:66`](../backend/internal/domain/balance.go)), `ReservedByUser` |
| Recorrência | [`recurrence.go:34`](../backend/internal/domain/recurrence.go) | `OccurrencesBetween` junta fantasmas e registradas |
| Contas a pagar | [`bills.go:20`](../backend/internal/domain/bills.go) | ordem e D3 |
| Ações | [`actions.go:12`](../backend/internal/domain/actions.go) | `Reserve`, `Pay`, `Undo`, `DeleteExpense`, `Withdraw`, `Repay` devolvem transações novas; separar e pagar vão de 1 centavo até `MaxAmount` |
| Alcance | [`scope.go:32`](../backend/internal/domain/scope.go) | `PlanDeleteExpense` (alcance obrigatório na fixa e na parcelada: `ErrInvalidScope`), `SplitRecurring`, `FollowingInstallments` |
| Edição | [`edit.go:43`](../backend/internal/domain/edit.go) | `PlanEditExpense`: só esta (materializa a fantasma, `occurrence_date` fica); esta e as próximas na fixa (encerra e cria o modelo, ou edita no lugar na 1ª ocorrência, e reponta as registradas seguintes) e na parcelada (valor da parcela e datas mensais a partir da editada). Frequência e parcelas não mudam |
| Parcelas | [`installments.go:6`](../backend/internal/domain/installments.go) | centavos na última (D4) |
| Despesa nova | [`newexpense.go:43`](../backend/internal/domain/newexpense.go) | `PlanExpense(in, today, newID)`: valida (`validateFields`, o mesmo da edição: valor até `MaxAmount`, nome 1–60, descrição até 200; parcelas 2–48) e monta a única, o modelo da fixa ou as N parcelas, com `CreatedAt = today` na única e nas parcelas ([`newexpense.go:90`](../backend/internal/domain/newexpense.go), datas no dia de âncora) |
| Histórico | [`history.go`](../backend/internal/domain/history.go) | `History(txs, responsible)` (feature 18): ordem mais recente primeiro (`newer`: data, `CreatedAt`, ordem natural, id) e, por linha, a pessoa (`PersonID`), `Reversed` e `ReversesKind`. Ordem natural: estorno > restituição > pagamento > separação > saque; entre estornos da mesma escrita, a das originais. A pessoa do pagamento é a separação mais antiga que ele, preferindo a não estornada (`payer`) |
| Seed do handoff | `backend/internal/seed/seed.go` | converte `docs/handoff/mock/seed.json` para este modelo |

## Por que é assim

- **`Delta` com sinal em vez de valor + tipo**: o saldo é só a soma dos `Delta`, e um estorno anula a original somando o oposto. `BalanceAt` funciona sem nenhuma regra extra.
- **As ações devolvem transações e não alteram nada**: quem grava (store, feature 02) precisa juntar a transação e o item de saldo na mesma `TransactWriteItems`. O domínio só decide se pode e o que gravar.
- **Fantasma com ID estável** (`GhostID`, `recurring_id@AAAA-MM-DD`): o front age sobre uma ocorrência que não existe no banco. Na primeira ação, o store a materializa com esse `recurring_id` + `occurrence_date`, e a fantasma deixa de ser gerada.
- **A deduplicação usa a `OccurrenceDate`, não a `Date`**: uma ocorrência editada para outra data continua substituindo a fantasma original e aparece no mês da nova data.
- **Exclusão de ocorrência é um registro `Deleted`**: é o que impede a fantasma daquela data de voltar.

## Contrato com o store (feature 02)

- **Fantasma nunca recebe transação.** Na primeira ação sobre uma fantasma (separar, editar "só esta", excluir "só esta"), ela é gravada como `Materialize(e)`: uma registrada com ID `OccurrenceID` = `occ#<recurring_id>@<data>`, o mesmo `recurring_id` + `occurrence_date`, criada (condição de não existir) na **mesma** escrita da ação. O ID é determinístico de propósito: duas materializações simultâneas batem na mesma chave. `Reserve` numa fantasma devolve `ErrGhostNotMaterialized`. `Ghost` nunca é gravado.
- **Carga das registradas de um intervalo:** pela `Date` **ou** pela `OccurrenceDate` no intervalo, **incluindo as excluídas**. Uma ocorrência movida para outro mês, ou excluída, só suprime a fantasma original se for passada ao `OccurrencesBetween`. Isso pesa no desenho das chaves e índices.
- `Composition` e `ReservedByUser` precisam de **todas** as despesas registradas, não só as do mês.
- `BillsToPay` precisa das despesas dos meses anteriores ao mês atual, para as atrasadas (D3). Isso inclui as fantasmas desde o início de cada modelo: `OccurrencesBetween(início, mês atual)`.
- Despesas excluídas ficam fora das views. Os estornos delas já anulam o saldo.
- **Escrita condicional contra corrida:** as ações validam sobre uma view lida antes. A `TransactWriteItems` precisa de condição para que duas separações ou dois "desfazer" simultâneos não gravem em dobro. Por exemplo: a chave do estorno determinística a partir do `reverses_id`, e uma versão ou condição de estado no item da despesa.
- **Espaço de chaves:** `Recurring.ID` e `Entry.ID` podem coincidir (no seed, `internet`, `aluguel` e `condominio` são os dois). Use prefixos ou tabelas distintas.
- **Sobras e saque sem devolução** (feature 20): `Composition` desconta das `PaidLeftovers` o valor ativo (`TxAmount`) de cada saque sem devolução e não o conta em `WithdrawalsToRepay`, então as três linhas continuam somando o `Balance`. `AvailableLeftovers` é essa linha, e é o limite. O limite ao editar é as sobras mais o valor atual, e só vale quando o valor aumenta: diminuir passa mesmo com as sobras negativas. O domínio não protege a corrida: o ledger grava com a condição sobre o saldo ([ADR 0007](decisions/0007-condicao-no-saldo.md)).
- **Dono do saque:** `Repay` não confere quem restitui. A API (features 02 e 11) recusa a restituição e a edição por quem não é o `ResponsibleUserID`.

## Armadilhas

- **Nunca leia o "hoje" com `time.Now()` aqui.** Os testes fixam 16/12/2026, a data do seed. O relógio é injetado pela camada de cima, em `America/Sao_Paulo`.
- **As somas da Home, da Gestão e dos Gráficos não moram aqui** (ADR 0004). O [`oracle_test.go`](../backend/internal/domain/oracle_test.go) as reproduz só para provar que a lista limpa basta. Não promova esse helper para código de produção.
- **`SplitRecurring` a partir de um dia ajustado perde a âncora** ([`scope.go:16`](../backend/internal/domain/scope.go)). Um modelo do dia 31 editado em "esta e as próximas" a partir de 28/02 criaria o modelo novo no dia 28. Isso deve ser resolvido na feature 09, guardando o dia de âncora no modelo novo.
- **"Esta e as próximas" nas parcelas segue o número da parcela**, não a data, porque a data pode ter sido editada.
- **Os testes leem o seed no lugar**: `../../../docs/handoff/mock/seed.json`. Mover o handoff quebra os testes de `domain` e `seed`.

## Verificação

```sh
make -C backend test
node --test docs/handoff/reference/logica/dominio.test.mjs   # o oráculo continua verde
```
- **Histórico sem hora nas transações antigas** (feature 18): antes da 18 só a data era gravada e o id é aleatório. Dentro do dia, a ordem natural põe cada transação depois da que a precede numa sequência real; o empate final é o id (estável, mas arbitrário). Uma separação desfeita e refeita no mesmo dia, antes da 18, pode dar a pessoa errada a um pagamento se o pagamento também tiver sido desfeito: não há como saber sem hora. As novas trazem `CreatedAt` e não têm esse problema.

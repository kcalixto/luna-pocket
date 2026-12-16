# 0005 · Tabela única com partição por tipo

Data: 2026-12-16

## Contexto
A feature 02 grava o modelo do ADR 0001: lançamentos registrados, modelos fixos, saques, transações imutáveis e o saldo materializado. As leituras que o domínio exige (`docs/dominio.md`, "Contrato com o store") são:
- todas as despesas registradas (composição do saldo, separado por pessoa e atrasadas de meses anteriores);
- registradas por `Date` **ou** `OccurrenceDate`, incluindo as excluídas;
- todos os modelos;
- as transações para montar o `Ledger`.

O volume é de uma casa com duas pessoas: dezenas de lançamentos por mês.

## Decisão
- Uma tabela `luna-tb-main-{stage}` (`PAY_PER_REQUEST`, `Retain`), com chave `pk` (tipo) + `sk` (id):
  - `EXPENSE` e `INCOME`: lançamentos registrados;
  - `RECURRING#EXPENSE` e `RECURRING#INCOME`: modelos fixos;
  - `WITHDRAWAL`: saques;
  - `TX`: transações;
  - `BALANCE` / `current`: o saldo materializado.
- Cada leitura é um `Query` pela partição do tipo, que traz todos os itens. O filtro por mês acontece em memória, no domínio.
- Escrita com `TransactWriteItems`:
  - os itens mudados levam trava otimista (`version`);
  - as transações são gravadas com `attribute_not_exists`;
  - o saldo recebe `ADD` da soma dos `Delta`.
- IDs determinísticos onde há corrida:
  - a ocorrência materializada é `occ#<recurring_id>@<data>`;
  - o estorno é `rev#<id da original>`.
  Duas ações simultâneas sobre a mesma coisa batem na condição, e uma delas recebe conflito.

## Consequências
- Sem índice secundário: a regra "por `Date` ou `OccurrenceDate`" é cumprida carregando a partição inteira.
- O prefixo de `pk` separa os espaços de chave. `Recurring.ID` e `Entry.ID` podem coincidir sem colidir.
- Uma tabela só: um recurso, uma política IAM e um backup quando ele existir.
- A leitura cresce com o histórico. Em 10 anos são poucos milhares de transações, ou poucas páginas de `Query`. Se doer, entra um GSI por mês, ou o `Ledger` passa a ler as transações por despesa.

## Alternativas descartadas
- **Uma tabela por entidade, como no Livraria**: mais recursos e mais IAM sem ganho de consulta neste volume.
- **GSI por `Date` e por `OccurrenceDate` desde já**: complexidade antes de existir o problema.

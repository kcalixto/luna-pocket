# 02 · Persistência

> Status: feita (aprovação delegada pelo dono em 2026-12-16; CI verde no run 49927622084; seed conferido em dev) · Roteiro: [`docs/roadmap.md`](../roadmap.md)

## Objetivo
Gravar e ler o modelo do domínio no DynamoDB, cumprindo o contrato de `docs/dominio.md`:
- transações imutáveis com estorno;
- saldo materializado na mesma `TransactWriteItems`;
- leitura de um mês com ocorrências fantasma.

Ao final, o seed do handoff está carregado em dev e a leitura real devolve os números de aceite.

## Escopo
- **Tabela** `luna-tb-main-{stage}` no `serverless.yml`, com a política IAM da Lambda e a env `TABLE_NAME`. Desenho no [ADR 0005](../decisions/0005-tabela-unica-por-tipo.md).
- **`internal/store`**: a interface `DynamoAPI`, com só os métodos usados.
  - Codec item ↔ domínio, em snake_case.
  - Leituras por tipo, todas paginadas: despesas e receitas registradas (inclusive as excluídas, com `version`), modelos, saques, transações e saldo.
  - `Commit(Change)`: uma `TransactWriteItems` com:
    - puts de lançamentos e modelos, condicionados a não existir ou à `version` lida;
    - puts de transações com `attribute_not_exists`;
    - `ADD` da soma dos `Delta` no saldo.
    - Uma condição que falha vira `store.ErrConflict`.
  - `LoadSeed`: grava um `seed.Data` e o saldo inicial.
- **`internal/clock`**: o "hoje" em `America/Sao_Paulo` a partir de um `time.Time`. O `time/tzdata` é embutido para não depender do sistema da Lambda.
- **`internal/ledger`**: o serviço que junta store e domínio.
  - `Month(ctx, month)` devolve:
    - as despesas do mês (lista limpa);
    - as ocorrências de receita do mês;
    - os saques;
    - o saldo materializado, a composição e o separado por pessoa.
  - `Bills(ctx, userID, month)`: contas a pagar, com D3.
  - `Reserve`, `Pay` e `Undo` como primeiro caminho de escrita.
    - Uma fantasma é materializada com ID `occ#<recurring_id>@<data>` na mesma `TransactWriteItems`.
    - O estorno usa o ID `rev#<original>`.
    - Conflito vira `ErrConflict`.
- **`cmd/seed`**: carrega o seed do handoff numa tabela de **dev** (recusa outro stage).
  - Sempre apaga antes as partições do seed (usuários e categorias ficam).
  - `-check` lê pelo `ledger` e imprime os números de dezembro de 2026.

## Fora do escopo
- Rotas HTTP: toda rota exige sessão, então elas vêm a partir da feature 03.
- Criar e editar lançamentos, excluir com alcance, saque e restituição: entram nas features 07, 09 e 11, sobre o mesmo `Commit`.
- Usuários e categorias na tabela: features 03 e 05.

## Referências
- `docs/produto/luna.md` (Modelo técnico), `docs/dominio.md` (Contrato com o store), ADRs 0001, 0004 e 0005.

## Dados
Tabela `luna-tb-main-{stage}`, chave `pk` (S) + `sk` (S):

| pk | sk | atributos |
|---|---|---|
| `EXPENSE` / `INCOME` | id | date, name, description, frequency, category_id, amount, responsible_user_id, recurring_id?, occurrence_date?, series_id?, installment_n?, installment_of?, deleted?, version |
| `RECURRING#EXPENSE` / `RECURRING#INCOME` | id | name, description, category_id, amount, responsible_user_id, start_date, end_date?, version |
| `WITHDRAWAL` | id | date, description, category_id, amount, responsible_user_id, version |
| `TX` | id | kind, delta, date, user_id?, expense_id?, withdrawal_id?, reverses_id? |
| `BALANCE` | `current` | amount |

## Critérios de aceite
- [x] O codec faz ida e volta sem perda de todos os tipos do seed, incluindo datas zero e parcelas.
- [x] As leituras paginam (`LastEvaluatedKey`) e trazem as registradas excluídas.
- [x] O `Commit` monta uma única `TransactWriteItems` com:
  - as condições certas (`attribute_not_exists` para item novo e transação; `version = :v` para item lido);
  - o `ADD` do saldo igual à soma dos `Delta`.
  - Uma condição que falha vira `ErrConflict`.
- [x] `ledger.Month` sobre o seed (store falso) devolve:
  - saldo `83740`;
  - composição `115000 / 35000 / 3740`;
  - separado por pessoa `25000 / 90000`;
  - 10 despesas em dezembro;
  - receitas `1250000`.
- [x] `ledger.Bills` de userA em dezembro: `luz, gas, sofa, streaming, internet, farmacia`.
- [x] `ledger.Reserve` numa fantasma (streaming de dezembro):
  - materializa `occ#streaming@2026-12-18` com condição de não existir;
  - grava a separação;
  - soma `+5590` no saldo, tudo numa transação só.
- [x] `ledger.Undo` grava `rev#<original>` com `attribute_not_exists`. Desfazer duas vezes em paralelo dá conflito, e não estorno em dobro.
- [x] O "hoje" é 16/12 em São Paulo até 23:59 local, mesmo quando já é 17/12 em UTC.
- [x] Em dev, `go run ./cmd/seed -stage dev -check` imprime saldo `83740`, composição `115000 / 35000 / 3740` e o A pagar de userA `336590`.
- [x] `make -C backend test lint` verde.

## Plano de testes (TDD)
1. `clock_test.go`: fuso de São Paulo na virada do dia.
2. `store/codec_test.go`: ida e volta de cada tipo.
3. `store/read_test.go`: `Query` por partição, paginação e itens excluídos.
4. `store/commit_test.go`: a entrada da `TransactWriteItems` (condições e `ADD`) e o `ErrConflict`.
5. `ledger`: números do seed sobre um store falso em memória que aplica as mesmas condições do `Commit`.
6. `ledger`: `Reserve` em fantasma e em registrada, `Pay`, `Undo` e conflito.
7. `cmd/seed`: recusa stage diferente de dev (teste da função de validação).

## Verificação em dev
```sh
go run ./cmd/seed -stage dev -check   # com credenciais AWS locais
aws dynamodb get-item --region sa-east-1 --table-name luna-tb-main-dev \
  --key '{"pk":{"S":"BALANCE"},"sk":{"S":"current"}}'   # amount = 83740
```

## Perguntas em aberto
Nenhuma. O desenho da tabela está decidido no ADR 0005.

> **Depois (2026-12-16, revisão da feature 03):** o `cmd/seed`, o `LoadSeed` e o `Reset` saíram. A carga de dev virou `backend/scripts/seed-data.sh`, que grava o `scripts/seed-data.json` gerado por um teste golden do store, e os usuários vêm do `scripts/seed-users.sh`. O PITR ficou só em prd, com 7 dias. Ver [`docs/dados.md`](../dados.md).

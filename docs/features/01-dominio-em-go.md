# 01 · Domínio em Go

> Status: feita (aprovada pelo dono em 2026-12-16; CI verde no run 49883698964) · Roteiro: [`docs/roadmap.md`](../roadmap.md)

## Objetivo
O pacote `backend/internal/domain` calcula tudo o que é derivado e gera as transações das ações. Os números do oráculo devem bater com o `seed.json`.

## Escopo
Em Go puro, nomes em inglês conforme o glossário do `CLAUDE.md`.

- **Datas** (`date.go`)
  - tipo de data civil `AAAA-MM-DD` e `Month` `AAAA-MM`, com parse, comparação e "dia ajustado".
  - O "hoje" sempre chega como parâmetro.
- **Recorrência** (`recurrence.go`)
  - Fixa = **mensal, no dia da primeira ocorrência**; em mês sem esse dia, cai no último dia do mês (decisão do dono).
  - `Recurring` tem `start_date` e `end_date?`.
  - `OccurrencesInMonth` junta fantasmas e registradas e descarta a fantasma quando já existe registrada com o mesmo `recurring_id` + `occurrence_date`. Ocorrência registrada como excluída some da lista.
  - Vale para despesa e receita.
- **Parcelas** (`installments.go`): `SplitInstallments(total, n)`, com os centavos que sobram na última.
- **Transações e estado** (`transactions.go`, `expense.go`)
  - `Transaction` com `kind`: `reservation` | `payment` | `withdrawal` | `repayment` | `reversal`. Cada uma tem `reverses_id?`, `user_id` (quem separou) e data.
  - Uma transação estornada deixa de contar.
  - `ExpenseView` (a "lista limpa"):
    - estado pelo mais avançado em `pending` → `reserved` → `paid`;
    - `overdue`;
    - `effective_user_id`;
    - `effective_amount`;
    - separação e pagamento ativos.
- **Saque** (`withdrawal.go`): `Repaid`, `Remaining`, `Pending` (`remaining > 0`). Nunca atrasa.
- **Saldo** (`balance.go`): saldo acumulado a partir das transações, com data de corte opcional (D1). Também calcula a composição (separado aguardando − saques a restituir + sobras de contas pagas) e o separado por pessoa.
- **Contas a pagar** (`bills.go`):
  - despesas não pagas da pessoa efetiva, com as atrasadas primeiro e depois por vencimento;
  - em seguida os saques pendentes dela;
  - no mês atual, entram as atrasadas e os saques pendentes de meses anteriores (D3).
- **Ações** (`actions.go`): funções que validam e **devolvem transações novas**, sem alterar nada.
  - `Reserve`: só de pendente; valor > 0.
  - `Pay`: só de separada; valor > 0; pode passar do separado.
  - `Undo`: estorno do passo mais avançado; erro se pendente.
  - `Repay`: valor > 0 e ≤ o que falta.
  - `DeleteExpense`: estornos de todas as transações ativas.
  - Erros tipados (`ErrNotPending`, `ErrNotReserved`, `ErrNothingToUndo`, `ErrInvalidAmount`, `ErrExceedsRemaining`).
- **Alcance** (`scope.go`)
  - `SplitRecurring(tpl, from)` encerra o modelo na data anterior. É a base de "esta e as próximas" ao editar e ao excluir.
  - `DeleteScope` devolve o que muda:
    - `only_this`: registra a exclusão da ocorrência (fantasma ou registrada);
    - `this_and_following`: encerra o modelo e exclui as registradas futuras **pendentes**; as separadas e pagas ficam.
  - Parcelas: "esta e as próximas" age sobre as parcelas registradas a partir da escolhida.
- **Seed** (`internal/seed`): converte `docs/handoff/mock/seed.json` (modelo do handoff) para o modelo do domínio.
  - Séries fixas viram `Recurring` com início na menor data do seed.
  - Ocorrências com separação ou pagamento viram registradas com transações.
  - Saques geram a transação `withdrawal` e as `repayment`.
  - A carga no DynamoDB da feature 02 vai reutilizar este pacote.

## Fora do escopo

- Somas da Home, da Gestão e dos Gráficos: ficam no front pelo ADR 0004 e entram nas features 12 a 14.
- Persistência: feature 02.
- Mover e excluir categoria: dependem do store (feature 05).
- Calculadora: front, feature 15.
- Edição de campos: o domínio só fornece o `SplitRecurring`; a tela é a feature 09.

## Critérios de aceite
Números do `seed.json`, hoje = 2026-12-16, mês 2026-12.

- [x] Saldo `83740`; composição `115000 / 35000 / 3740`, que somam o saldo.
- [x] Estados:
  - luz `pending`, gás `reserved`, aluguel `paid`;
  - luz e gás atrasadas, streaming e aluguel não;
  - gás com pessoa efetiva userA, água userB.
- [x] Contas a pagar: userA `luz, gas, sofa, streaming, internet, farmacia`; userB `agua, pet, mercado, presente`.
- [x] Separado por pessoa: userA `25000`, userB `90000`.
- [x] Ações:
  - separar a Luz por 21000 → saldo +21000;
  - pagar a Internet por 11500 → saldo −11500 e sobras +500;
  - pagar além do separado é aceito;
  - desfazer: paga → separada → pendente (gás volta para userB);
  - desfazer pendente e pagar pendente dão erro;
  - restituir 2500 da Farmácia → falta 2500 e saldo +2500;
  - restituir 6000 dá erro.
- [x] Parcelas: `450000/10` → dez de `45000`; `10000/3` → `3333, 3333, 3334`.
- [x] Alcance:
  - excluir "só esta" do Streaming mantém janeiro;
  - "esta e as próximas" remove dezembro e janeiro;
  - excluir o Aluguel (pago) não muda o saldo.
- [x] Recorrência:
  - uma fixa no dia 31 gera 28/02 (ou 29 em ano bissexto) e 30/04;
  - o modelo encerrado não gera depois do `end_date`;
  - fantasma e registrada da mesma ocorrência aparecem uma vez só.
- [x] Coerência com o oráculo: um helper **de teste** que soma a lista limpa reproduz a Home de userA (`336590 / 650000`, rodapé `25000 / 71590 / 240000`), a de userB (`176400 / 600000`), os totais da Gestão e o gráfico de despesas. Isso prova que a lista entrega o que o front vai somar.
- [x] `make -C backend test lint` verde; `internal/domain` não importa AWS nem HTTP.

## Plano de testes (TDD, cada um nasce RED)

1. `date_test.go`: parse, mês e dia ajustado.
2. `installments_test.go`.
3. `seed_test.go`: o seed carrega e as contagens batem.
4. `expense_test.go`: estado, atrasada, pessoa efetiva e valor efetivo, inclusive com estorno.
5. `balance_test.go`: saldo, composição, separado por pessoa e data de corte.
6. `withdrawal_test.go`.
7. `recurrence_test.go`: fantasmas, deduplicação, `end_date`, dia 31.
8. `bills_test.go`: ordem e D3.
9. `actions_test.go`: as ações e seus erros, aplicadas ao seed.
10. `scope_test.go`: os alcances.
11. `oracle_test.go`: as somas do oráculo sobre a lista limpa.

Os testes são table-driven com testify e leem o seed por caminho relativo (`../../../docs/handoff/mock/seed.json`), sem copiar o arquivo.

## Verificação em dev
 não se aplica. A feature não tem rota nem deploy de comportamento; o push só confirma o CI verde.

## Perguntas em aberto
Nenhuma. Decidido com o dono: recorrência fixa é mensal, no dia da primeira ocorrência, ajustada ao último dia em meses mais curtos.

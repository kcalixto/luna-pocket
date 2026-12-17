# 09 · Editar e excluir com alcance

> Status: feita · Roteiro: [`docs/roadmap.md`](../roadmap.md)

## Objetivo
Pelo Detalhe, editar e excluir uma despesa lançada. Numa fixa ou parcelada, as duas ações perguntam o alcance: "só esta" ou "esta e as próximas" ao editar, "só esta ocorrência" ou "esta e todas as próximas não finalizadas" ao excluir.

## Escopo
- `PUT /api/expenses` (editar) e `POST /api/expenses/delete` (excluir), com o alcance.
- No domínio, `PlanEditExpense`. A exclusão já está planejada desde a 01 (`PlanDeleteExpense`, `SplitRecurring`, `FollowingInstallments` em `internal/domain/scope.go` e os estornos de `DeleteExpense` em `actions.go`).
- No ledger, `EditExpense` e `DeleteExpense`: uma `TransactWriteItems` por ação, com trava de versão.
- No Detalhe, os botões **editar** (lápis) e **excluir** (lixeira) no cabeçalho.
- O formulário de despesa em modo edição.
- Os diálogos "Salvar alterações?" e "Excluir “Streaming”?" (`Alcance.png`). Para eles, a `Folha` ganha a variante centralizada.

## Fora do escopo
- Trocar a frequência ou o número de parcelas (decisão do dono, 2026-12-17). Para isso, exclui e lança de novo.
- Editar e excluir receita (10) e saque (11). O diálogo de alcance fica pronto para a receita.
- Editar e excluir pelas listas da Gestão (13). Aqui é só pelo Detalhe aberto na Home.
- Desfazer uma exclusão. Excluir é final; o que foi separado e pago volta para o saldo por estorno.

## Referências
- Regras (`CLAUDE.md`, `docs/produto/luna.md`):
  - recorrência: fantasmas, "esta e as próximas" encerra o modelo na véspera e cria um novo;
  - excluir "esta e todas as próximas não finalizadas" só leva as **pendentes**;
  - excluir separada ou paga é permitido e o saldo se ajusta;
  - transações imutáveis: excluir lança **estorno**, nada é apagado;
  - parcelas não usam modelo: "esta e as próximas" atualiza em lote as registradas a partir da editada.
  - ADR 0001 e ADR 0004.
- Handoff:
  - `02-dados.md` (Recorrência);
  - `04-telas.md` (Detalhe, Diálogos de alcance);
  - `05-fluxos.md` (Editar e excluir lançamento recorrente);
  - `03-design-system.md` (botão perigo, ícones `pencil` e `trash-2`);
  - `07-aceite.md`: "Excluir “Streaming” com “Esta e todas as próximas não finalizadas” remove dezembro e janeiro (pendentes).";
  - capturas `Alcance.png` e `Detalhe.png`.

## Regras

### Editar
- **Campos editáveis**: valor, data, nome, descrição, categoria e responsável. A frequência e o número de parcelas ficam travados (decisão do dono).
- **Validação**: a mesma da criação (07):
  - valor de 1 a 1.000.000.000 centavos;
  - nome de 1 a 60 caracteres;
  - descrição até 200;
  - data válida;
  - responsável um dos dois `user_id`;
  - categoria viva, travada pela versão lida no `Commit`, como na 07.
- **Alcance** (`scope`): `only_this` ou `this_and_following` (`400 invalid_scope`). Na única ele é ignorado e a edição salva direto.
- **Fixa, "só esta"**:
  - a ocorrência é gravada com os campos novos. Na fantasma ela é criada como `occ#<recurring>@<data>` (versão 0); na registrada, vai com trava de versão;
  - `occurrence_date` não muda; `date` pode mudar.
- **Fixa, "esta e as próximas"**:
  - a data pode mudar o **dia**, nunca o **mês** da ocorrência (`400 date_outside_month`; achado da revisão: com o mês mudando, a série duplicava num mês e, na edição no lugar, o ID de uma ocorrência passava a ser o da do mês seguinte, e uma ação caía na despesa errada);
  - a data vem preenchida: **sem mudar, ela não reancora a série** (a regra fica no dia de antes e as datas movidas à mão ficam);
  - o modelo antigo termina na véspera da ocorrência (`SplitRecurring`) e nasce um **modelo novo** a partir da data editada, com os campos novos;
  - se a ocorrência é a primeira do modelo, ele é editado no lugar. Assim não sobra um modelo vazio, que contaria como uso da categoria e travaria a exclusão dela;
  - as **registradas seguintes** do modelo antigo, inclusive as excluídas (que servem de exceção), passam para o modelo novo:
    - `recurring_id` novo;
    - `occurrence_date` e `date` pela regra nova;
    - os campos novos.
    Sem isso, a fantasma do modelo novo duplicaria uma ocorrência separada ou ressuscitaria uma excluída. Os IDs das registradas não mudam.
  - Vale para todas as seguintes, inclusive as separadas e pagas (decisão do dono). O que foi separado ou pago não muda.
- **Parcelada, "só esta"**: só aquela parcela.
- **Parcelada, "esta e as próximas"**:
  - a parcela e as seguintes da compra (`FollowingInstallments`) recebem os campos e o **valor novo de parcela** (decisão do dono: o formulário mostra e edita o valor da parcela, não o total);
  - se a data mudou, ela vale para a editada e as seguintes ficam mensais a partir dela, no mesmo dia (o 31 vira o último dia do mês), como na criação; sem mudar, as seguintes mantêm as datas;
  - vale para todas as seguintes, inclusive separadas e pagas.
- **A edição não mexe no saldo**: nenhuma transação. O valor editado é o previsto; numa separada ou paga, o valor efetivo continua sendo o separado ou o pago.
- **Quem**: qualquer um dos dois edita qualquer despesa.

### Excluir
- **Única**: confirmação simples, sem alcance.
- **Fixa, "só esta ocorrência"**:
  - na fantasma, grava a exceção (`occ#…` com `deleted: true`);
  - na registrada, marca como excluída.
- **Fixa, "esta e todas as próximas não finalizadas"**:
  - a ocorrência alvo sai (mesmo separada ou paga);
  - o modelo termina na véspera;
  - as registradas seguintes **pendentes** saem; as separadas e pagas ficam.
- **Parcelada**: o mesmo, sem modelo. "Esta e todas as próximas não finalizadas" leva a parcela e as seguintes pendentes.
- **Separada ou paga**: excluir é permitido. `DeleteExpense` lança o **estorno** de cada separação e pagamento vivos, na mesma escrita, e o saldo se ajusta.
- **Nada é apagado**: é `deleted: true` mais os estornos (nunca `DeleteItem`).
- **Quem**: qualquer um dos dois.

### Limites conhecidos (registrados, sem mudança)
- **Fixa do dia 31**: o dia da regra é o do `start_date`. "Esta e as próximas" a partir de uma ocorrência de mês curto (28/02) faz a série seguir no dia 28. Guardar o dia à parte seria um atributo novo no modelo; fica para quando incomodar.
- O "todo dia N" do diálogo de excluir sai da data da ocorrência: numa movida à mão ou num mês curto, mostra o dia dela, não o da regra.

### Escrita
- Uma `TransactWriteItems` por ação:
  - as despesas (versão lida, ou 0 na criação);
  - o modelo encerrado e o novo (versão lida, ou 0);
  - a categoria (trava, só ao editar);
  - os estornos e o `BALANCE` (só ao excluir com movimento).
- O limite é de 100 itens: uma parcelada de 48, editada a partir da 1ª, dá 48 despesas mais a categoria. Cabe.
- **Concorrência**: qualquer versão mudada no meio dá `409 conflict`.
- **Gravar uma fantasma trava o modelo** (separar, editar ou excluir "só esta"; achado da revisão): o modelo é regravado igual, com a versão lida. Um "esta e as próximas" simultâneo, que reponta as registradas do modelo, vira conflito em vez de deixar a gravada no modelo antigo ao lado da fantasma do novo.
- **Modelo encerrado antes de começar não conta como uso da categoria** (excluir "esta e as próximas" na 1ª ocorrência; achado da revisão).

## Contrato da API (tudo atrás de sessão; o `id` no corpo, como na 08)
| Método e rota | Entrada | Saída | Erros |
|---|---|---|---|
| `PUT /api/expenses` | `{id, scope, amount, date, name, description, category_id, responsible_user_id}` | `200 {expense}`: a despesa editada (com o ID novo, se era fantasma) | os `400` da criação (`invalid_amount`, `invalid_name`, `invalid_description`, `invalid_date`, `invalid_responsible`, `invalid_category`), `400 invalid_scope`, `400 date_outside_month`, `400 invalid_body`, `404 not_found`, `409 conflict`, `415`, `401` |
| `POST /api/expenses/delete` | `{id, scope}` | `204` | `400 invalid_scope`, `400 invalid_body`, `404 not_found`, `409 conflict`, `415`, `401` |

- O `id` pode ser de fantasma (`<recurring_id>@AAAA-MM-DD`). Se a ocorrência já foi gravada, vale a gravada (como na 08).
- O `scope` é obrigatório na fixa e na parcelada; na única, qualquer valor (ou nenhum) serve.
- Excluir responde `204` sem corpo (mudança na implementação, 2026-12-17). O `{count}` previsto não tinha número honesto: numa fixa, "esta e as próximas" leva fantasmas sem fim, e o front não usa o número.

## Dados
- Nenhum atributo novo. A edição regrava itens `EXPENSE` e `RECURRING#EXPENSE` com versão.
- O modelo novo de "esta e as próximas" ganha um ID novo (uuid), com `start_date` = a data editada e o `end_date` do antigo (se havia).
- A exclusão grava `deleted: true`, o `end_date` do modelo e os estornos (`rev#<original>`) com o `BALANCE`.

## Front
- **Detalhe** (`Detalhe.png`): no cabeçalho, os botões **lápis** ("Editar") e **lixeira** ("Excluir"), ícone sem texto com `aria-label`, ≥ 44 px.
- **Editar**:
  - abre o formulário da 07 empilhado, em modo edição:
    - título "Editar despesa", campos preenchidos com a despesa;
    - a frequência aparece só para leitura ("Fixa", "Parcelada · 3/10" ou "Única"), sem o contador de parcelas;
    - o valor fica com o rótulo "VALOR DA PARCELA" na parcelada;
    - botão "Salvar alterações";
  - na única, salvar grava direto;
  - na fixa ou parcelada, salvar abre o diálogo **"Salvar alterações?"** (`Alcance.png`):
    - subtítulo: "“Streaming” é uma despesa fixa. Onde aplicar a mudança?" (parcelada: "“Sofá” é uma despesa parcelada. Onde aplicar a mudança?");
    - **Só esta** (marcada): "Muda apenas dezembro/2026." (parcela: "Muda apenas a parcela 3/10.");
    - **Esta e as próximas**: "Dezembro em diante. As anteriores ficam como estão." (parcela: "Da parcela 3/10 em diante. As anteriores ficam como estão.");
    - **Cancelar** | **Salvar**;
  - depois de salvar, o formulário e o diálogo fecham, o Detalhe mostra a despesa devolvida e a lista de trás recarrega.
- **Excluir**: o diálogo **"Excluir “Streaming”?"** (`Alcance.png`):
  - subtítulo:
    - fixa: "Despesa fixa · R$ 55,90 todo dia 18.";
    - parcelada: "Parcela 3/10 · R$ 450,00.";
    - única: "Despesa única · R$ 210,00.";
  - na fixa e na parcelada, as opções:
    - **Só esta ocorrência**, marcada ao abrir (decisão do dono);
    - **Esta e todas as próximas não finalizadas**: "Apaga as próximas que ainda estão pendentes. Separadas e pagas ficam.";
  - se a despesa foi separada ou paga, a nota "Ela já foi separada: o que foi separado e pago volta para o saldo.";
  - **Cancelar** | **Excluir**, este na variante perigo (contorno e texto `--luna-perigo`);
  - ao excluir, o diálogo e o Detalhe fecham e a lista recarrega.
- **Diálogo centralizado**: a `Folha` ganha a prop `centro`, um cartão no meio da tela em vez de preso embaixo. Ela reaproveita a pilha, o histórico (o voltar fecha só o diálogo), o foco preso e o `inert`.
- **Erros** (como na 08):
  - conflito: "Essa despesa mudou enquanto você olhava. Feche e abra de novo.";
  - não existe mais: "Essa despesa não existe mais.";
  - genérico: "Não deu para salvar. Tente de novo." / "Não deu para excluir. Tente de novo.";
  - data em outro mês: "Para mudar esta e as próximas, escolha um dia do mesmo mês." (no campo Data);
  - 409 e 404 recarregam a lista de trás;
  - **na exclusão**, o erro fica no diálogo; **na edição**, o diálogo fecha e todos os erros aparecem no formulário (os de campo no campo, os outros embaixo), onde dá para corrigir (alinhado na revisão).
- Enquanto envia, os botões do diálogo ficam desabilitados.

## Critérios de aceite
Hoje = 16/12/2026; base `seed.json`, saldo inicial R$ 837,40.
- [x] Excluir "Streaming" (fantasma de dezembro) com "Esta e todas as próximas não finalizadas" remove dezembro e janeiro; o modelo termina em 17/12/2026 (`07-aceite.md`).
- [x] Excluir "Streaming" com "Só esta ocorrência" remove só dezembro; janeiro continua.
- [x] Excluir o Gás (separado por R$ 130,00 por UserA) leva o saldo de R$ 837,40 a R$ 707,40, com um estorno `rev#…` de −13000.
- [x] Excluir uma despesa paga estorna a separação e o pagamento: o saldo não muda no total (+pago −separado).
- [x] Excluir o Sofá (parcela 3/10, dez) com "Esta e todas as próximas não finalizadas" leva a 3 e a 4 (pendentes). Se a 4 estiver separada, ela fica.
- [x] Editar o Streaming de dezembro "Só esta" para R$ 60,00: dezembro vira 6000 e janeiro continua 5590. A ocorrência é gravada como `occ#streaming@2026-12-18`.
- [x] Editar o Streaming de dezembro "Esta e as próximas" para R$ 60,00: dezembro é a 1ª ocorrência, então o modelo muda no lugar, e dezembro e janeiro viram 6000.
- [x] Editar o Streaming de janeiro "Esta e as próximas" para R$ 60,00: o modelo antigo termina em 17/01/2027 e o novo começa em 18/01; dezembro continua 5590, e janeiro e fevereiro viram 6000. (Todas as fixas do seed começam em dezembro, por isso o exemplo da divisão é janeiro.)
- [x] Editar "esta e as próximas" com uma registrada seguinte (excluída ou separada) repontá-la ao modelo novo: a lista não mostra fantasma duplicada nem ressuscita a excluída.
- [x] Editar a parcela 3/10 do Sofá "Esta e as próximas" para R$ 400,00 muda a 3 e a 4; as anteriores não mudam.
- [x] Editar não lança transação e não muda o saldo.
- [x] Editar a Luz (única) ignora o alcance.
- [x] Categoria excluída na edição → `400 invalid_category`; alcance inválido na fixa → `400 invalid_scope`.
- [x] Versão mudada no meio → `409 conflict`.
- [x] As duas rotas sem sessão → `401`.
- [x] No front:
  - lápis e lixeira no Detalhe;
  - o formulário de edição vem preenchido e com a frequência travada;
  - o diálogo de alcance aparece só na fixa e na parcelada, com "Só esta" / "Só esta ocorrência" marcadas;
  - excluir fecha o Detalhe e recarrega a lista;
  - o voltar fecha só o diálogo.

## Plano de testes (TDD)
1. Go `internal/domain`:
   - `PlanEditExpense` table-driven (única, fixa "só esta" em fantasma e em registrada, fixa "esta e as próximas" com split e com edição no lugar, as registradas seguintes repontadas, parcelada nos dois alcances), em `scope_test.go`;
   - validação compartilhada com `PlanExpense`;
   - `ErrInvalidScope`.
2. Go `internal/ledger`:
   - `EditExpense` e `DeleteExpense` com os números acima sobre o seed;
   - saldo e estornos;
   - conflito de versão;
   - 48 parcelas.
   - O fake ganha o update de modelo com versão.
3. Go `internal/expense` e `internal/httpapi`: os handlers, o mapa de erros e o `401` das rotas novas.
4. Front:
   - `src/api/despesas.test.ts`: `editarDespesa` e `excluirDespesa`;
   - `Folha.test.tsx`: `centro`;
   - `DialogoAlcance.test.tsx` e `ExcluirDespesa.test.tsx`;
   - `FormDespesa.test.tsx` em modo edição;
   - `Detalhe.test.tsx`: lápis e lixeira;
   - `ContasAPagar.test.tsx`: excluir fecha o Detalhe e recarrega.

## Verificação em dev
- Sem cookie: `PUT /api/expenses` e `POST /api/expenses/delete` → `401`.
- O bundle de dev tem "Salvar alterações?" e "Esta e todas as próximas não finalizadas".
- No celular, o dono:
  - edita o Streaming "só esta" e confere janeiro (‹ ›);
  - edita uma parcela "esta e as próximas";
  - separa e exclui uma despesa, conferindo o saldo;
  - exclui o Streaming "esta e todas as próximas não finalizadas".
- `aws dynamodb query` confere o `end_date` do modelo, o modelo novo e as exceções `deleted`.

## Resultado (2026-12-17)
- CI `82fdf53` verde (test + deploy).
- Sem cookie: `PUT /api/expenses` e `POST /api/expenses/delete` → `401`; `/api/health` e `/` → `200`.
- O bundle de dev (`assets/index-Bh9CqiIx.js`) tem "Editar despesa", "Salvar alterações?", "Esta e todas as próximas não finalizadas" e o aviso do mesmo mês.
- `BALANCE` de dev = 378156 (já não é o do seed: houve uso em dev depois da 08).
- Prévia local com a API simulada (390 px):
  - lápis e lixeira no Detalhe (`Detalhe.png`);
  - "Excluir “Streaming”?" e "Salvar alterações?" iguais à `Alcance.png`, com "Só esta" / "Só esta ocorrência" marcadas;
  - o voltar fecha só o diálogo;
  - editar "só esta" volta ao Detalhe;
  - excluir o Gás (separado) mostra a nota do saldo, fecha diálogo e Detalhe e recarrega a lista (3 contas);
  - nenhuma entrada sobra no histórico.
- **Falta o dono**: o roteiro de Verificação em dev no celular.

### Revisão (code-reviewer)
Sem violação das regras centrais. Corrigido:
- **(alta)** fixa, "esta e as próximas" com a data em outro mês duplicava a série num mês e, na edição no lugar, fazia uma ação (até excluir com estorno) cair na despesa do mês seguinte → a data muda o dia, nunca o mês (`date_outside_month`);
- **(alta)** a data pré-preenchida reancorava a série mesmo sem mudar (uma ocorrência movida à mão sumia, e o dia de todas mudava) → sem mudar a data, a regra e as datas ficam;
- **(média)** separar uma fantasma enquanto o outro faz "esta e as próximas" duplicava o mês → gravar uma fantasma trava a versão do modelo;
- **(baixa)** excluir "esta e as próximas" na 1ª ocorrência deixava um modelo vazio contando na categoria → não conta mais;
- **(baixa)** spec alinhada com o código sobre onde aparece o erro da edição (no formulário);
- testes novos: o voltar no diálogo, a separada repontada mantém a separação, categoria excluída na edição.

Aceito e registrado:
- o limite do dia 31 (Limites conhecidos);
- o "todo dia N" tirado da data da ocorrência;
- mais de 100 itens numa fixa muito antiga vira `500` (anotado em `docs/dados.md`);
- sem `DialogoAlcance.test.tsx` próprio: ele é coberto pelos testes da edição e da exclusão.

## Perguntas em aberto
Textos não desenhados, seguindo a recomendação até o dono dizer o contrário:
- "Editar despesa", "Salvar alterações" e "VALOR DA PARCELA" no formulário;
- as variações de parcelada e de única nos diálogos (acima);
- a nota da exclusão de separada ou paga;
- os erros (os mesmos da 08, com "salvar" e "excluir").

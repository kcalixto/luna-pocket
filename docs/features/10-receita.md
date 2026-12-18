# 10 · Receita

> Status: em andamento · Roteiro: [`docs/roadmap.md`](../roadmap.md)

## Objetivo
Lançar, ver, editar e excluir as receitas de cada um. A Home ganha o card do topo (A pagar · A receber · Sobra do mês). Tocar em "A receber" abre a folha **A receber**: as receitas da pessoa no mês e a conta da sobra.

## Escopo
- O card do topo da Home (`Main.png`), sem a barra "As contas usam X% da renda".
- A folha "A receber" (`Receitas.png`).
- O formulário de receita: o mesmo da despesa, com os textos de receita. Ele abre pelo "+" → Receita, por "+ Nova receita" na folha e, em modo edição, pelo toque numa receita.
- Editar e excluir receita com alcance, com as regras e os diálogos da 09.
- API:
  - `GET /api/month` (a lista limpa do mês);
  - `POST /api/incomes`, `PUT /api/incomes`, `POST /api/incomes/delete`.
- Ledger por tipo: criar, editar e excluir servem despesa e receita.

## Fora do escopo
- % da renda, rodapé (Separado · Esperando separação · Pago até agora), pílula de saldo e a home da outra pessoa (12). Até lá, o card e a folha são sempre os de quem está logado.
- Saques no `/api/month` e na Home (11). Saldo e composição no `/api/month` (12 e 13).
- Gráfico de receitas (14) e totais da Gestão (13).

## Decisões do dono (2026-12-17)
- O card do topo entra na 10, com A pagar, A receber (link) e Sobra. A 12 completa o resto do card.
- Editar e excluir receita entram na 10.
- Tocar numa receita abre "Editar receita" direto, com a lixeira no cabeçalho. Não há Detalhe: receita não tem separar nem pagar.
- No excluir de receita fixa ou parcelada, as opções são "Só esta ocorrência" (marcada) e "Esta e todas as próximas". Receita não tem estado, então não existe "não finalizadas": todas as seguintes saem.

## Referências
- Regras: `docs/produto/luna.md` ("Receita": mesmos campos e frequência da despesa, alcance igual, sem status); `CLAUDE.md` (receitas não entram no saldo; mês = mês da data; categoria única).
- Handoff:
  - `04-telas.md` (Main, Receitas, NovoLancamento; o formulário de receita "usa os mesmos campos e a mesma calculadora");
  - `05-fluxos.md` (Receitas do mês);
  - `02-dados.md` (A receber, Sobra do mês);
  - `07-aceite.md` (Home de UserA; Home de UserB: A receber R$ 6.000,00; Gestão: Receitas R$ 12.500,00);
  - capturas `Main.png` e `Receitas.png`.

## Regras
- **Mesmos campos, validação e frequência da despesa**: valor de 1 a `MaxAmount`, nome de 1 a 60, descrição até 200, data válida, responsável um dos dois, categoria viva. Única; fixa com ocorrências fantasma; parcelada com todas as parcelas gravadas e os centavos que sobram na última.
- **O mês é o da data.**
- **Receita nunca mexe no saldo**: lançar, editar e excluir não gravam transação.
- **Editar** (como na 09):
  - frequência e número de parcelas travados;
  - na parcelada, edita-se o valor da parcela;
  - na fixa, "esta e as próximas" encerra o modelo na véspera e cria um novo (na 1ª ocorrência, edita o modelo no lugar); as registradas seguintes passam para o modelo novo;
  - nesse alcance, a data muda o dia e nunca o mês (`date_outside_month`); sem mudar a data, nada se reancora;
  - gravar uma fantasma trava a versão do modelo.
- **Excluir**:
  - "só esta": na fantasma, grava a exceção (`deleted`); na registrada, marca como excluída;
  - "esta e todas as próximas": a alvo sai; na fixa, o modelo termina na véspera; **todas** as seguintes registradas saem.
- **Quem pode**: qualquer um dos dois edita e exclui qualquer receita, como na despesa.
- **Categoria**: a mesma lista, travada no `Commit` com a versão lida. A contagem de uso e o "mover lançamentos" já incluem receitas (`internal/category/service.go`, `kinds`).
- **Card e folha (soma no front, ADR 0004)**:
  - A pagar = Σ `effective_amount` das despesas do mês cuja `effective_user_id` sou eu (pendentes, separadas e pagas);
  - A receber = Σ `amount` das minhas receitas do mês (`responsible_user_id`);
  - Sobra = A receber − A pagar.

### Escrita
- Uma `TransactWriteItems` por ação, como na 07 e na 09: os itens, a categoria travada e o modelo (novo, encerrado, editado ou só travado).
- A receita mora na partição própria (`store.KindIncome`, já existente). Nada novo na tabela.
- No ledger, as versões passam a ser guardadas por tipo (registradas e modelos), e `find`, `template` e `lockTemplate` recebem o tipo.
- Excluir receita usa `PlanDeleteExpense` com a vista de um ledger vazio: toda receita é `pending`, então "não finalizadas" vira "todas", sem estorno.

## Contrato da API (tudo atrás de sessão)
| Método e rota | Entrada | Saída | Erros |
|---|---|---|---|
| `GET /api/month?month=AAAA-MM` | — | `200 {month, expenses: [despesa], incomes: [receita]}` | `400 invalid_month`, `401` |
| `POST /api/incomes` | `{amount, frequency, installments?, date, name, description, category_id, responsible_user_id}` | `201 {count}` | os `400` de `POST /api/expenses`, `409 conflict`, `415`, `401` |
| `PUT /api/incomes` | `{id, scope, amount, date, name, description, category_id, responsible_user_id}` | `200 {income}` | os `400` da criação, `400 invalid_scope`, `400 date_outside_month`, `404 not_found`, `409 conflict`, `415`, `401` |
| `POST /api/incomes/delete` | `{id, scope}` | `204` | `400 invalid_scope`, `404 not_found`, `409 conflict`, `415`, `401` |

- **despesa**: o mesmo objeto de `/api/bills` (com `status`, `overdue`, `effective_user_id`, `effective_amount`).
- **receita**: `{id, name, description, date, frequency, category_id, amount, responsible_user_id, installment?, created_at?}`. O `id` de uma fantasma é `<modelo>@<data>`, como na despesa.
- **`/api/month`**: a lista inclui as fantasmas e exclui as excluídas. Os saques entram na 11; o saldo, na 12 e na 13.

## Dados
Nada novo: `INCOME` (registradas) e os modelos de receita já existem desde a 02 e estão no seed de dev (Salário de UserA, Salário de UserB e Freela).

## Front
- **Home** (`telas/home/Home.tsx`): o card em cima, Contas a pagar embaixo. Um contador de recarga compartilhado recarrega o card depois de qualquer mudança na lista (separar, pagar, desfazer, editar, excluir) e depois de um lançamento pelo "+".
- **Card** (`Main.png`, sem a barra de %):
  - "A PAGAR" em vermelho;
  - "A RECEBER ›" em verde, sublinhado; é um botão que abre a folha;
  - "Sobra do mês" com "a receber − a pagar" embaixo: valor verde quando ≥ 0, vermelho com "−" quando negativo;
  - enquanto carrega, um esqueleto; no erro, "Não deu para carregar o resumo." com "Tentar de novo".
- **Folha "A receber"** (`Receitas.png`):
  - título "A receber" e subtítulo "Dezembro 2026 · UserA";
  - total grande em verde e a nota "Referência da renda do mês. Receitas não mexem no saldo.";
  - uma linha por receita: ladrilho da categoria com o avatar do responsável, nome, "↗ Receita · Fixa" (ou "· Única" / "· Parcela 3/10") e "+R$ 6.500,00" em verde;
  - sem receita no mês: "Nenhuma receita em dezembro.";
  - o quadro: A receber (verde), A pagar (vermelho, com "−"), um traço e Sobra do mês;
  - o botão "+ Nova receita";
  - tocar numa linha abre "Editar receita".
- **Formulário** (`FormDespesa` com `tipo: 'despesa' | 'receita'`):
  - na receita: títulos "Nova receita" e "Editar receita", botões "Salvar receita" e "Salvar alterações";
  - o resto igual: calculadora, frequência, parcelas, data, nome, descrição, categoria, responsável (preenchido com quem está logado), o diálogo "Salvar alterações?" e os erros;
  - em "Editar receita", a lixeira (`aria-label` "Excluir") no cabeçalho, ao lado do X.
- **Excluir** (`ExcluirDespesa` vira `ExcluirLancamento`):
  - título "Excluir “Salário”?" e o mesmo subtítulo da 09 ("Receita fixa · R$ 6.500,00 todo dia 5." / "Parcela 3/10 · R$ x." / "Receita única · R$ x.");
  - opções "Só esta ocorrência" (marcada) e "Esta e todas as próximas";
  - sem nota de saldo;
  - excluir fecha o diálogo e o formulário e recarrega a folha e o card.

## Critérios de aceite
- [x] `GET /api/month?month=2026-12`: 3 receitas (Salário de UserA, Salário de UserB, Freela), somando R$ 12.500,00; UserB R$ 6.000,00.
- [x] Card de UserA em dezembro: A pagar **R$ 3.365,90** · A receber **R$ 6.500,00** · Sobra **R$ 3.134,10** (verde).
- [x] Sobra negativa aparece em vermelho com "−" (front, fixture).
- [x] Folha de UserA: "Dezembro 2026 · UserA", R$ 6.500,00, a linha "Salário · Receita · Fixa · +R$ 6.500,00" e o quadro com A pagar −R$ 3.365,90 e Sobra R$ 3.134,10.
- [x] Lançar uma receita única de R$ 300,00 para UserA em 20/12: A receber R$ 6.800,00, Sobra R$ 3.434,10, e o saldo continua **R$ 837,40** (nenhuma transação).
- [x] Lançar uma receita parcelada de R$ 100,00 em 3: R$ 33,33 · R$ 33,33 · R$ 33,34.
- [x] Editar o Salário de UserA em janeiro, "esta e as próximas", para R$ 7.000,00: dezembro continua R$ 6.500,00; janeiro e fevereiro passam a R$ 7.000,00.
- [x] Editar só janeiro do Salário: fevereiro continua R$ 6.500,00.
- [x] Excluir o Freela: as receitas de UserB vão a R$ 5.200,00 e o saldo não muda.
- [x] Excluir o Salário de UserA a partir de janeiro, "esta e todas as próximas": dezembro fica, janeiro em diante some.
- [x] Rotas sem sessão → `401`; categoria excluída → `400 invalid_category`; modelo mudado no meio → `409`.
- [x] "+" → Receita abre "Nova receita"; salvar recarrega o card.
- [x] O voltar fecha só a folha de cima (formulário sobre a folha "A receber").

## Plano de testes (TDD)
1. Go `internal/ledger`:
   - `CreateIncome` (única, fixa, parcelada; nenhuma transação; categoria travada);
   - `EditIncome` (só esta numa fantasma; esta e as próximas com split; a trava do modelo de receita);
   - `DeleteIncome` (só esta; esta e todas as próximas leva todas; nenhum estorno);
   - `Month` com as receitas do aceite;
   - a despesa continua igual (os testes da 07–09 seguem verdes);
   - o fake ganha versões por tipo.
2. Go `internal/expense`:
   - `Month` (200, `invalid_month`);
   - `CreateIncome`, `EditIncome` e `DeleteIncome`: sucesso e o mapa de erros;
   - router: as quatro rotas com e sem sessão.
3. Front `src/api`: `lerMes`, `lancarReceita`, `editarReceita`, `excluirReceita`.
4. Front `FormDespesa`: os textos de receita, a chamada à API de receita e a lixeira na edição. Depois `ExcluirLancamento`: as opções de receita, sem nota.
5. Front `telas/home`: `ResumoMes` (números, sobra negativa, erro, abrir a folha), `Receitas` (subtítulo, linhas, quadro, vazio, nova, editar, excluir), `Home` (recarga do card depois de uma ação na lista) e `Casca` ("+" → Receita).

## Verificação em dev
- CI verde (test + deploy).
- Sem cookie: `GET /api/month?month=2026-12`, `POST /api/incomes`, `PUT /api/incomes` e `POST /api/incomes/delete` → `401`; `/api/health` e `/` → `200`.
- O bundle tem "Nova receita" e "Referência da renda do mês".
- O `BALANCE` de dev é o mesmo antes e depois.
- No celular, o dono:
  - confere o card;
  - abre a folha "A receber";
  - lança uma receita e vê o A receber subir;
  - edita o Salário só esta e esta e as próximas;
  - exclui a receita lançada;
  - confere que o saldo não mudou.

## Resultado (2026-12-17)
- Prévia local com a API simulada (390 px):
  - card de UserA: A pagar R$ 3.365,90 · A receber R$ 6.500,00 · Sobra R$ 3.134,10 (`Main.png`);
  - folha "A receber" igual à `Receitas.png`;
  - "Editar receita" com o x à esquerda, a lixeira à direita e o valor em verde;
  - excluir o Salário "só esta" fecha o diálogo e o formulário e recarrega a folha e o card (sobra negativa em vermelho com "−");
  - "Nova receita" pela folha; o voltar fecha só a folha de cima; ao fechar tudo, nenhuma entrada sobra no histórico.
- CI `80cda39` verde (test + deploy).
- Sem cookie: `GET /api/month?month=2026-12`, `POST /api/incomes`, `PUT /api/incomes` e `POST /api/incomes/delete` → `401`; `/api/health` e `/` → `200`.
- O bundle de dev (`assets/index-BTqZsj2k.js`) tem "Nova receita", "Referência da renda do mês" e "Não deu para carregar as receitas".
- `BALANCE` de dev = 378156, o mesmo de antes da feature.
- **Falta o dono**: o roteiro de Verificação em dev no celular.

### Revisão (code-reviewer)
Sem violação de regra: receita nunca grava transação, as ações de despesa ficam em `KindExpense`, as rotas estão atrás da sessão, o front só soma. Corrigido:
- **(alta)** a lixeira e o x do "Editar receita" não respondiam ao toque: a regra de centralizar o título da folha alta pegava também a `div` das ações (`pointer-events: none`). Achado também na prévia; o seletor exclui `.folha-acoes`;
- **(média)** teste de que separar, pagar, desfazer, editar e excluir despesa nunca acham uma receita (registrada ou fantasma), sem gravar nada;
- **(média)** teste de que o "+" → Receita recarrega o card;
- **(baixa)** a recarga que falha com a folha aberta agora avisa na folha ("Não deu para carregar as receitas.", com "Tentar de novo"), em vez de mostrar números velhos em silêncio;
- **(baixa)** o "Editar receita" recebe o `today` de verdade;
- **(baixa)** testes de editar receita: a categoria travada, a parcelada "esta e as próximas" e a registrada seguinte repontada para o modelo novo.

Aceito e registrado: o foco cai no `body` depois de excluir pelo "Editar receita", como no Detalhe (`docs/ui.md`, Armadilhas).

## Perguntas em aberto
Textos não desenhados, que sigo como recomendação salvo pedido do dono:
- "Nova receita", "Editar receita", "Salvar receita";
- "Receita · Única", "Receita · Fixa" (da captura) e "Receita · Parcela 3/10";
- "Nenhuma receita em dezembro.", "Não deu para carregar o resumo." e "Não deu para carregar as receitas.";
- os subtítulos do excluir: "Receita fixa · R$ 6.500,00 todo dia 5." e "Receita única · R$ x.";
- inventados na implementação: "Responsável · quem recebe", "Dê um nome para a receita.", "Valor da receita" (subtítulo da calculadora), "Essa receita mudou…" / "Essa receita não existe mais." (os erros da despesa com "receita").

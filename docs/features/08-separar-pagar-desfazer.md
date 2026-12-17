# 08 · Separar, pagar e desfazer

> Status: feita · Roteiro: [`docs/roadmap.md`](../roadmap.md)

## Objetivo
Na Home, separar o dinheiro de uma conta (é o pagamento de fato), pagar o que foi separado e desfazer um passo por vez, vendo antes o efeito no saldo. O toque na linha abre o **Detalhe** da despesa, com o passo a passo do ciclo.

## Escopo
- `POST /api/expenses/reserve`, `/pay` e `/undo`, sobre o `ledger.Reserve`/`Pay`/`Undo` que já existem (a regra e a gravação vêm testadas desde a 02).
- `GET /api/balance`, para a prévia do saldo nas folhas.
- O `expense` da API ganha `reservation`, `payment` e `created_at`.
- A despesa passa a gravar `created_at` a partir desta feature (decisão do dono, 2026-12-17).
- Na linha de despesa da Home:
  - a pílula **Separar** ou **Pagar**;
  - o toque no resto da linha abre o **Detalhe**.
- As folhas **Separar**, **Pagar** e **Detalhe**. A Calculadora da 07 abre empilhada sobre o campo de valor.

## Fora do escopo
- Os botões editar e excluir do Detalhe e os diálogos de alcance (09).
- A pílula de saldo no topo e o rodapé Separado / Esperando / Pago até agora (12). O `GET /api/balance` fica pronto para ela.
- Separar e pagar as despesas da outra pessoa pela home dela (12). A API já aceita: qualquer um dos dois pode separar e pagar qualquer despesa.
- O toast "Refazer" (decisão do dono: o Detalhe continua aberto e mostra o "Desfazer").
- A lista das pagas (13, Gestão). Na Home, a paga sai da lista; o "Desfazer pagamento" fica no Detalhe enquanto ele está aberto.
- O campo "é estimativa" na despesa (decisão do dono: a dica é a mesma para todas).

## Referências
- Regras (`CLAUDE.md`, `docs/produto/luna.md`):
  - separar é o pagamento de fato e guarda quem separou;
  - uma separação por despesa;
  - pagar só a partir de separada, sem guardar quem pagou;
  - pessoa efetiva;
  - estado derivado;
  - transações imutáveis com estorno;
  - saldo na mesma `TransactWriteItems`;
  - fantasma gravada só quando separada ou paga.
  - ADR 0001 e ADR 0004.
- Handoff:
  - `04-telas.md` (Detalhe da despesa, Separar);
  - `05-fluxos.md` (Separar, Pagar, Desfazer);
  - `03-design-system.md` (Pílula, Folha, Campo de valor);
  - `07-aceite.md` (Regras: separar a Luz, pagar a Internet, Gás, desfazer; Home de UserB: "UserA consegue separar e pagar as despesas de UserB");
  - capturas `Separar.png`, `Detalhe.png` e `Main.png`.

## Regras
- **Separar** (pendente → separada):
  - só a partir de pendente (`409 not_pending`);
  - valor editável, sugerido = o valor da despesa;
  - "quem separa" é um dos dois `user_id` (`400 invalid_user`), pré-selecionado quem está logado; pode ser o outro;
  - a pessoa efetiva passa a ser quem separou, e a linha muda de home se for outra pessoa;
  - uma fantasma é gravada na mesma escrita com o ID `occ#<recurring>#<data>` (já é assim no `ledger.act`). A resposta traz o ID novo.
- **Pagar** (separada → paga):
  - só a partir de separada (`409 not_reserved`);
  - valor editável, sugerido = o valor separado;
  - pode ser maior que o separado: o resíduo fica negativo;
  - não guarda quem pagou.
- **Desfazer** volta um passo, por estorno com sinal inverso apontando para a original:
  - paga → separada: o saldo sobe o valor pago;
  - separada → pendente: o saldo desce o valor separado e a pessoa efetiva volta a ser o responsável;
  - pendente não tem desfazer (`409 nothing_to_undo`).
- **Valor** de 1 a 1.000.000.000 centavos (`400 invalid_amount`), o mesmo teto da 07. O `domain.Reserve`/`Pay` passa a conferir o teto.
- **Concorrência**: a despesa é gravada com a versão lida e o estorno tem ID `rev#<original>`. Duas ações ao mesmo tempo dão `409 conflict` (já testado no ledger).
- **Saldo**: a transação e o item `BALANCE` vão na mesma `TransactWriteItems` (o `store.Commit` já faz).
- A **prévia** do saldo é só soma na borda (saldo atual ± valor digitado); o saldo vem pronto da API.

## Contrato da API (tudo atrás de sessão)
| Método e rota | Entrada | Saída | Erros |
|---|---|---|---|
| `POST /api/expenses/reserve` | `{id, amount, user_id}` | `200 {expense}` | `400 invalid_amount`, `400 invalid_user`, `400 invalid_body`, `404 not_found`, `409 not_pending`, `409 conflict`, `415`, `401` |
| `POST /api/expenses/pay` | `{id, amount}` | `200 {expense}` | `400 invalid_amount`, `400 invalid_body`, `404 not_found`, `409 not_reserved`, `409 conflict`, `415`, `401` |
| `POST /api/expenses/undo` | `{id}` | `200 {expense}` | `400 invalid_body`, `404 not_found`, `409 nothing_to_undo`, `409 conflict`, `415`, `401` |
| `GET /api/balance` | | `200 {balance}` (centavos, o saldo materializado) | `401` |

- O `id` pode ser de fantasma (`<recurring_id>@AAAA-MM-DD`, como a lista devolve).
- O `id` vai **no corpo**, não na URL (mudança na implementação, 2026-12-17). O de uma fixa já gravada tem `#` (`occ#streaming@2026-12-18`), e não há garantia de que o API Gateway entregue o `%23` sem decodificar: o `#` cortaria o caminho e a ação daria 404.
- O `expense` (o mesmo da lista da 07) ganha:
  - `reservation`: `{user_id, amount, date}` ou ausente;
  - `payment`: `{amount, date}` ou ausente;
  - `created_at`: `AAAA-MM-DD` ou ausente.
- O `status` pode vir `paid` na resposta das ações (a lista da Home nunca traz pagas).

## Dados
- **`created_at`** (`AAAA-MM-DD`, em São Paulo) no item da despesa (`EXPENSE`), com `omitempty`:
  - gravado na única e em cada parcela lançada a partir desta feature;
  - não gravado no modelo da fixa (`RECURRING#EXPENSE`) nem na ocorrência gravada ao separar uma fantasma;
  - as despesas do seed ficam sem, e o golden do seed não muda.
- Nenhuma partição nova. As ações gravam o que o `ledger.act` já grava: a despesa (trava de versão, ou criação da ocorrência), a transação (`reservation`, `payment` ou `reversal`) e o `BALANCE`.

## Front
- **Linha de despesa** (`Main.png`):
  - à direita, o valor efetivo e, embaixo, a pílula:
    - **Separar**, contorno claro, na pendente;
    - **Pagar**, azul preenchida, na separada;
  - o resto da linha é um botão que abre o Detalhe. São dois botões irmãos (nunca um dentro do outro), cada um com ≥ 44 px.
- **Folha Separar** (`Separar.png`):
  - título "Separar dinheiro", subtítulo "Luz · vence 10/12", com " · atrasada" no fim quando a despesa está atrasada;
  - **Quanto separar**: campo grande com o valor e o lápis. O toque abre a Calculadora empilhada (subtítulo "Quanto separar");
  - dica "Sugerido: o valor da despesa. Ajuste se a conta veio diferente.";
  - **Quem está separando**: os dois avatares como rádio ("UserA · você"), com quem está logado marcado;
  - **prévia**: lua · "Saldo" · ~~R$ 837,40~~ → R$ 1.047,40;
  - nota (ícone info) "Separar é o pagamento de fato: a despesa passa a contar para quem separou.";
  - **Cancelar** | **Separar R$ 210,00**.
- **Folha Pagar** (não desenhada; o handoff manda seguir o padrão da Separar, sem a pessoa):
  - título "Pagar conta", subtítulo igual ao da Separar;
  - **Quanto pagar**, sugerido = o separado, com a dica "Sugerido: o valor separado. Pode ser mais ou menos que isso.";
  - prévia do saldo (pode ficar negativa, em laranja);
  - **Cancelar** | **Pagar R$ 120,00** (azul).
- **Detalhe** (`Detalhe.png`):
  - ladrilho da categoria com o selo da pessoa efetiva, o nome (" · 3/10" na parcela) e "Contas da casa · única" (fixa / parcelada);
  - valor efetivo grande e, se atrasada, o chip laranja "Venceu em 14/12";
  - chips **Responsável: UserB** e **Conta para: UserA** (este destacado na cor da pessoa efetiva);
  - **passo a passo** com os marcadores de estado:
    - **Pendente**: "Criada em 01/12 com UserB como responsável." (sem `created_at`: "UserB é responsável.");
    - **Pagamento pendente**:
      - feito: "UserA separou R$ 130,00 em 13/12. Separar é o pagamento de fato.";
      - por fazer: "Separe o dinheiro na conta conjunta. Separar é o pagamento de fato.";
    - **Paga**:
      - por fazer: "Registre quando a conta for quitada. Ela sai da lista.";
      - feito: "Paga com R$ 120,00 em 16/12.";
  - o botão do próximo passo:
    - "Separar R$ 210,00" na pendente, que abre a folha Separar empilhada;
    - "Pagar R$ 130,00" (azul) na separada, que abre a Pagar;
    - nenhum na paga;
  - **Desfazer**, botão fantasma com a nota do efeito:
    - na separada: **Desfazer separação** e "Volta para Pendente e tira R$ 130,00 do saldo.";
    - na paga: **Desfazer pagamento** e "Volta para Separada e devolve R$ 120,00 ao saldo.";
    - na pendente: nenhum;
  - depois de separar, pagar ou desfazer, o Detalhe continua aberto com a despesa que a API devolveu, e a lista da Home recarrega por trás.
- **Pela pílula**: a folha abre direto. Ao confirmar, ela fecha e a lista recarrega.
- **Erros**, inline na folha:
  - "Digite o valor.";
  - "Essa despesa mudou enquanto você olhava. Feche e abra de novo." (409);
  - "Essa despesa não existe mais." (404);
  - "Não deu para separar. Tente de novo." / "Não deu para pagar. Tente de novo." / "Não deu para desfazer. Tente de novo.".
  - Sem o saldo (falha no `GET /api/balance`), a prévia some e a ação continua possível.

## Critérios de aceite
- [x] Domínio: separar ou pagar acima de R$ 10.000.000,00 → `ErrInvalidAmount`; `PlanExpense` grava o `today` em `created_at` na única e nas parcelas, e não no modelo da fixa.
- [x] Ledger, sobre o seed (hoje = 16/12/2026):
  - separar a Luz por R$ 210,00 leva o saldo de R$ 837,40 a R$ 1.047,40;
  - desfazer volta a R$ 837,40;
  - pagar a Internet por R$ 115,00 (separada por R$ 120,00) deixa R$ 5,00 de sobra;
  - pagar mais que o separado é aceito;
  - desfazer: paga → separada → pendente, e pendente dá `ErrNothingToUndo`;
  - separar com `user_id` fora dos dois → erro e nada gravado.
- [x] O Gás (responsável UserB, separado por UserA) pode ser pago com a sessão de UserA.
- [x] HTTP:
  - as três ações devolvem `200 {expense}` com `status`, `effective_user_id`, `reservation` e `payment` certos;
  - separar uma fantasma devolve o `id` `occ#...`;
  - cada erro do contrato sai com o código e o `error` certos;
  - `GET /api/balance` devolve o saldo;
  - sem sessão, as quatro rotas → 401.
- [x] A lista e as ações trazem `created_at` quando a despesa tem.
- [x] Front:
  - a linha mostra **Separar** na pendente e **Pagar** na separada;
  - separar pela pílula manda `{amount, user_id}`, fecha a folha e recarrega a lista;
  - a prévia do Separar: R$ 837,40 → R$ 1.047,40 para a Luz;
  - trocar "quem separa" manda o outro `user_id`;
  - o campo de valor abre a Calculadora e o "Usar" preenche;
  - Pagar sugere o separado e aceita mais;
  - o Detalhe mostra o passo a passo, os chips e o botão certo em cada estado;
  - "Desfazer separação" volta a pendente com o Detalhe aberto;
  - os erros aparecem na folha.
- [x] `make test lint` e os testes, check, lint e build do front verdes.

## Plano de testes (TDD)
1. Go `internal/domain`:
   - `actions_test.go`: o teto em `Reserve` e `Pay`;
   - `newexpense_test.go`: `PlanExpense(in, today, newID)` com `CreatedAt`.
2. Go `internal/store/codec_test.go`: `created_at` vai e volta, e fica ausente quando zero (o golden não muda).
3. Go `internal/ledger/ledger_test.go`:
   - os números de aceite no fake;
   - `ErrInvalidUser`;
   - `Balance`;
   - `CreateExpense` gravando o `created_at` de hoje.
4. Go `internal/expense/handler_test.go`: `Reserve`, `Pay`, `Undo` e `Balance` (códigos, corpos, mapa de erros); os campos novos no JSON.
5. Go `internal/httpapi/router_test.go`: as quatro rotas atrás da sessão.
6. Front:
   - `api/despesas.test.ts`: `separar`, `pagar`, `desfazer` e `saldo`;
   - `componentes/LinhaDespesa` (via `ContasAPagar.test.tsx`): pílula e corpo tocável;
   - `telas/despesa/Separar.test.tsx`, `Pagar.test.tsx` e `Detalhe.test.tsx`;
   - o fluxo pílula Separar → confirmar → a lista recarrega, e Detalhe → Desfazer, ficou no `ContasAPagar.test.tsx` (a `ContasAPagar` é quem controla as folhas), não no `App.test.tsx`.

## Verificação em dev
- Depois do push e do CI verde, sem cookie, as quatro rotas → 401.
- No celular, o dono:
  - separa a Luz pela pílula (a prévia mostra o saldo subir);
  - abre o Detalhe e desfaz;
  - separa e paga outra conta pelo Detalhe, e desfaz o pagamento.
- `aws dynamodb get-item` do `BALANCE` confere que o saldo voltou ao valor de antes.

### Resultado (2026-12-17)
- CI `5e1a9ef` verde (test + deploy).
- Sem cookie: `POST /api/expenses/reserve`, `/pay`, `/undo` e `GET /api/balance` → 401; `/api/health` e `/` → 200.
- O bundle de dev (`assets/index-CV3A10cZ.js`) tem "Separar dinheiro", "Pagar conta", "Quem está separando" e "Desfazer separação".
- `BALANCE` de dev = 83740 (R$ 837,40, o do seed): ninguém agiu ainda.
- Prévia local com a API simulada (Chrome, 375 px):
  - pílula Separar na Luz: prévia R$ 837,40 → R$ 1.047,40, calculadora empilhada e o voltar fechando só ela;
  - depois de confirmar, a Luz vira "Separada" com Pagar;
  - no Detalhe: pagar (a Luz sai da lista por trás, o Detalhe fica com "Desfazer pagamento"), desfazer e o voltar fechando o Detalhe sem sair do app;
  - Streaming (fixa): separar grava `occ#…`, e o desfazer pelo Detalhe usa o ID novo.
- **Falta o dono**: o roteiro de Verificação em dev no celular e o `get-item` do `BALANCE` voltando a 83740.

### Revisão (code-reviewer)
Sem regra violada. Corrigido:
- 409/404 numa folha agora recarrega a lista (antes, "feche e abra de novo" reabria a despesa velha);
- agir pelo ID de fantasma que o outro já gravou acha a ocorrência gravada e responde com o estado dela (`409 not_pending`), não "não existe mais";
- Cancelar fica desabilitado enquanto envia, e a resposta atrasada de uma folha não fecha outra aberta no meio;
- depois de agir pelo Detalhe, o foco vai para o passo a passo (o botão tocado some);
- o Detalhe guarda a categoria de quando abriu (uma recarga que falha não a apaga);
- o front não repete mais o "paga não atrasa" (vem pronto no `overdue`);
- nome longo corta com reticências em vez de alargar a folha.

Aceito:
- a lista antiga continua tocável durante a recarga (um 2º toque dá 409 e recarrega);
- o stub do handler usa o domínio para montar as respostas (o critério do `occ#` vale de verdade no `ledger_test.go`).

## Perguntas em aberto (seguindo a recomendação; o dono pode trocar os textos)
- Textos não desenhados:
  - a folha Pagar inteira: "Pagar conta", "Quanto pagar", "Sugerido: o valor separado. Pode ser mais ou menos que isso.";
  - no Detalhe:
    - "Separe o dinheiro na conta conjunta. Separar é o pagamento de fato.";
    - "Paga com R$ x em dd/mm.";
    - "UserB é responsável." (sem `created_at`);
    - "Desfazer pagamento" com "Volta para Separada e devolve R$ x ao saldo.";
  - os erros listados em Front.
- Dica do Separar: a mesma para todas as despesas, porque não há campo de estimativa (decisão do dono).
- O subtítulo das folhas segue a captura: "Luz · vence 10/12 · atrasada". O "vence" fica mesmo quando a data já passou, como na captura; a palavra "atrasada" marca o atraso.

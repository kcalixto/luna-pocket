# 11 · Saque e restituição

> Status: feita · Roteiro: [`docs/roadmap.md`](../roadmap.md)

> **Ajuste posterior (2026-12-18):** o saque ganhou **Nome** obrigatório, com a descrição opcional, como a despesa e a receita. O dono pediu na abertura da 12; o detalhe está em [`12-home.md`](12-home.md) (Parte 0). Onde esta spec fala em "descrição" do saque como o nome na lista, leia "nome".

## Objetivo
Lançar um saque (tirar dinheiro do separado por um tempo), vê-lo na lista da Home até ser devolvido e restituir aos poucos ou de uma vez. Quem fez o saque também edita, exclui e desfaz a última restituição.

## Escopo
- Formulário de saque pelo "+" → Saque: "Novo saque" com valor (calculadora), data, descrição, categoria, responsável e a prévia do saldo.
- A linha do saque na lista "Contas a pagar" da Home (`Main.png`), depois das despesas.
- A folha "Restituir saque" (`Restituir.png`), aberta pela pílula "Restituir".
- "Editar saque" (toque na linha), com a lixeira no cabeçalho e "Desfazer última restituição".
- Excluir saque.
- API:
  - `POST /api/withdrawals`, `PUT /api/withdrawals`;
  - `POST /api/withdrawals/delete`, `POST /api/withdrawals/repay`, `POST /api/withdrawals/undo`;
  - `withdrawals` no `GET /api/month`.

## Fora do escopo
- A vista "Só leitura" do saque da outra pessoa: vem com a home da outra pessoa (12) e a Gestão (13). Na 11, a Home só lista os saques de quem está logado; a recusa da API já vale.
- Pílula de saldo e composição na tela (12 e 13). Gráfico de saques (14).
- O chip "R$ 25,00" da captura (decisão do dono: só "Tudo").

## Decisões do dono (2026-12-18)
- Editar e excluir saque entram na 11:
  - tocar no saque abre "Editar saque", com a lixeira no cabeçalho;
  - o valor nunca fica abaixo do já devolvido;
  - excluir estorna o saque e as restituições.
- Uma restituição errada tem desfazer: "Desfazer última restituição", no "Editar saque".
- A folha Restituir tem um chip só: "Tudo · R$ x".
- O formulário de saque mostra a prévia do saldo, como o Separar.

## Referências
- Regras:
  - `docs/produto/luna.md` ("Saque": campos, pendente → restituído, nunca atrasa, só o responsável restitui, sem troca de responsável, restituição parcial; "Transações imutáveis": o saque é um objeto e cada restituição é uma transação nova);
  - `CLAUDE.md` ("Saque": a API recusa o saque da outra pessoa; saldo = … − Σ saques + Σ restituições).
- Handoff:
  - `04-telas.md` (Main: os saques pendentes depois das despesas; NovoLancamento; o formulário de saque não desenhado; Restituir saque);
  - `05-fluxos.md` (Restituir saque; Lançar);
  - `02-dados.md` (Saque: devolvido, falta; composição);
  - `06-decisoes.md` (D3: saques pendentes de meses anteriores aparecem no mês atual);
  - `07-aceite.md` (Regras: restituir R$ 25,00 da Farmácia, nunca atrasa, some com falta = 0; Home de UserA: a lista com o saque Farmácia);
  - capturas `Main.png`, `Restituir.png` e `HomeOutro.png` (só para a 12).

## Regras
- **Campos:**
  - data;
  - descrição, obrigatória de 1 a 60 caracteres (é o nome na lista);
  - categoria viva;
  - valor de 1 centavo a `MaxAmount`;
  - responsável: um dos dois, vem com quem está logado, pode ser trocado só ao lançar.
- **Lançar** grava, numa `Commit`, o saque (versão 0), a transação `withdrawal` (−valor), o saldo e a categoria travada. O saldo pode ficar negativo.
- **Nunca atrasa.** Aparece na Home do responsável enquanto falta > 0, inclusive nos meses seguintes ao da data (D3, já no `BillsToPay`). Some quando falta = 0.
- **Só o responsável** restitui, edita, exclui e desfaz. Para o outro, a API responde `403 not_responsible`, e nada é gravado.
- **Restituir:**
  - o valor é > 0 e ≤ falta (`Repay`);
  - grava a transação `repayment` (+) e o saldo, e regrava o saque na versão lida (trava otimista);
  - o ID é `rep#<saque>#<n>`, com n = restituições já lançadas para o saque + 1 (contando as desfeitas): duas restituições simultâneas conflitam (`409`) em vez de passar do que falta.
- **Desfazer a última restituição:**
  - estorno `rev#<restituição>` da mais recente ainda ativa, com o saque regravado na versão lida;
  - "mais recente" = maior data e, no mesmo dia, maior `n`;
  - sem restituição ativa → `409 nothing_to_undo`, como no desfazer da despesa.
- **Editar:**
  - muda data, descrição, categoria e valor; o responsável fica travado;
  - valor abaixo do devolvido → `400 below_repaid`;
  - valor mudou: estorno `rev#<transação do saque>` + uma transação `withdrawal` nova com o valor novo; o saldo anda só a diferença;
  - sem mudar o valor, nenhuma transação;
  - a categoria vai travada, como ao lançar.
- **Excluir:**
  - grava `deleted: true` no saque, mais os estornos da transação do saque e das restituições ativas, com o saldo;
  - o saldo sobe o que faltava (valor − devolvido);
  - o saque excluído não aparece em lista nem no `/api/month`;
  - continua no mover categoria, mas deixa de contar no "N lançamentos" que bloqueia excluir a categoria.
- **Receita e despesa não mudam.** O A pagar do card não inclui saque.

### Números de aceite (seed; hoje 16/12/2026; saldo R$ 837,40)
- **Lista de UserA:** Luz, Gás, Sofá · 3/10, Streaming, Internet e o saque Farmácia ("R$ 150,00 de R$ 200,00 devolvidos", falta R$ 50,00), com "Contas a pagar · 6". O A pagar continua R$ 3.365,90.
- **Restituir R$ 25,00 da Farmácia:** falta R$ 25,00, saldo R$ 862,40. R$ 60,00 é recusado (`exceeds_remaining`).
- **Restituir "Tudo · R$ 50,00":** saldo R$ 887,40, e a Farmácia sai da lista ("· 5").
- **Desfazer a última depois dos R$ 25,00:** falta R$ 50,00, saldo R$ 837,40.
- **Lançar um saque de R$ 200,00 para UserA:** saldo R$ 637,40, e a prévia mostra R$ 837,40 → R$ 637,40. Os saques a restituir (composição) vão de R$ 350,00 a R$ 550,00.
- **Editar o valor da Farmácia:**
  - para R$ 300,00: falta R$ 150,00, saldo R$ 737,40;
  - para R$ 100,00: recusado (devolvido R$ 150,00).
- **Excluir a Farmácia:** saldo R$ 887,40; a categoria Saúde perde 1 lançamento.
- **Saque de UserB:** UserA restituir, editar, excluir ou desfazer o "Presente da mãe" → `403`.

## Contrato da API (tudo atrás de sessão; o `id` no corpo)
| Método e rota | Entrada | Saída | Erros |
|---|---|---|---|
| `POST /api/withdrawals` | `{date, description, category_id, amount, responsible_user_id}` | `201 {withdrawal}` | `400` `invalid_amount`, `invalid_date`, `invalid_description`, `invalid_category`, `invalid_responsible` |
| `PUT /api/withdrawals` | `{id, date, description, category_id, amount}` | `200 {withdrawal}` | os `400` de cima, `400 below_repaid`, `403`, `404`, `409` |
| `POST /api/withdrawals/delete` | `{id}` | `204` | `403`, `404`, `409` |
| `POST /api/withdrawals/repay` | `{id, amount}` | `200 {withdrawal}` | `400 invalid_amount`, `400 exceeds_remaining`, `403`, `404`, `409` |
| `POST /api/withdrawals/undo` | `{id}` | `200 {withdrawal}` | `409 nothing_to_undo`, `403`, `404`, `409` |
| `GET /api/month?month=` | — | ganha `withdrawals: [withdrawal]` (os com data no mês, sem os excluídos) | — |

- `withdrawal` = `{id, date, description, category_id, amount, responsible_user_id, repaid, remaining, repayments: [{amount, date}]}`.
- `repayments` são as ativas, da mais antiga para a mais recente.
- Todas as rotas respondem `401` sem sessão.

## Dados
- **Saque** (`pk WITHDRAWAL`): ganha `deleted` (bool, só gravado quando `true`). O `seed-data.json` não muda.
- **Transações** (`pk TX`):
  - `withdrawal` (−) ao lançar e ao mudar o valor;
  - `repayment` (+) com ID `rep#<saque>#<n>`;
  - `reversal` com ID `rev#<original>` ao desfazer, ao mudar o valor e ao excluir.
- **Saldo:** toda escrita com transação atualiza o `BALANCE` na mesma `TransactWriteItems`.

## Front
- **Contas a pagar (Home):**
  - a `ContasAPagar` passa a mostrar os saques que o `/api/bills` já devolve; a contagem "· N" os inclui;
  - a linha do saque (`LinhaSaque`, `Main.png`):
    - ladrilho da categoria com borda tracejada e o avatar do responsável;
    - a etiqueta "SAQUE" e a descrição;
    - a barra de progresso e "R$ 150,00 de R$ 200,00 devolvidos";
    - "FALTA" e o valor em verde-água;
    - a pílula "Restituir" (contorno verde-água);
  - o corpo da linha abre "Editar saque"; a pílula abre "Restituir saque".
- **Restituir saque** (`Restituir.png`):
  - título e subtítulo "Farmácia · Saúde · 02/12";
  - o quadro Devolvido "R$ 150,00 de R$ 200,00", com a barra e "Falta R$ 50,00";
  - "Quanto devolver agora", sugerido = o que falta (o lápis abre a calculadora), com a dica "Sugerido: o que falta. Pode devolver só uma parte.";
  - o chip "Tudo · R$ 50,00";
  - a prévia do saldo;
  - Cancelar | **Restituir R$ x**.
  - Reaproveita as peças do Separar e do Pagar (`CampoValor`, `PreviaSaldo` e as classes do `folha-valor`). O `FolhaValor` em si ficou de fora: ele recebe uma `DespesaConta` e só conhece Separar/Pagar, e generalizá-lo para o saque mexeria nas duas folhas sem ganho para o usuário.
- **Novo e Editar saque** (`FormSaque`, não desenhado, no padrão do `FormDespesa`):
  - o bloco do valor com a calculadora, data, descrição, categoria (`EscolherCategoria`) e responsável (`OpcoesPessoa`, travado na edição);
  - a prévia do saldo (−valor ao lançar; −diferença na edição, só quando o valor muda);
  - **Salvar saque** no Novo; **Salvar alterações** no Editar (como no `FormDespesa`).
  - Na edição: x à esquerda, lixeira à direita e, havendo restituição, o botão "Desfazer última restituição · R$ 25,00 em 18/12" com a nota "Tira R$ 25,00 do saldo.". Depois de desfazer, o formulário continua aberto com o saque que a API devolveu.
- **Excluir saque:** diálogo `Folha centro`:
  - "Excluir “Farmácia”?";
  - a nota "Devolve R$ 50,00 ao saldo.";
  - Cancelar | Excluir (perigo).
- **Casca:** "+" → Saque abre o "Novo saque". Salvar recarrega a Home pelo mesmo `versao` da despesa e da receita.
- **Erros:**
  - os do formulário vão para o campo;
  - conflito: "Esse saque mudou…";
  - saque sumiu: "Esse saque não existe mais.";
  - `403`: "Só quem fez o saque pode mexer nele.".

## Critérios de aceite
- [x] Lista de UserA com o saque Farmácia por último, "R$ 150,00 de R$ 200,00 devolvidos", falta R$ 50,00, "Contas a pagar · 6"; o A pagar continua R$ 3.365,90.
- [x] Restituir R$ 25,00 da Farmácia: falta R$ 25,00 e saldo R$ 862,40; R$ 60,00 → `exceeds_remaining`.
- [x] Restituir tudo (R$ 50,00): saldo R$ 887,40 e a Farmácia sai da lista.
- [x] Desfazer a última depois dos R$ 25,00: falta R$ 50,00 e saldo R$ 837,40; sem restituição ativa → `nothing_to_undo`.
- [x] Duas restituições simultâneas da mesma Farmácia: uma passa e a outra dá `409`.
- [x] Lançar R$ 200,00 para UserA: saldo R$ 637,40; saques a restituir R$ 550,00; a prévia mostra R$ 837,40 → R$ 637,40.
- [x] Editar a Farmácia para R$ 300,00: falta R$ 150,00, saldo R$ 737,40; para R$ 100,00 → `below_repaid`; mudar só a descrição não grava transação.
- [x] Excluir a Farmácia: saldo R$ 887,40; some da lista e do `/api/month`; a Saúde perde 1 lançamento.
- [x] UserA em qualquer ação no "Presente da mãe" → `403 not_responsible`, nada gravado.
- [x] Saque pendente de novembro aparece na lista de dezembro (mês atual) e não na de janeiro.
- [x] Rotas sem sessão → `401`; categoria excluída → `400 invalid_category`.
- [x] "+" → Saque abre "Novo saque"; salvar recarrega a Home.
- [x] O voltar fecha só a folha de cima (Restituir sobre a Home; o diálogo de excluir sobre o "Editar saque").

## Plano de testes (TDD)
1. **Go `internal/domain`:**
   - `ViewWithdrawal` com `Repayments` em ordem e o `n` do próximo ID;
   - `UndoRepayment` (a última ativa; nada a desfazer);
   - `PlanEditWithdrawal` (abaixo do devolvido; valor igual sem transação; valor novo com estorno + saque);
   - `PlanDeleteWithdrawal` (estornos do saque e das restituições ativas);
   - `Usage` sem os excluídos.
2. **Go `internal/store`:** o codec com e sem `deleted`; o golden continua igual.
3. **Go `internal/ledger`:**
   - `CreateWithdrawal`, `Repay`, `UndoRepayment`, `EditWithdrawal` e `DeleteWithdrawal`, com os números de aceite e o saldo;
   - a recusa do não-responsável;
   - a corrida de duas restituições (com o `gate` do fake);
   - `Month` e `Bills` sem os excluídos.
4. **Go `internal/expense` e `httpapi`:** as cinco rotas (sucesso e o mapa de erros, `403` incluso), `withdrawals` no `/api/month` e o `401` no router.
5. **Front `src/api/saques.ts`:** lançar, editar, excluir, restituir e desfazer.
6. **Front:**
   - `LinhaSaque` e `ContasAPagar` (a linha, a contagem, abrir Restituir e Editar);
   - `Restituir` (sugerido, chip, recusa acima do que falta, saldo);
   - `FormSaque` (novo, edição, travas, prévia, desfazer, excluir);
   - `Casca` ("+" → Saque).

## Verificação em dev
- CI verde (test + deploy).
- Sem cookie, as cinco rotas novas → `401`; `/api/health` e `/` → `200`.
- O bundle tem "Restituir saque" e "Novo saque".
- O `BALANCE` de dev é o mesmo antes e depois do deploy.
- No celular, o dono:
  - lança um saque e vê o saldo cair na prévia;
  - restitui uma parte;
  - desfaz;
  - restitui tudo e vê o saque sumir;
  - edita o valor de outro saque e depois o exclui.

## Limites conhecidos
- Um saque restituído por inteiro sai da Home: só dá para desfazer a restituição final quando uma lista o mostrar (Gestão, 13). Anotado no roadmap.

## Resultado (2026-12-18)
- Prévia local com a API simulada (390 px):
  - a lista de UserA com a Farmácia por último, igual à `Main.png`;
  - a folha Restituir igual à `Restituir.png` (R$ 837,40 → R$ 887,40);
  - restituir uma parte atualiza a linha ("R$ 165,00 de R$ 200,00", falta R$ 35,00);
  - o "Editar saque" com o responsável travado; desfazer a última restituição deixa o formulário aberto e oferece a anterior;
  - excluir pela lixeira tira o saque da lista; o voltar fecha só o diálogo de cima;
  - "+" → Saque abre o "Novo saque".
- CI `d749600` verde (test + deploy).
- Sem cookie: `POST`/`PUT /api/withdrawals`, `POST /api/withdrawals/delete`, `/repay`, `/undo` e `GET /api/month` → `401`; `/api/health` e `/` → `200`.
- O bundle de dev (`assets/index-C4nLRIzr.js`) tem "Restituir saque", "Novo saque" e "Desfazer última restituição".
- `BALANCE` de dev = 378156, o mesmo de antes da feature.

### Revisão (code-reviewer)
Sem regra de negócio violada nem bug de dinheiro: toda escrita passa pelo `Commit` com o saldo, nada é apagado, os IDs `rep#`/`rev#` são determinísticos, só o responsável age (403 testado), o front só formata o que a API manda. Corrigido:
- **(média)** o tracejado do saque saía na cor da categoria a 20% (o `borderColor` inline do `Ladrilho` ganhava da classe): o `Ladrilho` aceita `borda`, e a linha passa o verde-água do `Main.png` (1,5 px tracejado);
- **(média)** testes do voltar: Restituir sobre a lista e o diálogo de excluir sobre o "Editar saque" fecham só a folha de cima;
- **(média)** a spec dizia que o Restituir usaria o `FolhaValor`; ficou registrado por que não (ver Front);
- **(baixa)** "Salvar alterações" na edição, como na despesa: a spec foi ajustada;
- **(baixa)** o chip "Tudo" ganhou `aria-pressed`.

Aceito e registrado: depois de um `exceeds_remaining` ou `nothing_to_undo`, a folha aberta continua com o saque de quando abriu (a lista de trás recarrega; o aviso pede para fechar e abrir de novo). As corridas "restituir × excluir" e "editar × restituir" são protegidas pela versão do saque e pelos `rev#`, sem teste próprio. Excluir um saque com mais de 97 restituições vivas passaria do limite de 100 itens da transação (irrelevante para dois usuários).

## Perguntas em aberto
Textos não desenhados, que sigo como recomendação salvo pedido do dono:
- "Novo saque", "Editar saque", "Salvar saque" ("Salvar alterações" na edição, como na despesa) e "Dê uma descrição para o saque.";
- "Responsável · quem devolve";
- "Desfazer última restituição · R$ x em dd/mm" e "Tira R$ x do saldo.";
- "Excluir “Farmácia”?" com "Devolve R$ x ao saldo.";
- "Esse saque mudou…", "Esse saque não existe mais." e "Só quem fez o saque pode mexer nele.".

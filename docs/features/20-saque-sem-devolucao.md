# 20 · Saque sem devolução

> Status: em andamento · Roteiro: [`docs/roadmap.md`](../roadmap.md) (rodada 2, respostas 15 a 20; a 16 respondida na rodada 2)

## Objetivo
Sacar o que sobrou das contas pagas ("Sobras de contas pagas") sem precisar devolver: um saque que não entra em "Contas a pagar", não pede restituição e baixa as sobras.

## Escopo

### Regra
- **Saque sem devolução** é um saque com a marca `from_leftovers`, escolhida ao lançar. Depois de lançado, a marca não muda (resposta 19).
- **Limite** (15): o valor vai até as **sobras disponíveis**:
  - disponível = Σ (separado − pago) das despesas pagas, de sempre e dos dois, − Σ valor dos saques sem devolução não excluídos;
  - é o mesmo número da linha "Sobras de contas pagas" da Gestão (16);
  - sem sobras (disponível ≤ 0), não dá para lançar.
- **Editar o valor**: o limite é o disponível mais o valor atual do próprio saque. Data, nome, descrição e categoria editam como no saque normal.
- **Excluir**: estorna a transação do saque, como hoje. O valor volta às sobras.
- **Restituir**: não existe. A API recusa (`400 not_repayable`) e a interface não oferece.
- **Quem pode**: só o responsável edita e exclui, como no saque normal. O da outra pessoa é só leitura (19).
- **Saldo**: a fórmula não muda. O saque sem devolução é uma transação `withdrawal` (−valor), e o saldo cai o valor.
- **Composição do saldo** (Gestão): as três linhas continuam somando o saldo.
  - "Separado, aguardando pagamento" não muda.
  - "Saques a restituir" não conta os sem devolução, que não têm nada a restituir.
  - "Sobras de contas pagas" = sobras − saques sem devolução.
- **Corrida**: os dois podem sacar das sobras ao mesmo tempo e passar o limite juntos. Para impedir:
  - a gravação de um saque sem devolução (criar, ou editar o valor) só passa se o **saldo materializado ainda for o lido antes do cálculo**;
  - qualquer movimento de dinheiro no meio dá `409`, e o formulário mostra o aviso de conflito que já existe;
  - a decisão fica no ADR 0007.

### Backend
- **`domain`**:
  - `Withdrawal.FromLeftovers`;
  - `ViewWithdrawal` com `Remaining = 0` e `Pending = false` no sem devolução, que assim sai sozinho de "Contas a pagar" (D3) e de "Saques a restituir";
  - `Composition` com a regra acima;
  - `AvailableLeftovers`;
  - `PlanWithdrawal` e `PlanEditWithdrawal` recebem o disponível (`ErrExceedsLeftovers`);
  - `Repay` → `ErrNotRepayable`.
- **`store`**:
  - atributo `from_leftovers` (bool, `omitempty`: os saques de antes e o golden não mudam);
  - `Change.ExpectBalance` põe a condição `amount = :b` no `Update` do saldo (`attribute_not_exists(amount) OR amount = :b` quando o lido é 0). Condição falha → `ErrConflict` → `409`.
- **`ledger`**:
  - `CreateWithdrawal` e `EditWithdrawal` leem o saldo, depois carregam e conferem o limite, e mandam o `ExpectBalance`;
  - `Leftovers(ctx)` devolve o disponível;
  - o histórico leva `FromLeftovers` na linha.

### Front
- **Novo saque** (`FormSaque`):
  - um interruptor **"Sacar das sobras · não precisa devolver"**;
  - embaixo, a ajuda **"Até R$ X, o que sobrou das contas pagas."**, com X lido de `GET /api/leftovers` ao abrir;
  - disponível ≤ 0: o interruptor fica desligado e a ajuda vira **"Não há sobras para sacar."**;
  - ligado com valor acima de X: o campo valor mostra **"Acima das sobras: até R$ X."** e o salvar fica bloqueado. É o mesmo texto para o `400 exceeds_leftovers` da API.
- **Editar saque**:
  - o interruptor aparece marcado ou desmarcado e travado, com a nota "Não muda depois de lançado.";
  - no sem devolução, o limite do valor é X + o valor atual;
  - "Desfazer a última restituição" não aparece, porque não há restituição.
- **Gestão**:
  - na seção dos saques, uma linha recolhível **"N sem devolução este mês"** (saques sem devolução com data no mês), com os avatares e o valor somado, igual a "N restituídos este mês". Ela fica depois dos restituídos;
  - "Restituídos este mês" não conta os sem devolução;
  - o título "Saques a restituir · N" conta só os pendentes, como hoje;
  - "Nenhum saque a restituir." só aparece sem pendentes, sem restituídos e sem sem devolução no mês;
  - a linha "Sobras de contas pagas" usa o número que a API manda (já líquido).
- **`LinhaSaque`**: no sem devolução, o selo **"Sem devolução"** no lugar do botão Restituir. Tocar abre o Editar saque, ou o só leitura se for da outra pessoa.
- **Gráficos › Saques**:
  - o filtro Estado ganha **"Sem devolução"**. O anel soma o valor desses saques, com o rótulo `sem devolução · <mês ou período>`;
  - sem filtro, eles entram no total pelo valor. Ficam fora de Pendente e de Restituído;
  - em "Cada saque, dividido", o sem devolução mostra a barra cheia e "Sem devolução" no lugar de "Restituído R$ … · Pendente R$ …".
- **Histórico**:
  - o tipo da linha é "Saque sem devolução";
  - o estorno dela, "Estorno de saque sem devolução";
  - o filtro Tipo "Saque" inclui os dois.
- **Saque só leitura** (o da outra pessoa): "Sem devolução" no lugar das linhas Restituído e Falta, e sem a lista de restituições.

## Fora do escopo
- Trocar um saque normal por sem devolução, ou o contrário.
- Limite por pessoa.
- Proteger as sobras depois do saque: pagar acima do separado, desfazer um pagamento ou excluir uma despesa paga continuam permitidos e podem deixar as sobras negativas, como o saldo pode ficar negativo.

## Referências
- Regras: `CLAUDE.md` (Saque, Saldo, todo movimento é transação imutável). As regras novas entram no `CLAUDE.md` e no `docs/produto/luna.md` ao fechar.
- Handoff: o design não cobre esta feature; segue o visual do `FormSaque`, da `LinhaSaque` e do `Recolhivel`.
- Código: `backend/internal/domain/withdrawal.go`, `domain/balance.go`, `ledger/withdrawal.go`, `store/store.go` (`Commit`), `expense/withdrawal.go`; `frontend/src/telas/saque/FormSaque.tsx`, `componentes/LinhaSaque.tsx`, `telas/gestao/Gestao.tsx`, `telas/graficos/`, `telas/historico/LinhaHistorico.tsx`, `telas/saque/SaqueSoLeitura.tsx`.

## Contrato da API
| Método e rota | Entrada | Saída | Erros |
|---|---|---|---|
| `POST /api/withdrawals` | os campos de hoje + `from_leftovers` (bool, opcional) | `201 {withdrawal}` com `from_leftovers` | os de hoje; `400 exceeds_leftovers`; `409` (o saldo mudou no meio) |
| `PUT /api/withdrawals` | como hoje (`from_leftovers` é ignorado) | `200 {withdrawal}` | os de hoje; `400 exceeds_leftovers`; `409` |
| `POST /api/withdrawals/repay` | como hoje | | os de hoje; `400 not_repayable` no sem devolução |
| `GET /api/leftovers` | | `200 {available}` (centavos; pode ser ≤ 0) | `401` sem sessão |
| `GET /api/month`, `/api/bills`, `/api/history` | | o saque (e o item do histórico) com `from_leftovers` | |

## Dados
- Saque (`WITHDRAWAL`): atributo novo `from_leftovers` (bool), gravado só quando verdadeiro.
- A transação continua a mesma (`withdrawal`, −valor; o estorno `rev#`).
- Item de saldo: na gravação de um sem devolução, o `Update` do saldo leva `ConditionExpression`.

## Critérios de aceite
Seed de dezembro (hoje 16/12/2026): saldo R$ 837,40 = separado R$ 1.150,00 − saques a restituir R$ 350,00 + sobras R$ 37,40.

- [ ] `GET /api/leftovers` dá `{available: 3740}`.
- [ ] Saque sem devolução de R$ 20,00 (UserA):
  - `201` com `from_leftovers: true`, `remaining: 0`;
  - saldo R$ 817,40;
  - composição: separado R$ 1.150,00, saques a restituir R$ 350,00 (não muda), sobras R$ 17,40. As três somam R$ 817,40;
  - `GET /api/leftovers` passa a dar `1740`.
- [ ] De R$ 37,41 dá `400 exceeds_leftovers`, e nada é gravado. De R$ 37,40 passa, e as sobras vão a R$ 0,00. Com as sobras em 0, qualquer valor dá `400 exceeds_leftovers`.
- [ ] Editar o de R$ 20,00:
  - para R$ 37,40 passa (limite R$ 17,40 + R$ 20,00), e para R$ 37,41 dá `400`;
  - o saldo anda só a diferença;
  - o `PUT` com `from_leftovers: false` não muda a marca.
- [ ] Excluir o de R$ 20,00 volta as sobras a R$ 37,40 e o saldo a R$ 837,40.
- [ ] Restituir o sem devolução dá `400 not_repayable`. O da outra pessoa dá `403`, como hoje.
- [ ] **Corrida**: o mock do DynamoDB afirma a condição `amount = :b` (com o saldo lido) no `Update` do saldo da `TransactWriteItemsInput`. `ConditionalCheckFailed` dá `409`. O saque normal e as outras ações continuam sem condição.
- [ ] O sem devolução não aparece em `GET /api/bills` (Home "Contas a pagar") e aparece em `/api/month` e no histórico com `from_leftovers`.
- [ ] Novo saque:
  - o interruptor com "Até R$ 37,40, o que sobrou das contas pagas.";
  - ligado e com R$ 40,00 no valor: "Acima das sobras: até R$ 37,40." e nada é enviado;
  - com as sobras ≤ 0, o interruptor fica desligado e aparece "Não há sobras para sacar.";
  - o `POST` leva `from_leftovers: true`.
- [ ] Editar saque: o interruptor travado e o limite R$ 17,40 + o valor atual.
- [ ] Gestão:
  - "1 sem devolução este mês" com R$ 20,00, e a linha com o selo "Sem devolução" e sem Restituir;
  - "Restituídos este mês" e "Saques a restituir · 2" não mudam;
  - a linha das sobras mostra +R$ 17,40.
- [ ] Gráficos › Saques:
  - sem filtro, o total R$ 520,00 (Farmácia R$ 200,00 + Presente R$ 300,00 + R$ 20,00);
  - Estado "Sem devolução": R$ 20,00, com o rótulo "sem devolução · dezembro";
  - Pendente continua R$ 350,00 e Restituído R$ 150,00;
  - "Cada saque, dividido" mostra "Sem devolução" na linha dele.
- [ ] Histórico: "Saque sem devolução" na linha, e "Estorno de saque sem devolução" depois de excluir.
- [ ] Saque só leitura: "Sem devolução" e nenhuma linha Restituído ou Falta.

## Plano de testes (TDD)
1. Go `internal/domain`, table-driven:
   - a vista;
   - `Composition`, com as três linhas somando o `Balance`;
   - `AvailableLeftovers`;
   - `PlanWithdrawal` e `PlanEditWithdrawal` com o limite (exato, acima, sem sobras, edição com o próprio valor) e a marca mantida;
   - `Repay` → `ErrNotRepayable`;
   - excluir devolvendo às sobras.
2. Go `internal/store`: `from_leftovers` nas duas direções e omitido quando falso; `ExpectBalance` (a condição na entrada e o conflito).
3. Go `internal/ledger`:
   - criar e editar com o limite e o `ExpectBalance` (o saldo lido antes do `load`);
   - `Leftovers`;
   - o histórico com a marca;
   - o saque normal sem condição.
4. Go `internal/expense` e `httpapi`:
   - `POST` com `from_leftovers`;
   - `400 exceeds_leftovers` e `not_repayable`, `409`;
   - `GET /api/leftovers` (200 e 401).
5. Front:
   - `api/saques.ts` (campo, erros, `lerSobras`);
   - `FormSaque`;
   - `LinhaSaque`;
   - Gestão;
   - Gráficos (`agrupar.ts` e a tela);
   - `LinhaHistorico`;
   - `SaqueSoLeitura`.

## Verificação em dev
- CI verde no push da `development`.
- `GET /api/leftovers` sem cookie dá `401`.
- O bundle tem "Sacar das sobras · não precisa devolver" e "Sem devolução".
- No celular, em dev:
  - lançar um saque sem devolução pequeno, conferir as sobras e o saldo na Gestão, o selo e que ele não aparece na Home;
  - excluir e conferir que tudo volta.

## Perguntas em aberto
Nenhuma: o escopo é o das respostas 15 a 20. Decisões que o handoff não cobre, para o dono aprovar junto com esta spec:
- **Textos**: "Acima das sobras: até R$ X.", "Não muda depois de lançado.", "N sem devolução este mês", o selo "Sem devolução", "Saque sem devolução" e "Estorno de saque sem devolução" no Histórico, e "sem devolução · <mês>" no anel.
- **Gestão**: os sem devolução ficam numa linha recolhível própria, depois dos restituídos.
- **Corrida**: a condição no saldo dá `409` a um saque sem devolução se qualquer movimento de dinheiro acontecer no meio, mesmo um que não mexa nas sobras. É raro, e basta tentar de novo.
- **Sobras negativas** depois do saque (por pagar acima do separado, desfazer pagamento ou excluir despesa paga) continuam permitidas, como o saldo negativo.

## Decisões na implementação (para o dono conferir no fechamento)
- **Diminuir um sem devolução sempre passa**, mesmo com as sobras negativas. O limite "sobras + valor atual" só vale para aumentar, porque diminuir só devolve às sobras. Diminuir também não leva a condição sobre o saldo. Sem isso, com as sobras negativas a única saída seria excluir o saque.
- **Interruptor ligado sempre desliga**: se as sobras acabam depois de ligar (o outro sacou antes), dá para desligar e lançar como saque normal sem perder o formulário. Uma recusa `exceeds_leftovers` relê as sobras, e o aviso já traz o limite novo.
- **Totais do mês da Gestão**: a linha Saques soma o sem devolução no total, e o detalhe ganha "· sem devolução R$ X" quando há algum, para fechar a conta (R$ 520,00 = restituído R$ 150,00 + falta R$ 350,00 + sem devolução R$ 20,00).
- **Textos que não estavam na lista**:
  - na linha do saque, "Das sobras de contas pagas" no lugar dos devolvidos e "Valor" no lugar de "Falta";
  - no saque só leitura, a linha "Devolução · Sem devolução";
  - no formulário, "Não deu para ler as sobras." quando a leitura falha (o interruptor fica desligado);
  - "· sem devolução R$ X" nos totais.
- **Risco residual da corrida** (registrado no [ADR 0007](../decisions/0007-condicao-no-saldo.md)): dois movimentos que se anulam no saldo, dentro dos mesmos milissegundos, podem deixar as sobras um pouco negativas.

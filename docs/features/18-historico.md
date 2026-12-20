# 18 · Histórico de transações

> Status: em andamento · Roteiro: [`docs/roadmap.md`](../roadmap.md) (rodada 2, respostas 6 a 10, 21 e 22)

## Objetivo
Ver todo movimento de dinheiro da conta conjunta numa lista só: separações, pagamentos, saques, restituições e estornos, do mais recente para o mais antigo. Tocar num movimento abre o lançamento para conferir ou editar.

## Escopo

### Onde fica
- Um botão **"Histórico"** (ícone `History`) na Gestão, logo abaixo do card do saldo. Ele abre a tela **`/gestao/historico`**:
  - a barra superior diz "Histórico" e tem um voltar para a Gestão;
  - não há seletor de mês;
  - a aba Gestão continua acesa embaixo.

### A lista
- **Corrida**: todas as transações, da mais recente para a mais antiga, carregando mais ao rolar. Ao chegar no fim, a próxima página vem sozinha, e o botão **"Carregar mais"** faz o mesmo para quem preferir tocar ou usa leitor de tela.
- **Agrupada por mês e por dia**, pela data da transação:
  - separação, pagamento e restituição: o dia em que foram feitos;
  - saque: a data do saque.
  
  Primeiro vem o cabeçalho do mês ("Dezembro de 2026") e, dentro dele, o do dia: "Hoje", "Ontem" ou "seg., 14 de dez.". O "hoje" é o do `/api/me`.
- **Uma linha por transação**, no visual das linhas de conta:
  - à esquerda, o ladrilho da categoria com o avatar da pessoa da transação;
  - no meio, o nome do lançamento (parcela como "Sofá · 3/10") e, embaixo, o tipo;
  - à direita, o valor com sinal: "+R$ 250,00" na separação e na restituição, "−R$ 89,00" no pagamento e no saque. O estorno leva o sinal contrário ao da original.
- **Tipos**: "Separação", "Pagamento", "Saque", "Restituição" e, no estorno, "Estorno de separação", "Estorno de pagamento", "Estorno de saque" ou "Estorno de restituição".
- **Estornos** (resposta 8): o estorno tem a sua própria linha. A transação original fica onde estava, com "· estornada" depois do tipo e o valor riscado.
- **Pessoa da transação**:
  - separação: quem separou;
  - pagamento: a pessoa efetiva da despesa (o pagamento não guarda quem pagou);
  - saque e restituição: o responsável;
  - estorno: a pessoa da original.
- **Vazio**: "Nenhuma transação ainda.", ou "Nenhuma transação com esses filtros." quando há filtro ativo.
- **Carregando e erro**: com "Tentar de novo", como nas outras telas. Se a página seguinte falhar, a lista fica e o "Carregar mais" vira "Tentar de novo".

### Filtros (resposta 9)
- São os mesmos chips dos Gráficos, cada um abrindo uma folha com as opções:
  - **Tipo**: Todos, Separação, Pagamento, Saque, Restituição, Estorno;
  - **Pessoa**: Todos, UserA, UserB (os nomes atuais), pela pessoa da transação.
- Trocar um filtro recarrega a lista do começo.

### Tocar numa linha (respostas 10, 21 e 22)
- **Despesa**: abre o **Detalhe**, o mesmo da Home e da Gestão, com editar, excluir, separar, pagar e desfazer.
- **Saque meu**: abre o **Editar saque**.
- **Saque da outra pessoa**: abre a folha nova **só leitura**. Ela mostra:
  - nome, valor, restituído e falta;
  - data, categoria, responsável e descrição;
  - as restituições.
  
  Não há nenhum botão de ação, e a nota diz "Só quem fez o saque edita ou restitui." (a API já recusa).
- **Estorno**: abre o mesmo lançamento da original.
- **Lançamento excluído**: a linha leva "· excluído" depois do tipo e **não abre nada**.
- Depois de qualquer mudança feita pelas folhas, a lista recarrega do começo e a pílula de saldo é avisada, como na Gestão.

### Ordem dentro do dia
Hoje as transações não guardam hora: o id é aleatório e só a data é gravada.
- **Transações novas**: a partir desta feature, toda transação nova grava **`created_at`** (data e hora em UTC), com o mesmo valor para todas as transações de uma mesma escrita.
- **Ordem**: mais recente primeiro, por:
  1. data;
  2. `created_at`;
  3. ordem natural;
  4. id, para a ordem não mudar entre leituras.
- **Ordem natural** (da mais recente para a mais antiga): estorno, restituição, pagamento, separação, saque. Assim, um pagamento fica acima da sua separação e um estorno acima do que ele estorna, inclusive nas transações antigas.
- **Transações antigas**: as que não têm `created_at` ficam abaixo das novas do mesmo dia, porque foram feitas antes.

## Fora do escopo
- Período e data nos Gráficos (19) e saque sem devolução (20). Quando a 20 entrar, o saque sem devolução aparece aqui como um saque.
- Receitas: não geram transação (não entram no saldo).
- Exportar, buscar por texto ou filtrar por data.
- Preencher `created_at` nas transações antigas (nada é atualizado; elas ordenam pela regra acima).

## Referências
- Regras:
  - transações imutáveis, estorno e saldo (`CLAUDE.md`, `docs/produto/luna.md`);
  - pessoa efetiva;
  - saque da outra pessoa só leitura;
  - ADR 0004 (derivados no Go: `reversed`, `deleted`, a pessoa e a ordem vêm prontos).
- Handoff: não desenha o Histórico. O visual reaproveita as linhas de conta (`reference/capturas/Main.png`, `Gestao.png`) e os chips e a folha de filtro dos Gráficos (`Graficos.png`).
- Código:
  - backend: `backend/internal/store/store.go:198` (partição `TX`), `backend/internal/store/codec.go:144` (`txItem`), `backend/internal/ledger/ledger.go:403` (`load`), `backend/internal/domain/transactions.go`;
  - front: `frontend/src/telas/home/FolhaConta.tsx`, `frontend/src/telas/graficos/ChipFiltro.tsx` e `FolhaFiltro.tsx`.

## Contrato da API
| Método e rota | Entrada | Saída | Erros |
|---|---|---|---|
| `GET /api/history` | query: `kind` (`reservation`, `payment`, `withdrawal`, `repayment` ou `reversal`; vazio = todos), `user` (id; vazio = todos), `cursor` (id do último item da página anterior), `limit` (padrão 50, máximo 100) | `200 {items, expenses, withdrawals, next_cursor}` | `400 invalid_kind`, `400 invalid_user`, `400 invalid_cursor`, `400 invalid_limit`, `401` sem sessão |

- **`items`**: a página, já na ordem. Cada item tem:
  - `id`, `kind`, `amount` (com sinal, como entra no saldo) e `date` (`AAAA-MM-DD`);
  - `user_id` (a pessoa da transação);
  - `expense_id` **ou** `withdrawal_id`;
  - `reverses_id` e `reverses_kind`, só no estorno;
  - `reversed` (a transação foi estornada);
  - `name` e `installment` (`{n, of}`, só em parcela);
  - `category_id`;
  - `deleted` (o lançamento foi excluído).
- **`expenses`** e **`withdrawals`**: mapas id → vista atual, só dos lançamentos não excluídos que aparecem na página:
  - despesa: a mesma vista do `/api/month`, com estado, pessoa efetiva e valor efetivo;
  - saque: a mesma vista, com `repaid`, `remaining` e `repayments`.
  
  Com eles, o front abre o Detalhe ou o Editar saque sem outra leitura.
- **`next_cursor`**: o id do último item, ou `""` quando não há mais. Como o cursor é um id e não uma posição, transação nova chegando no topo não repete nem pula linhas na página seguinte.

## Dados
- **Partição `TX`**: o item da transação ganha `created_at` (texto RFC 3339 com nanossegundos, UTC, opcional).
  - Nada mais muda: nenhuma tabela, chave ou índice novo, e nenhuma transação antiga é regravada.
  - `domain.Transaction` ganha `CreatedAt`.
  - O ledger carimba `created_at` com o relógio injetado em todas as transações de uma escrita, antes do `Commit`. O domínio continua sem relógio.
- **Item de saldo**: não muda.

## Critérios de aceite
Os números são do seed de dev (dezembro de 2026, hoje 16/12).

**Backend**
- [ ] A ordem do histórico:
  - mais recente primeiro;
  - no mesmo dia, uma com `created_at` fica acima de uma sem;
  - entre duas sem `created_at` no mesmo dia, o estorno fica acima da original e o pagamento acima da separação;
  - a ordem é estável entre leituras.
- [ ] A pessoa da transação:
  - a separação do Gás é de UserA (quem separou, embora o responsável seja UserB);
  - o pagamento do Aluguel é da pessoa efetiva do Aluguel;
  - a restituição da Farmácia é de UserA;
  - o estorno herda a pessoa da original.
- [ ] `reversed` e `deleted`:
  - desfazer um pagamento gera o estorno com `reverses_kind = payment`, e o pagamento passa a `reversed: true`;
  - excluir uma despesa separada marca `deleted: true` nas linhas dela, e ela não entra em `expenses`.
- [ ] Toda transação gravada por separar, pagar, desfazer, excluir, sacar, restituir e editar saque leva `created_at`, com o mesmo valor para toda a escrita. O mock do DynamoDB afirma o atributo na `TransactWriteItemsInput`.
- [ ] Paginação:
  - `limit=2` devolve 2 itens e o `next_cursor`;
  - a página seguinte continua do item certo;
  - a última devolve `next_cursor: ""`;
  - uma transação nova entre as duas leituras não faz a segunda repetir item.
- [ ] Filtros:
  - `kind=reversal` só traz estornos;
  - `user=userB` só traz transações da pessoa UserB.
- [ ] Erros:
  - cursor desconhecido dá `400 invalid_cursor`;
  - `kind` inválido dá `400 invalid_kind`;
  - `user` desconhecido dá `400 invalid_user`;
  - `limit` fora de 1–100 dá `400 invalid_limit`;
  - sem sessão dá `401`.

**Front**
- [ ] A Gestão tem o botão "Histórico" abaixo do card do saldo. Ele leva a `/gestao/historico`, onde a barra diz "Histórico", o voltar volta para a Gestão e a aba Gestão fica acesa.
- [ ] A lista mostra os cabeçalhos de mês e de dia ("Hoje", "Ontem", "seg., 14 de dez."), as linhas com nome, tipo, pessoa e valor com sinal, o estorno na própria linha e a original com "· estornada" e o valor riscado.
- [ ] "Carregar mais" traz a página seguinte e junta os grupos: um dia que continua na página nova não ganha um segundo cabeçalho. Sem `next_cursor`, o botão some.
- [ ] Os filtros Tipo e Pessoa recarregam do começo com `kind` e `user`, e com filtro e nada encontrado aparece "Nenhuma transação com esses filtros.".
- [ ] Tocar:
  - numa separação abre o Detalhe da despesa;
  - no meu saque abre o Editar saque;
  - no saque da outra pessoa abre a folha só leitura, sem botão de ação e com a nota;
  - num estorno abre o lançamento da original;
  - numa linha de lançamento excluído não acontece nada (a linha não é botão).
- [ ] Separar ou desfazer pelo Detalhe aberto no Histórico recarrega a lista do começo e avisa a `Casca`.
- [ ] Carregando, erro com "Tentar de novo", e erro no "Carregar mais" sem perder o que já está na tela.

## Plano de testes (TDD)
1. Go `internal/domain`:
   - `SortHistory` (table-driven: data, `created_at`, ordem natural e id);
   - `TxPerson` (separação, pagamento, saque, restituição e estorno, com o seed).
2. Go `internal/store`: `created_at` no `txFrom`/`toDomain` (ida e volta, e vazio nas antigas), com a `TransactWriteItemsInput` do mock trazendo o atributo.
3. Go `internal/ledger`:
   - o carimbo em toda escrita (relógio fixo);
   - `History(filtro, cursor, limit)`: página, cursor, filtros, `reversed`, `deleted` e os mapas `expenses`/`withdrawals`.
4. Go `internal/expense`: o handler `GET /api/history` com `httptest` (200, cada `400`, `401`), e a rota no grupo privado de `internal/httpapi/router.go`.
5. Front:
   - `src/telas/historico/agrupar.test.ts`: mês, dia, "Hoje" e "Ontem", e junção de páginas;
   - `src/api/historico.test.ts`: a query e os erros;
   - `LinhaHistorico.test.tsx`: tipos, sinais, estornada, excluído e sem toque;
   - `src/telas/saque/SaqueSoLeitura.test.tsx`;
   - `Historico.test.tsx`: lista, filtros, carregar mais, vazio, erro, os toques e a recarga;
   - `Gestao.test.tsx`: o botão;
   - `App.test.tsx`: a rota e a aba acesa.

## Verificação em dev
- CI verde no push da `development`.
- `GET /api/history` sem cookie dá `401`.
- O bundle tem "Histórico" e "Carregar mais".
- No celular, a Gestão em dev → Histórico mostra a lista agrupada do seed. Separar uma despesa pela Home faz a separação aparecer no topo, em "Hoje", com hora (`created_at`).

## Perguntas em aberto
Nenhuma: o escopo é o das respostas 6 a 10, 21 e 22 do roadmap. Decisões de tela que o handoff não cobre e que ficam para o dono aprovar junto com esta spec:
- **Textos**: "Histórico", "Carregar mais", os nomes dos tipos, "· estornada", "· excluído", os dois vazios e a nota do saque só leitura.
- **Cabeçalhos de dia**: "Hoje", "Ontem" e "seg., 14 de dez.".
- **O botão**: fica logo abaixo do card do saldo.

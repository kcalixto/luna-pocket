# 0008 · Ações em lote: um Commit só, tudo ou nada

Data: 2026-12-26

## Contexto
A feature 25 separa, paga e restitui várias contas de uma vez, a partir do modo seleção. As rotas que existiam tratam uma conta por chamada, e cada uma lê a tabela inteira e grava uma `TransactWriteItems`.

Quem confirma o lote vê um total e uma prévia do saldo. Os dois usuários podem agir ao mesmo tempo, então uma conta do lote pode mudar entre a tela e a gravação.

## Decisão
- **Três rotas de lote** (`/api/expenses/reserve/batch`, `/api/expenses/pay/batch`, `/api/withdrawals/repay/batch`), cada uma com **uma leitura e uma `Change`**: as contas com a versão lida, uma transação por conta e o saldo com a soma.
- **Tudo ou nada**: qualquer conta recusada (estado mudou, sumiu, saque da outra pessoa) recusa o lote inteiro, e nada é gravado. O dono escolheu isso em vez de "faz as que der".
- **Até 30 contas por lote** (`ledger.MaxBatch`): a `TransactWriteItems` aceita 100 itens, e uma conta usa até 3 (a ocorrência gravada, a transação e o modelo travado da fixa), mais o saldo.
- **O valor vem do front**, conta por conta: é o que a pessoa confirmou. Se o servidor usasse o valor atual, uma edição simultânea mudaria o total sem ninguém ver.
- **A ação de uma conta é o lote de uma**: `Reserve`, `Pay` e `Undo` passam pelo mesmo caminho (`actMany`), sem uma segunda versão da regra.

## Consequências
- O saldo nunca fica no meio do caminho, e o total confirmado é sempre o que foi gravado.
- Uma conta mudada derruba as outras 29: a pessoa refaz com a lista atualizada. Com dois usuários, é raro.
- Repetir um lote cuja resposta se perdeu não duplica nada: as contas já mudaram de estado e a API recusa.
- Desfazer continua por conta: cada transação do lote é uma transação comum, com o seu estorno.

## Alternativas descartadas
- **O front chamar as rotas atuais em sequência**: não mexe no backend, mas uma falha no meio deixa parte feita, o total confirmado deixa de valer, e trinta contas são trinta leituras da tabela inteira.
- **Partir um lote grande em vários `Commit`s** (como o mover categoria): perde o tudo ou nada, que é a razão da rota.
- **Uma rota só com a ação no corpo**: juntaria despesa e saque, que têm regras e erros diferentes, e fugiria do padrão das rotas atuais.

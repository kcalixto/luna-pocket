# 0007 · Limite do saque sem devolução: condição sobre o saldo materializado

Data: 2026-12-21

## Contexto
A feature 20 trouxe o saque sem devolução. O limite dele são as "Sobras de contas pagas": Σ (separado − pago) das despesas pagas, menos os saques sem devolução ativos. As sobras são derivadas de todas as transações; não existe item gravado para elas.

As escritas de dinheiro só travam o objeto que mudam (a versão da despesa ou do saque) e somam o delta no item de saldo com `ADD`. Sem nada além disso, há uma corrida entre os dois usuários. Se os dois lançam ao mesmo tempo um saque sem devolução de R$ 30,00, com R$ 37,40 de sobras, cada um lê as sobras antes da gravação do outro. Os dois passam no limite e as sobras ficam negativas.

## Decisão
- **Condição sobre o saldo**: `store.Change.ExpectBalance *int64`. Quando ele é dado, o `Update` do item de saldo da mesma `TransactWriteItems` leva `amount = :b`. Quando o valor lido é 0, leva `attribute_not_exists(amount) OR amount = :b`, porque o item pode ainda não existir. Se falhar, a transação inteira cai e vira `ErrConflict` → `409` (`backend/internal/store/store.go`).
- **Ler o saldo antes de carregar**: `ledger.balanceThenLoad` (`backend/internal/ledger/withdrawal.go`). Toda escrita de dinheiro passa pelo item de saldo. Se nada mudar o saldo entre a leitura e a gravação, o que foi carregado depois da leitura está completo. Se algo mudar, a condição derruba a gravação.
- **Só onde há limite**: ao criar um saque sem devolução e ao aumentar o valor de um (diminuir só devolve às sobras). As outras escritas continuam sem condição, para não gerar conflito à toa entre os dois usuários.
- O front já trata o `409` com a mensagem de conflito, e o usuário tenta de novo com as sobras relidas.

## Consequências
- Um saque sem devolução dá `409` se qualquer movimento de dinheiro acontecer entre a leitura e a gravação, mesmo sem relação com as sobras (separar uma conta, por exemplo). É raro com dois usuários e se resolve tentando de novo.
- **Risco aceito**: a condição olha o valor do saldo, não o histórico. Movimentos que se anulam no saldo e reduzem as sobras, todos gravados nesses poucos milissegundos, passam. Exemplo: pagar uma conta R$ 10,00 acima do separado e, ao mesmo tempo, separar R$ 10,00 de outra. O pior caso é as sobras ficarem um pouco negativas, o que a regra já admite (pagar acima do separado pode deixá-las negativas).

## Alternativas descartadas
- **Item de sobras materializado** (atualizado como o saldo): toda separação, pagamento e estorno de despesa paga teria de mantê-lo, e uma regra derivada viraria estado gravado, contra o [ADR 0001](0001-transacoes-imutaveis-e-fantasmas.md).
- **Contador de versão global** (um item que toda escrita de dinheiro incrementa): fecha também o caso dos movimentos que se anulam, mas obriga a mexer em todas as escritas. O item de saldo já faz esse papel em quase todos os casos.
- **Sem proteção** (só conferir o limite na leitura): com dois usuários a corrida é rara, mas o limite é a regra central da feature e deixá-lo furável por construção não fazia sentido.

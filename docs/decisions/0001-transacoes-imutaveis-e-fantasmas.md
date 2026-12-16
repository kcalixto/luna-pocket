# 0001 · Transações imutáveis e ocorrências fantasma

Data: 2026-12-16

## Contexto
Há dois modelos de dados escritos. O `docs/produto/luna.md` (decisões do dono) usa ocorrências fantasma para recorrência fixa e um livro de **transações imutáveis** (separação, pagamento, saque, restituição, estorno) com saldo materializado. O handoff do Claude Design (`02-dados.md`, `dominio.mjs`) guarda `separacao` e `pagamento` como campos da despesa e sugere materializar as ocorrências.

## Decisão
O backend segue o `luna.md`. O `dominio.mjs` fica como **oráculo dos números**: seus testes são portados para Go e precisam dar os mesmos resultados com o `seed.json`, mas o formato dos dados dele não é copiado.

## Consequências
- O histórico de quanto foi separado e pago nunca se perde; desfazer e deletar viram estornos.
- O saldo é lido de um item materializado, atualizado na mesma `TransactWriteItems` de cada transação.
- A leitura de um mês junta ocorrências fantasma e registradas, e a função de listagem reduz as transações de cada despesa ao estado mais avançado.
- Mais complexo que o modelo do handoff: exige testes de domínio e de store desde o começo (features 01 e 02).

## Alternativas descartadas
- **Modelo do handoff** (estado em campos da despesa): mais simples, mas um update pode quebrar o saldo e o histórico de valores se perde.

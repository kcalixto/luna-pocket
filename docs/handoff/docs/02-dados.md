# 02 · Modelo de dados e fórmulas

A especificação executável está em `reference/logica/dominio.mjs` (tipos em JSDoc). Os exemplos usam `mock/seed.json`, com hoje = 16/12/2026.

**Dinheiro em centavos inteiros. Datas `AAAA-MM-DD`. Mês `AAAA-MM`.**

## Entidades

### Usuario
| campo | tipo | nota |
|---|---|---|
| id | string | |
| nome | string | semente do avatar (o animal) |
| cor | hex | fundo do avatar e tom de "quem é" na interface |
| senha | hash | nunca guardar em texto puro (argon2 ou bcrypt) |

### Categoria
`id, nome, cor (hex), icone (nome Lucide em kebab-case)`. Compartilhada pelos três tipos de lançamento.

### Despesa (uma linha por ocorrência)
| campo | tipo | nota |
|---|---|---|
| id | string | |
| serieId | string \| null | agrupa ocorrências de fixa ou parcelada |
| data | data | vencimento |
| nome, descricao | string | |
| frequencia | `unica` \| `fixa` \| `parcelada` | |
| parcela | `{ n, de }` \| null | ex.: 3 de 10 |
| categoriaId | string | |
| valor | centavos | cadastrado (pode ser estimativa) |
| responsavelId | string | quem pretende pagar |
| separacao | `{ porId, valor, em }` \| null | preenchido ao separar |
| pagamento | `{ valor, em }` \| null | preenchido ao pagar |

O **estado é derivado**, nunca gravado: `pagamento` → paga; senão `separacao` → separada; senão pendente.

### Receita
Os mesmos campos da despesa, **sem** `separacao` e `pagamento`.

### Saque
`id, data, descricao, categoriaId, valor, responsavelId, restituicoes: [{ valor, em }]`.
`devolvido = Σ restituicoes`, `falta = valor − devolvido`. O saque está pendente enquanto `falta > 0`.

## Derivações (funções em `dominio.mjs`)

| Conceito | Fórmula | Exemplo do seed |
|---|---|---|
| `pessoaEfetiva(d)` | `separacao?.porId ?? responsavelId` | Gás: responsável UserB, efetiva UserA |
| `atrasada(d, hoje)` | não paga **e** `data < hoje` | Luz (10/12), Gás (14/12), Sofá (15/12) |
| `valorEfetivo(d)` | `pagamento.valor ?? separacao.valor ?? valor` | usado em todos os totais |
| **Saldo** | Σ separações − Σ pagamentos − Σ saques + Σ restituições (acumulado) | **R$ 837,40** |
| Composição do saldo (Gestão) | separado aguardando pagamento − saques a restituir + sobras de contas pagas (Σ separado − pago) | 1.150,00 − 350,00 + 37,40 |

### Home (pessoa *u*, mês *m*; despesas da pessoa efetiva *u* com data em *m*)
| Número | Fórmula | UserA |
|---|---|---|
| **A pagar** | Σ valorEfetivo de todas (pendentes, separadas e pagas) | R$ 3.365,90 |
| **A receber** | Σ receitas de *u* em *m* | R$ 6.500,00 |
| **Sobra do mês** | A receber − A pagar | R$ 3.134,10 |
| % da renda | A pagar ÷ A receber (sem receita: "—") | 51,8% |
| Rodapé: Separado | Σ das separadas | R$ 250,00 |
| Rodapé: Esperando separação | Σ das pendentes | R$ 715,90 |
| Rodapé: Pago até agora | Σ das pagas | R$ 2.400,00 |

As três parcelas do rodapé somam o A pagar. Isso está coberto pelos testes.

**Lista "Contas a pagar"** (`contasAPagar`): despesas não pagas da pessoa efetiva *u*, com as atrasadas primeiro e depois ordem de vencimento, seguidas dos saques pendentes de *u*.

### Gestão (mês *m*, os dois juntos)
- Receitas, Despesas (pagas e abertas) e Saques (restituído e falta) do mês: `totaisGestao`.
- Separado aguardando pagamento **por pessoa**: `separadoPorPessoa` (UserA R$ 250,00, UserB R$ 900,00).

### Gráficos (mês *m*, agrupados por categoria)
| Gráfico | Filtros | Valor somado |
|---|---|---|
| Despesas | pessoa efetiva, categoria, status | valorEfetivo |
| Saques | pessoa, categoria, estado | `pendente` soma **falta**, `restituido` soma **devolvido**, sem filtro soma o valor |
| Receitas | pessoa, categoria | valor |

Um saque de R$ 200 com R$ 150 devolvidos soma R$ 50 em pendente e R$ 150 em restituído.

**% da renda** por pessoa: despesas pela pessoa efetiva ÷ receitas do mês. É o indicador de justiça do app.

## Recorrência (implementação sugerida)
- Guarde a **série** (regra: frequência, dia, nº de parcelas, valor, categoria, responsável) e **materialize ocorrências**: as parceladas todas de uma vez; as fixas até o mês visualizado, sob demanda.
- "Editar: só esta" altera só a ocorrência. "Esta e as próximas" encerra a série atual na ocorrência anterior e cria uma nova série a partir desta.
- "Excluir: esta e todas as próximas não finalizadas" remove a ocorrência e as futuras **pendentes** da série, e encerra a série. As separadas e pagas ficam (`excluirDespesa`).
- Parcelas: `parcelar(total, n)`, com os centavos que sobram na **última** parcela.

# 07 · Despesa: lançar e listar

> Status: feita · Roteiro: [`docs/roadmap.md`](../roadmap.md)

## Objetivo
Pelo "+", lançar uma despesa única, fixa ou parcelada, com a calculadora no campo de valor. Na Home, ver a lista "Contas a pagar" de quem está logado no mês escolhido.

## Escopo
- `POST /api/expenses` (criar) e `GET /api/bills` (contas a pagar).
- O ledger ligado no `cmd/api/main.go`.
- O formulário "Nova despesa", a folha "Escolher categoria" e a **Calculadora**. A feature 15 é absorvida aqui, por decisão do dono em 2026-12-17.
- A lista "Contas a pagar · N" na Home, só com as despesas.
- Folhas empilhadas e o voltar do Android fechando a folha de cima (itens de "Fora do roteiro").

## Fora do escopo
- As pílulas Separar e Pagar e o Detalhe da linha (08).
- Editar e excluir (09).
- A linha de saque (11): a API já devolve os saques, mas a tela só os mostra na 11.
- O card A pagar / A receber, o rodapé, a pílula de saldo, o seletor de home e a home da outra pessoa (12).
- Os formulários de receita e saque (10 e 11), que vão reaproveitar a calculadora e o seletor de categoria.

## Referências
- Regras: `CLAUDE.md`, nos itens de recorrência (fixa = fantasmas; parcelada grava todas, com os centavos na última), dinheiro em centavos, mês do lançamento e pessoa efetiva; `docs/produto/luna.md` (Despesa); ADR 0001 e ADR 0004.
- Handoff:
  - `04-telas.md` (Home, NovoLancamento, FormDespesa, Calculadora);
  - `05-fluxos.md` (Lançar, Calculadora do valor);
  - `03-design-system.md` (Linha de despesa, Segmentado, Folha, Ladrilho com selo);
  - `07-aceite.md` (Home de UserA: a lista e as "3 atrasadas"; a parcelada de 100 em 3; a calculadora);
  - capturas `FormDespesa.png`, `Calculadora.png` e `Main.png`;
  - `reference/logica/calculadora.mjs`.

## Regras
- **Única**: um `Entry` na partição `EXPENSE`.
- **Fixa**: um `Recurring` em `RECURRING#EXPENSE`, com `StartDate` = data e sem fim. As ocorrências são **fantasmas** (ADR 0001), e nada mais é gravado.
- **Parcelada**:
  - o valor informado é o **total**;
  - grava as N parcelas na criação, com `SplitInstallments` (centavos na última), o mesmo `series_id` e `installment {n, of}`;
  - as datas são mensais a partir da 1ª parcela, no dia de âncora (o 31 vira o último dia dos meses curtos: 31/01 → 28/02 → 31/03);
  - tudo num `Commit` só, porque 48 itens cabem no limite de 100.
- **Validação** (na API; o front repete só para dar o aviso antes):

  | Campo | Regra | Erro |
  |---|---|---|
  | `frequency` | `single`, `fixed` ou `installment` | `400 invalid_frequency` |
  | `amount` | centavos, de 1 a 1.000.000.000 (R$ 10 milhões, contra erro de digitação) | `400 invalid_amount` |
  | `date` | `AAAA-MM-DD` válida | `400 invalid_date` |
  | `name` | sem os espaços das pontas, de 1 a 60 caracteres | `400 invalid_name` |
  | `description` | até 200 caracteres (opcional) | `400 invalid_description` |
  | `responsible_user_id` | um dos dois `user_id` | `400 invalid_responsible` |
  | `category_id` | existe e **não foi excluída**: fecha o item "lançar só em categoria viva" do roadmap | `400 invalid_category` |
  | `installments` | de 2 a 48, só na parcelada (decisão do dono, 2026-12-17) | `400 invalid_installments` |

- **Lançar não mexe no saldo**: nada de transação nem de item `BALANCE`.
- **Contas a pagar**: o `ledger.Bills` que já existe (`BillsToPay`):
  - as despesas não pagas em que a pessoa é a pessoa efetiva, atrasadas primeiro e depois por vencimento;
  - no mês atual, também as atrasadas de meses anteriores (D3).
  - "Atrasada" é aviso, não estado. Estado, atrasada, pessoa efetiva e valor efetivo vêm prontos do Go (ADR 0004).

## Contrato da API (tudo atrás de sessão)
| Método e rota | Entrada | Saída | Erros |
|---|---|---|---|
| `POST /api/expenses` | `{frequency, amount, date, name, description, category_id, responsible_user_id, installments?}` | `201 {count}`: itens gravados (1, ou N parcelas) | os `400` da tabela, `400 invalid_body`, `409 conflict` (a categoria mudou no meio), `415` fora de JSON, `401` |
| `GET /api/bills?month=AAAA-MM` | | `200 [{kind:"expense", expense}, {kind:"withdrawal", withdrawal}]` na ordem da lista | `400 invalid_month`, `401` |

- O `expense` da lista traz `id`, `name`, `description`, `date`, `frequency`, `category_id`, `amount`, `responsible_user_id`, `installment` (`{n, of}` ou ausente), `status` (`pending`/`reserved`), `overdue`, `effective_user_id` e `effective_amount`.
- O `withdrawal` traz `id`, `date`, `description`, `category_id`, `amount`, `responsible_user_id`, `repaid` e `remaining`.
- A lista é de quem está logado. A 12 acrescenta `user` para a home da outra pessoa.

## Dados
- A criação grava junto a **categoria com a versão lida** (sem mudar nada nela). A exclusão de categoria também trava a versão, então excluir a categoria entre a leitura e a gravação vira `409 conflict` e o lançamento nunca cai numa categoria excluída.
- Nenhum atributo novo. Usa os codecs que já existem: `EXPENSE` (com `series_id`, `installment_n` e `installment_of` na parcelada) e `RECURRING#EXPENSE`.
- O id novo é um texto aleatório (`crypto/rand`), gerado no `main.go` e injetado, como o `newCategoryID`. As parcelas compartilham o `series_id`.
- Criação: `attribute_not_exists(pk)` em cada item (`Version` 0 no `Commit`).

## Front
- **"+" → Despesa** abre a folha alta **"Nova despesa"**, seguindo a captura `FormDespesa.png`:
  - **bloco do valor** (tracejado):
    - "VALOR" ("VALOR TOTAL" na parcelada) com o valor grande na cor da despesa e, na parcelada, "10× de R$ 450,00";
    - "Toque para calcular". O toque abre a **Calculadora**, que começa com o valor atual;
  - **Frequência**: segmentado Única | Fixa | Parcelada;
  - **Parcelas** (só na parcelada): "O total é dividido entre elas" e o contador − N +, de 2 a 48, começando em 2;
  - **Data**:
    - "Data da 1ª parcela" na parcelada;
    - campo de data que começa no `today` do `/api/me`;
    - na fixa e na parcelada, o chip "dia 15, todo mês";
  - **Nome**, **Descrição** e **Categoria**. Categoria começa vazia; o toque abre a folha **"Escolher categoria"** empilhada, com ladrilho, nome e a categoria atual marcada;
  - **Responsável · quem pretende pagar**: os dois avatares como rádio, com quem está logado já marcado;
  - a barra fixa **Salvar despesa**. Ao salvar, a folha fecha e a lista recarrega.
- **Calculadora** (folha empilhada, `Calculadora.png`):
  - título "Calculadora", subtítulo "Valor total da despesa" (ou "Valor da despesa");
  - visor com a expressão ("1.200 + 3.300") e o resultado em reais;
  - teclado 4×5: C, ⌫, ÷, × · 7 8 9 − · 4 5 6 + · 1 2 3 = (duas linhas) · , 0 00;
  - **Usar R$ x** grava os centavos no campo e fecha. Resultado inválido (÷ 0) ou ≤ 0 desabilita o botão;
  - teclado físico no desktop: dígitos, `,` `.` `+ - * /`, Enter, Backspace e Esc.
  - A lógica é a porta do `calculadora.mjs` em `frontend/src/calculadora.ts`. É ajuda de digitação, não regra de negócio, então fica no front (o ADR 0004 cobre a regra derivada).
- **Home**:
  - **"Contas a pagar · N"** e, à direita, "⚠ N atrasadas" (laranja) quando houver;
  - **linha de despesa** (mínimo 76 de altura):
    - o ladrilho da categoria com o **selo do avatar 20 da pessoa efetiva**;
    - o nome, com " · 3/10" na parcela;
    - a meta "[marcador] Pendente · vence 18/12" ou "[meia-lua] Separada · vence 20/12". Atrasada, a frase inteira fica laranja e diz "venceu 10/12";
    - à direita, o **valor efetivo**. **Sem pílula** até a 08;
  - carregando (esqueleto); vazio com o `EstadoVazio` da 04; erro com "Não deu para carregar as contas." e "Tentar de novo";
  - troca de mês recarrega a lista.
- **Folhas**:
  - **empilhadas**: só a de cima responde a Esc, ao véu e ao foco preso; a de baixo fica inerte;
  - **voltar do Android**: abrir uma folha faz `pushState`, e o `popstate` fecha a de cima. Fechar pelo `x`, pelo véu ou pelo Esc consome a entrada do histórico, para o voltar seguinte não ficar "morto".

## Critérios de aceite
- [x] Domínio:
  - única → 1 `Entry`;
  - fixa → 1 `Recurring` sem `Entry`;
  - parcelada de R$ 100,00 em 3 → 33,33 · 33,33 · 33,34, com o mesmo `series_id`, `installment` 1/3..3/3 e datas mensais;
  - 1ª parcela em 31/01/2027 → 28/02 → 31/03;
  - parcelas 1 e 49 → erro;
  - cada regra da tabela de validação dá o seu erro.
- [x] Criar com categoria excluída ou inexistente → `400 invalid_category`, e nada é gravado; responsável fora dos dois → `400 invalid_responsible`.
- [x] O `Commit` da criação não tem transação nem saldo; a parcelada de 48 vai num `Commit` só.
- [x] `GET /api/bills?month=2026-12` de UserA, sobre o seed:
  - despesas Luz, Gás, Sofá (3/10), Streaming e Internet, nessa ordem, e depois o saque Farmácia;
  - Luz, Gás e Sofá com `overdue: true`;
  - Gás com `status: reserved` e `effective_user_id: userA`.
- [x] Mês inválido → 400. Sem sessão → 401 nas duas rotas.
- [x] Calculadora:
  - os casos do `calculadora.mjs` (precedência, operador repetido substitui, no máximo 2 casas, `00`, `,`, `C`, ⌫, ÷ 0 inválido);
  - `1200 + 3300` → "Usar R$ 4.500,00" preenche o campo.
- [x] Formulário:
  - as três frequências mandam o corpo certo;
  - o contador fica entre 2 e 48;
  - "10× de R$ 450,00" e o chip do dia;
  - a categoria vem da folha empilhada;
  - os erros aparecem inline;
  - salvar fecha e recarrega a lista.
- [x] Home:
  - a lista de UserA em dez/2026 aparece na ordem acima, com "3 atrasadas";
  - o Gás aparece em laranja, com meia-lua e o avatar de UserA;
  - "Sofá · 3/10";
  - vazio, carregando e erro.
- [x] Folhas:
  - com a calculadora sobre o formulário, Esc fecha só a calculadora;
  - o voltar do navegador fecha a folha de cima.
- [x] `make test lint` e os testes, check, lint e build do front verdes.

## Plano de testes (TDD)
1. Go `internal/domain/newexpense_test.go`: `PlanExpense`, table-driven (validação, frequências, parcelas, âncora do 31).
2. Go `internal/ledger`: `CreateExpense` com o fake (categoria viva, responsável, o `Change` gravado e nenhum saldo).
3. Go `internal/expense/handler_test.go`: `Create` (códigos e corpos) e `Bills` (o JSON sobre o seed).
4. Go `internal/httpapi/router_test.go`: as duas rotas atrás da sessão.
5. Front:
   - `calculadora.test.ts`;
   - `api/despesas.test.ts`;
   - `componentes/Folha.test.tsx` (empilhada e voltar);
   - `telas/despesa/Calculadora.test.tsx`;
   - `telas/despesa/FormDespesa.test.tsx`;
   - `telas/home/ContasAPagar.test.tsx`;
   - `App.test.tsx`: "+" → Despesa → salvar → a lista recarrega.

## Verificação em dev
- Depois do push e do CI verde:
  - `POST /api/expenses` e `GET /api/bills?month=2026-12` sem cookie → 401;
  - `/` → 200.
- No celular, o dono:
  - lança uma única, uma fixa e uma parcelada, usando a calculadora numa delas;
  - confere a lista de dezembro (e dos meses seguintes, para a fixa e as parcelas);
  - confere o voltar do Android fechando a calculadora antes do formulário.
- `aws dynamodb query` em `EXPENSE` confere as N parcelas da parcelada lançada.

### Resultado (2026-12-17)
- CI `e24e85b` verde (test + deploy).
- Sem cookie: `POST /api/expenses` → 401 e `GET /api/bills?month=2026-12` → 401; `/api/health` e `/` → 200.
- O bundle de dev (`assets/index-B_TM0na1.js`) tem "Salvar despesa", "Toque para calcular", "Contas a pagar" e "Escolher categoria".
- A partição `EXPENSE` de dev tem as 11 do seed (nada lançado ainda).
- Prévia local com a API simulada (Chrome, 375 px): lista de dezembro na ordem do aceite com "3 atrasadas"; calculadora `1200 + 3300` → "Usar R$ 4.500,00"; "10× de R$ 450,00"; o voltar fecha a calculadora, depois o formulário, e não sai do app.
- **Falta o dono**: lançar uma única, uma fixa e uma parcelada no celular, conferir a lista e o voltar do Android, e a `aws dynamodb query` das parcelas.

### Revisão (code-reviewer)
Sem regra violada. Corrigido:
- uma exclusão de categoria no meio da criação agora vira conflito (a criação trava a versão da categoria);
- com folha aberta, o app não procura versão nova, para não recarregar a página e perder o formulário;
- o grupo Responsável ficou sem nome acessível (a `legend` não era filha direta do `fieldset`);
- o Enter da calculadora tomava o Enter dos botões focados;
- a calculadora aceitava valor acima do teto;
- o marcador era lido em dobro na linha.

Aceito: lançar sobe a versão da categoria, e um rename no mesmo instante leva `409` (um `ConditionCheck` no `Commit` ficou anotado no roadmap).

## Perguntas em aberto (seguindo a recomendação; o dono pode trocar os textos)
- Textos não desenhados:
  - "Digite o valor.";
  - "Dê um nome para a despesa.";
  - "Escolha a categoria.";
  - "Escolha a data." (o campo de data foi apagado; acrescentado na implementação);
  - "Não deu para carregar as categorias." com "Tentar de novo" na folha "Escolher categoria" (o mesmo texto de Ajustes);
  - "Essa categoria foi excluída. Escolha outra." (400 `invalid_category`, a lista de categorias recarrega);
  - "Não deu para salvar. Tente de novo.";
  - título da folha "Escolher categoria";
  - "Não deu para carregar as contas." com "Tentar de novo".
- Rótulo do bloco de valor fora da parcelada: "VALOR" (a captura só mostra "VALOR TOTAL", que é o da parcelada).
- Teto do valor: R$ 10.000.000,00. Nome com até 60 caracteres e descrição com até 200.
- Sem categoria cadastrada, a folha "Escolher categoria" mostra "Crie uma categoria em Ajustes." (caso raro: o stage começa com as 10). Trocado na [24](24-nova-categoria-no-lancamento.md): "Nenhuma categoria ainda.", com o botão "Nova categoria".

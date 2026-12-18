# 12 · Home completa (e o Nome no saque)

> Status: feita · Roteiro: [`docs/roadmap.md`](../roadmap.md)

## Objetivo
Fechar a Home: o % da renda no card, o rodapé de Contas a pagar, a pílula de saldo e a home da outra pessoa (com os saques dela só leitura). Antes disso, um ajuste da 11: o saque ganha **Nome** obrigatório, com a descrição opcional, como a despesa e a receita.

## Escopo
- **Parte 0 (ajuste da 11):** o campo Nome no saque, da API ao formulário.
- Card do topo: a barra "As contas usam X% da renda".
- Rodapé de Contas a pagar: Separado · Esperando separação · Pago até agora.
- Pílula de saldo na barra superior da Home, que abre a Gestão.
- Seletor de home ("UserA · você" | "UserB") e a home da outra pessoa, com a faixa e os saques só leitura.
- API: `GET /api/bills?month=…&user=<id>`.

## Fora do escopo
- A Gestão em si (13): a pílula só leva até a aba.
- Gráficos e o cartão de % da renda por pessoa (14).
- O "▾" do seletor de mês na captura (abrir uma lista de meses): o seletor continua com as setas e o toque no nome volta ao mês atual (feature 04).

## Decisões do dono (2026-12-18)
- O saque tem **Nome** obrigatório e **Descrição** opcional, como a despesa e a receita (a 11 saiu só com a descrição, um equívoco do plano). O rótulo é "Nome".
- A faixa da home da outra pessoa usa o **nome**, não o "dela" do design: "Dá para separar e pagar as contas de UserB."

## Referências
- Regras:
  - `docs/produto/luna.md` ("Saque de outra pessoa: só leitura… e a API também as bloqueia"; "% da renda");
  - `CLAUDE.md` (pessoa efetiva define a home, o avatar e o % da renda; o front só soma, ADR 0004).
- Handoff:
  - `04-telas.md` (Home: pílula de saldo, seletor de home, a barra de %, o rodapé; HomeOutro: a faixa e o "Só leitura");
  - `02-dados.md` (% da renda = A pagar ÷ A receber, sem receita "—"; o rodapé soma o A pagar);
  - `dominio.mjs` `resumoHome` (separado, esperandoSeparacao, pago);
  - `06-decisoes.md` (o rodapé);
  - `07-aceite.md` (Home de UserA, Home de UserB vista por UserA);
  - capturas `Main.png` e `HomeOutro.png`.

## Regras

### Parte 0: Nome no saque
- `name`: obrigatório, aparado, de 1 a 60 caracteres (`invalid_name`). `description`: opcional, até 200 (`invalid_description`). As mesmas regras e erros da despesa.
- A lista, o Restituir ("Farmácia · Saúde · 02/12"), o diálogo de excluir ("Excluir “Farmácia”?") e o nome acessível da linha usam o **nome**.
- **Saques antigos**: os de dev foram gravados só com `description`. Na leitura, um saque sem `name` usa a `description` antiga como nome, com a descrição vazia. Sem script e sem regravar nada; o prd ainda não existe e nasce com `name`.
- O seed do handoff tem `descricao: "Farmácia"` no saque: no nosso modelo, vira o **nome**.

### Card do topo: % da renda
- % = A pagar ÷ A receber da pessoa da home (os mesmos totais do card, que já somam pela pessoa efetiva e pelo responsável).
- Texto: "As contas usam" à esquerda e "51,8% da renda" à direita, com uma casa decimal. Sem receita no mês: "—".
- Barra na cor da pessoa da home, cheia até 100% (passar disso não estoura a barra; o número continua certo).

### Rodapé de Contas a pagar
- Somado no front a partir do `/api/month` (ADR 0004: o estado e o valor efetivo vêm prontos), das despesas do mês cuja pessoa efetiva é a da home:
  - **Separado** = Σ do valor efetivo das `reserved` (meia-lua, azul);
  - **Esperando separação** = Σ das `pending` (círculo vazio);
  - **Pago até agora** = Σ das `paid` (check, verde).
- Os três somam o A pagar do card. Saque não entra.
- Fica no fim do cartão da lista (`Main.png`). Com a lista vazia e algo no mês (tudo pago), aparece sob o estado vazio; com o A pagar zerado, não aparece.

### Pílula de saldo
- Na barra superior da Home, à direita: lua, "SALDO" e o valor de `GET /api/balance` (o saldo acumulado até hoje, igual em qualquer mês e em qualquer home).
- O toque abre a Gestão (`/gestao`).
- Recarrega quando algo muda na Home (lançar pelo "+", separar, pagar, restituir, desfazer, editar, excluir).
- Sem resposta: "—".

### Seletor de home e a home da outra pessoa
- Abaixo do seletor de mês: "UserA · você" | "UserB", com avatar e nome. A metade ativa tem o fundo e a borda na cor da pessoa.
- O toque na outra pessoa abre a home dela. A escolha vive na Home: trocar de aba e voltar abre a minha, e o app sempre abre na home de quem está logado.
- Na home da outra pessoa:
  - card, %, rodapé e a folha A receber são dela; a barra de % vai na cor dela;
  - a lista é a dela: `GET /api/bills?month=…&user=<id>`. Ler a home da outra pessoa é permitido (conta conjunta);
  - a **faixa** na cor dela, entre o seletor e o card:
    - ícone `eye`;
    - "Você está vendo a home de UserB";
    - "Dá para separar e pagar as contas de UserB. Os saques são só leitura.";
    - o link "‹ Voltar para a minha home";
  - as despesas mantêm Separar, Pagar e o Detalhe; no Separar, "quem separa" começa em quem está logado (como hoje);
  - **o saque dela é só leitura**: a linha não abre nada, não tem Restituir e mostra "Só leitura" com um cadeado no lugar da pílula. A API já recusa (feature 11).
- O "+" continua lançando com quem está logado como responsável.

### Números de aceite (seed; hoje 16/12/2026; saldo R$ 837,40)
- **Home de UserA:**
  - A pagar R$ 3.365,90 · A receber R$ 6.500,00 · Sobra R$ 3.134,10 · **51,8% da renda**;
  - rodapé: Separado **R$ 250,00** · Esperando separação **R$ 715,90** · Pago até agora **R$ 2.400,00** (somam R$ 3.365,90);
  - a pílula mostra **R$ 837,40** e abre a Gestão.
- **Home de UserB vista por UserA:**
  - A pagar R$ 1.764,00 · A receber R$ 6.000,00 · Sobra R$ 4.236,00 · **29,4%**;
  - lista: Água, Plano pet, Mercado e o saque "Presente da mãe" com "Só leitura" ("Contas a pagar · 4");
  - rodapé: R$ 900,00 · R$ 184,00 · R$ 680,00;
  - a faixa aparece; UserA separa a Água de UserB.
- **Saque:** a Farmácia continua "Farmácia" (seed e dev); salvar sem nome → "Dê um nome para o saque."; descrição com 201 caracteres → `invalid_description`.

## Contrato da API
| Método e rota | Entrada | Saída | Erros |
|---|---|---|---|
| `GET /api/bills` | `month=AAAA-MM`, `user=<id>` opcional (padrão: quem está logado) | a lista, como hoje | `400 invalid_user` (id que não é de um dos dois), `400 invalid_month`, `401` |
| `POST /api/withdrawals` | `{date, name, description, category_id, amount, responsible_user_id}` | `201 {withdrawal}` | `invalid_name`, `invalid_description` (antes `invalid_description` era o da descrição obrigatória), os demais da 11 |
| `PUT /api/withdrawals` | `{id, date, name, description, category_id, amount}` | `200 {withdrawal}` | os mesmos |

O `withdrawal` (em `/api/bills`, `/api/month` e nas ações) ganha `name`; `description` pode vir vazia.

## Dados
- Item `WITHDRAWAL`: atributo novo `name`; `description` vira `omitempty` de fato (opcional). Leitura sem `name` → nome = `description`, descrição vazia.
- O `seed-data.json` é regravado pelo golden (o saque passa a ter `name`).
- Nenhuma transação nem saldo muda.

## Critérios de aceite
- [x] Saque com Nome obrigatório e Descrição opcional, na API e no formulário; a lista, o Restituir e o excluir mostram o nome.
- [x] Um saque gravado sem `name` aparece com a descrição antiga como nome.
- [x] Home de UserA: 51,8% da renda; rodapé R$ 250,00 · R$ 715,90 · R$ 2.400,00.
- [x] Sem receita no mês, o % mostra "—".
- [x] A pílula mostra R$ 837,40, abre a Gestão e recarrega depois de uma ação na lista.
- [x] O seletor troca para a home de UserB: card R$ 1.764,00 · R$ 6.000,00 · R$ 4.236,00 · 29,4%; rodapé R$ 900,00 · R$ 184,00 · R$ 680,00; a faixa com o nome; "Voltar para a minha home" volta.
- [x] Na home de UserB, o "Presente da mãe" mostra "Só leitura", sem Restituir e sem abrir edição; a Água tem Separar e separa.
- [x] `GET /api/bills?user=userB` devolve a lista de UserB; `user=fulano` → `400 invalid_user`; sem cookie → `401`.
- [x] Trocar de aba e voltar abre a minha home.

## Plano de testes (TDD)
1. **Go `internal/domain`:** `PlanWithdrawal`/`PlanEditWithdrawal` com nome vazio, nome com 61 caracteres e descrição com 201 (os erros da despesa); nome e descrição aparados.
2. **Go `internal/store`:** codec com `name`; leitura de um item sem `name`; o golden regravado.
3. **Go `internal/seed`:** o saque Farmácia com `Name` "Farmácia".
4. **Go `internal/expense`:** `name` no JSON e nos corpos; `invalid_name`; `Bills` com `?user=` (outro usuário, inválido, ausente).
5. **Front `src/api`:** `SaqueConta.name`; `contasAPagar(mes, user)`.
6. **Front saque:** `FormSaque` com Nome e Descrição; `LinhaSaque`, `Restituir` e o excluir com o nome; `LinhaSaque` só leitura.
7. **Front Home:**
   - `home/resumo.ts`: os totais, o % e o rodapé de UserA e de UserB;
   - `ResumoMes` com a barra; rodapé; `PilulaSaldo`;
   - `SeletorHome` e a faixa;
   - `ContasAPagar` de UserB;
   - `App.test`: trocar de home, voltar e trocar de aba.

## Verificação em dev
- CI verde (test + deploy).
- Sem cookie, `GET /api/bills?month=2026-12&user=userB` → `401`; `/api/health` e `/` → `200`.
- O bundle tem "Você está vendo a home de" e "Pago até agora".
- O `BALANCE` de dev não muda com o deploy.
- No celular, o dono:
  - vê o % e o rodapé da própria home;
  - toca na pílula e chega à Gestão;
  - abre a home da outra pessoa, separa uma despesa dela e vê o saque dela só leitura;
  - confere que os saques que já tinha continuam com o nome certo e que um saque novo pede Nome.

## Resultado (2026-12-18)
- Prévia local com a API simulada (390 px):
  - a home de UserA igual à `Main.png`: R$ 3.365,90 · R$ 6.500,00 · R$ 3.134,10 · 51,8%, a pílula R$ 837,40 e o rodapé R$ 250,00 · R$ 715,90 · R$ 2.400,00;
  - a home de UserB igual à `HomeOutro.png`: a faixa com o nome, R$ 1.764,00 · R$ 6.000,00 · R$ 4.236,00 · 29,4% (barra rosa), o "Presente da mãe" com "Só leitura" e o rodapé R$ 900,00 · R$ 184,00 · R$ 680,00.
- CI `ee4e38e`: test e deploy (backend e site) passaram; só a espera da invalidação do CloudFront estourou o tempo (a invalidação seguiu sozinha).
- Em dev:
  - `GET /api/bills?month=2026-12&user=userB`, `POST` e `PUT /api/withdrawals` sem cookie → `401`; health e `/` → `200`;
  - o bundle novo tem "Você está vendo a home de", "Voltar para a minha home", "Pago até agora" e "Dê um nome para o saque";
  - os 4 saques antigos continuam só com `description` na tabela (nada foi regravado); o nome vem da leitura compatível;
  - `BALANCE` 300000 = soma das 46 transações (a mudança desde a 11 é uso do app em dev, não o deploy).


Nenhuma regra violada: o saque usa as regras de nome e descrição da despesa, a compatibilidade do codec está testada com o item cru, o `?user=` só lê (agir no saque da outra pessoa continua `403`), o front só soma o que vem pronto (ADR 0004) e os números do aceite batem. Corrigido:
- **(média)** com a lista vazia, o rodapé encostava nas bordas da tela (ficava fora da seção que dá a margem);
- **(média)** testes de ligação: a pílula relê o saldo depois de restituir pela lista (teste pela `Casca`, que quebra se a pílula deixar de receber as mudanças), o rodapé dentro da Home e o rodapé de UserB;
- **(baixa)** a função local `pessoa(id)` da lista sombreava a prop nova `pessoa` (renomeada);
- **(baixa)** a linha do saque só leitura não mostra mais cursor de clique;
- **(baixa)** o resumo sobe para o rodapé com `useMemo`, sem ida e volta por JSON;
- **(baixa)** teste do `invalid_name` vindo da API no "Novo saque".

Achado também na prévia: no fim da rolagem, o "+" cobria o valor do meio do rodapé. A `.casca` ganhou a folga da metade do botão que sobe acima da barra (`docs/ui.md`, Armadilhas).

## Perguntas em aberto
Textos não desenhados, que sigo como recomendação salvo pedido do dono:
- "Dê um nome para o saque." (como "Dê um nome para a despesa.");
- "Só leitura" com cadeado (da captura), e a faixa com o nome (decisão do dono).

Para o dono decidir depois (não muda nada agora): com o mês todo pago, a lista mostra o estado vazio ("Nada lançado em …") e, embaixo, o rodapé com o "Pago até agora". O texto do vazio fica estranho nesse caso; um texto como "Tudo pago em dezembro." resolveria.

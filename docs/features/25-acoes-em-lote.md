# 25 · Separar, pagar e restituir em lote

> Status: feita · Roteiro: [`docs/roadmap.md`](../roadmap.md) (rodada 6)

## Objetivo
No modo seleção, tocar na barra da soma mostra o que dá para fazer com as contas marcadas (separar, pagar, restituir) e faz tudo de uma vez, com uma confirmação. Hoje a seleção só soma: para separar cinco contas é preciso abrir e confirmar cinco folhas.

## Escopo

### O que o dono respondeu (2026-12-26)
- **Aviso**: "Não dá para desfazer em lote, só uma conta de cada vez." O Desfazer de cada conta continua como é.
- **Quem separa**: o modal pergunta uma vez, com quem está logado marcado; vale para o lote todo.
- **Conta que mudou no meio**: tudo ou nada. Nada é gravado, o app avisa e atualiza a lista.
- **Depois**: sai da seleção.

### Comportamento
1. **Barra**: com ao menos uma ação possível, mostra o ícone `ChevronUp` e a área da contagem e do total vira botão. O x continua separado. Sem ação possível, a barra fica como antes.
2. **Folha "Ações da seleção"**: uma linha por ação possível, cada uma só com as contas a que se aplica: quantas são, a ação e a soma delas.
3. **Confirmação** (diálogo no centro, no lugar da folha): título com a quantidade, de onde vem o valor, "Quem está separando" (só em Separar), a prévia do saldo, o aviso e Cancelar | a ação com o valor. Cancelar volta à seleção, ainda marcada.
4. **Deu certo**: fecha, sai da seleção e recarrega a lista, o card e a pílula do saldo.
5. **Falhou**: o aviso aparece no diálogo. Se foi mudança, a lista recarrega por trás.

### Recomendações aprovadas com o plano
- **Contas sem ação são explicadas na folha.** Sem isso, "5 selecionadas" na barra e 3 nas linhas parece erro.
- **Até 30 contas por ação**: a gravação única do DynamoDB aceita 100 itens, e cada conta usa até 3 (a conta, a transação e o modelo da fixa).

### Pelas regras que já existem
- **Valores**: os sugeridos nas folhas de uma conta só (o previsto ao separar, o separado ao pagar, o que falta ao restituir). São a soma que a barra já mostra. Para outro valor, a ação é conta por conta.
- **Saque da outra pessoa**: só leitura. Entra na soma, mas não em Restituir, e a API recusa.
- **Conta paga** (tela de Despesas): entra na soma, sem ação.
- **Despesa da outra pessoa**: qualquer um dos dois separa e paga.
- Vale na Home e na tela de Despesas, que têm a mesma seleção.

### Textos novos (aprovados)
- Botão da barra (leitor de tela): "Ações da seleção". Folha: **"Ações da seleção"**.
- Linhas: **"3 selecionadas · Separar R$ 715,90"**, "… Pagar …", "… Restituir …" ("1 selecionada" no singular).
- Nota: **"1 fica de fora: conta paga ou saque da outra pessoa."** / **"N ficam de fora: conta paga ou saque da outra pessoa."**
- Títulos: **"Separar 3 contas?"**, **"Pagar 2 contas?"**, **"Restituir 1 saque?"** (e os outros singulares e plurais).
- Subtítulos: **"Cada uma pelo valor previsto."**, **"Cada uma pelo valor separado."**, **"Cada um pelo que falta devolver."**
- Aviso: **"Não dá para desfazer em lote, só uma conta de cada vez."** / no saque, **"Não dá para desfazer em lote, só um saque de cada vez."**
- Mudou no meio: **"Alguma dessas contas mudou, e nada foi feito. Feche e marque de novo."** / no saque, **"Algum desses saques mudou, e nada foi feito. Feche e marque de novo."**
- Limite: **"Escolha até 30 de cada vez."** Falha: "Não deu para separar. Tente de novo." (já existia).

## Fora do escopo
- Desfazer em lote; editar valores no lote; separar e pagar num toque só.
- "Selecionar tudo"; excluir ou mudar a categoria em lote.
- Seleção na Gestão e no Histórico.

## Referências
- Regras: `docs/produto/luna.md` (Separar, Pagar, Saque, Selecionar e somar), `CLAUDE.md` (transações imutáveis; saldo na mesma escrita).
- [08](08-separar-pagar-desfazer.md), [11](11-saque.md), [22](22-selecionar-e-somar.md), [23](23-tela-de-despesas.md). [ADR 0008](../decisions/0008-lote-num-commit-so.md).
- Handoff: não desenhado. Segue a folha do "+" (as linhas), o `Separar.png` (quem separa, a prévia) e o `Alcance.png` (o diálogo).

## Contrato da API
| Método e rota | Entrada | Saída | Erros |
|---|---|---|---|
| `POST /api/expenses/reserve/batch` | `{user_id, items: [{id, amount}]}` | `200 {count}` | os do `reserve` + `400 invalid_batch` |
| `POST /api/expenses/pay/batch` | `{items: [{id, amount}]}` | `200 {count}` | os do `pay` + `400 invalid_batch` |
| `POST /api/withdrawals/repay/batch` | `{items: [{id, amount}]}` | `200 {count}` | os do `repay` + `400 invalid_batch` |

- `invalid_batch`: vazio, mais de 30 ou a mesma conta duas vezes. Qualquer erro vale para o lote inteiro: nada é gravado.
- O front manda os valores que o dono confirmou; o servidor grava exatamente esses ou recusa.
- Resposta perdida e nova tentativa não duplicam: o estado já mudou e a API recusa.

## Dados
Nenhum atributo novo. Cada lote é uma `TransactWriteItems`: as contas (com a versão lida), uma transação por conta e o saldo com a soma.

## Critérios de aceite
Números do seed em 16/12/2026, saldo R$ 837,40.

- [x] Na home de UserA com tudo marcado, a folha mostra: 3 · Separar R$ 715,90 (Luz, Sofá, Streaming); 2 · Pagar R$ 250,00 (Gás, Internet); 1 · Restituir R$ 50,00 (Farmácia).
- [x] Só pendentes marcadas: só Separar. Só paga e saque da outra pessoa: a barra não é botão.
- [x] Separar as três leva o saldo a R$ 1.553,30; pagar as duas, a R$ 587,40; restituir a Farmácia, a R$ 887,40. Cada lote é uma escrita só.
- [x] Uma conta do lote que já mudou: nada é gravado, o aviso aparece e a lista recarrega com o diálogo aberto.
- [x] Saque da outra pessoa no lote: a API recusa o lote inteiro.
- [x] A mesma conta duas vezes (inclusive pelo ID de fantasma e pelo gravado), lista vazia e 31 contas: `400 invalid_batch`.
- [x] Dois lotes simultâneos com uma conta em comum: um grava, o outro recebe conflito.
- [x] "Quem está separando" vem com quem está logado, e a escolha vale para todas.
- [x] Cancelar mantém as marcadas; dar certo sai da seleção e recarrega a lista, o card e a pílula.
- [x] O voltar fecha uma camada por vez: o diálogo ou a folha, e depois a seleção.
- [x] O `<output>` da barra é o mesmo nó com e sem ação; toques ≥ 44 px.

## Plano de testes (TDD)
1. Go `internal/ledger/batch_test.go`: os lotes, os erros sem gravar nada, o modelo travado uma vez só, a corrida.
2. Go `internal/expense/batch_test.go` e `internal/httpapi`: rotas, erros, 30 itens com ID longo dentro do limite do corpo.
3. Front `src/telas/home/lote.test.ts`: as ações a partir das marcadas.
4. Front `src/api/*.test.ts`: os três pedidos e os erros.
5. Front `src/componentes/BarraSelecao.test.tsx`: com e sem ação.
6. Front `src/telas/home/Lote.test.tsx`: a folha e o diálogo.
7. Front `ContasAPagar.test.tsx` e `Despesas.test.tsx`: o fluxo completo.

## Verificação em dev
Com o dono logado (a senha é dele), em 390 px:
- lançar duas contas de teste, marcar as duas, separar e depois pagar em lote; conferir o saldo e o Histórico;
- desfazer uma a uma e apagar as contas de teste.

Em 2026-12-26 foi conferido em dev só o que não pede login (site publicado com a versão nova, API no ar e as três rotas recusando sem sessão); o fluxo das ações rodou no navegador com a API simulada (ver as notas). O dono mandou fechar e publicar em prd.

## Perguntas em aberto
Nenhuma.

## Notas da implementação
- **Pedidos num arquivo só** (`src/api/lote.ts`), e não divididos entre `despesas.ts` e `saques.ts`: o mapa de erros é um.
- **Ícones das linhas**: a lua do saldo (separar), o check (pagar) e a mão com moedas do saque (restituir), nas cores das pílulas.
- **As linhas da folha em duas alturas** ("3 selecionadas" em cima, "Separar R$ 715,90" embaixo), sem o "·" da lista de textos: é o formato das linhas do "Novo lançamento".
- **Valor editado pela outra pessoa no meio do caminho** (achado da revisão): vale o valor confirmado, sem aviso. É o contrato acima e o que as folhas de uma conta já fazem; só o estado que mudou recusa o lote.
- **A falha também recarrega a lista** (achado da revisão): se a rede cai depois de gravar, a lista mostra o que aconteceu. Tentar de novo não duplica: a API recusa.
- **Diálogo fechado com o pedido em curso** (Esc ou voltar): a resposta só recarrega a lista. A seleção fica como estiver, porque já pode ser outra.
- **Verificado no navegador** (2026-12-26, API simulada com o seed, 390 e 360 px): as três ações e os saldos dos critérios, cancelar, o voltar camada por camada, o 409 com a lista recarregando por trás, o 500, o voltar com o pedido em curso, a home de UserB e a tela de Despesas com a paga e o saque da outra pessoa.

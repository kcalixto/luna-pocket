# 13 · Gestão

> Status: feita · Roteiro: [`docs/roadmap.md`](../roadmap.md)

## Objetivo
A aba Gestão mostra a conta conjunta inteira:
- o saldo reservado e de onde ele vem;
- quanto cada um já separou;
- os totais do mês;
- as despesas em aberto e os saques a restituir dos dois, com as mesmas ações da Home.

## Escopo
- Card do saldo com a composição e os chips de separado por pessoa.
- Totais do mês: Receitas, Despesas e Saques.
- "Despesas em aberto · N" dos dois, com a linha recolhível "N pagas este mês".
- "Saques a restituir · N" dos dois, com a linha recolhível "N restituídos este mês" (decisão do dono, não desenhada).
- API:
  - `/api/month` passa a devolver saldo, composição e separado por pessoa;
  - `/api/bills?user=all` devolve as contas dos dois.

## Fora do escopo
- Gráficos (14).
- Toque nos totais: não está desenhado, então não abre nada.
- Saldo no fim de um mês passado (D1: o saldo é sempre o acumulado até hoje).

## Decisões do dono (2026-12-18)
- As listas da Gestão (despesas em aberto e saques a restituir) seguem **a regra da Home** (D3): no mês atual também entram as despesas atrasadas e os saques pendentes de meses anteriores. Os **totais** continuam só do mês.
- Os saques restituídos por inteiro aparecem numa **linha recolhível** sob "Saques a restituir". Isso resolve o item do roteiro "Desfazer a restituição final": um saque quitado volta a ter onde abrir o Editar saque, que tem o desfazer.

## Referências
- Regras (`CLAUDE.md`):
  - saldo acumulado (D1) e a composição;
  - pessoa efetiva e valor efetivo;
  - saque da outra pessoa é só leitura;
  - ADR 0004: o front só soma o que vem pronto.
- Handoff:
  - `reference/capturas/Gestao.png` e `04-telas.md` → Gestão;
  - `02-dados.md` (composição do saldo, Gestão);
  - `dominio.mjs` (`composicaoSaldo`, `totaisGestao`, `separadoPorPessoa`);
  - `07-aceite.md` → Gestão.
- Código que já existe:
  - `domain.Composition` e `domain.ReservedByUser` (`backend/internal/domain/balance.go`), calculados no `ledger.Month`;
  - `domain.BillsToPay` (`backend/internal/domain/bills.go`).

## Regras

### Card do saldo
- Lua, "SALDO RESERVADO · CONTA CONJUNTA", o saldo em destaque e "Dinheiro separado para as contas. Receitas não entram aqui.".
- O saldo é o materializado, acumulado até hoje. Não depende do mês selecionado (D1).
- Composição, que também é acumulada e soma o saldo. Cada linha leva o marcador de estado (forma + cor):
  - meia-lua: **"Separado, aguardando pagamento"**, com `+R$ x`. Embaixo, um chip por pessoa (avatar, nome e valor do `reserved_by_user`);
  - tracejado: **"Saques a restituir"**, com `−R$ x`;
  - lua: **"Sobras de contas pagas"**, com `+R$ x`. É o rótulo genérico que o handoff pede no lugar do "Sobra de novembro" da captura.

### Totais do mês
Três linhas num cartão, somadas pelo front a partir do `/api/month` (só o mês):
- **Receitas**: ícone `arrow-up-right` em verde, o total do mês e o detalhe "UserA R$ x · UserB R$ y" (receitas por responsável).
- **Despesas**: ícone `arrow-down-right` em vermelho, Σ valor efetivo e o detalhe "pagas R$ x · abertas R$ y".
- **Saques**: ícone `hand-coins` em verde-água, Σ valor e o detalhe "restituído R$ x · falta R$ y".

### Despesas em aberto · N ("dos dois")
- As despesas não pagas dos dois vêm do `GET /api/bills?month=…&user=all`: a regra da Home, sem o filtro de pessoa, com atrasadas primeiro e depois por vencimento.
- Cada linha é a `LinhaDespesa` da Home: o avatar da pessoa efetiva, Separar ou Pagar, e o toque abre o Detalhe. Vale para a despesa de qualquer um dos dois.
- Por último vem a linha recolhível **"N pagas este mês"**:
  - o marcador de paga, os avatares de quem pagou e o total;
  - um chevron que gira, com `aria-expanded`;
  - aberta, mostra as despesas pagas do mês (`/api/month`), em ordem de data, com o meta "Paga · 05/12"; o toque abre o Detalhe, que tem o desfazer;
  - sem pagas no mês, a linha não aparece.
- Lista vazia, sem pagas: "Nenhuma despesa em aberto.".

### Saques a restituir · N
- Os saques pendentes dos dois, do mesmo `user=all`: a regra da Home, por data.
- O meu tem Restituir e abre o Editar saque. O do outro é só leitura (`LinhaSaque soLeitura`: sem botão e sem abrir).
- Por último vem a linha recolhível **"N restituídos este mês"**:
  - o total, com `aria-expanded`;
  - aberta, mostra os saques do mês com `remaining = 0`. O meu abre o Editar saque, com o desfazer da última restituição; o do outro é só leitura;
  - só aparece se houver algum.
- Lista vazia, sem restituídos: "Nenhum saque a restituir.".

### Estados e recarga
- Carregando e erro com "Tentar de novo", como na Home.
- Separar, pagar, desfazer, restituir, editar ou excluir recarrega a Gestão inteira e a pílula. A `Casca` sobe `mudancas`, como na Home.
- Lançar pelo "+" recarrega pela `versao`.

### Números de aceite (seed; hoje 16/12/2026)
- Saldo **R$ 837,40**:
  - Separado, aguardando pagamento +R$ 1.150,00, com chips UserA R$ 250,00 e UserB R$ 900,00;
  - Saques a restituir −R$ 350,00;
  - Sobras de contas pagas +R$ 37,40.
- Totais:
  - Receitas R$ 12.500,00 (UserA R$ 6.500,00 · UserB R$ 6.000,00);
  - Despesas R$ 5.129,90 (pagas R$ 3.080,00 · abertas R$ 2.049,90);
  - Saques R$ 500,00 (restituído R$ 150,00 · falta R$ 350,00).
- Despesas em aberto · **8**, na ordem: Luz, Gás, Sofá, Streaming, Internet, Água, Plano pet, Mercado.
- "**2 pagas este mês** · R$ 3.080,00", que aberta mostra Aluguel e Condomínio.
- Saques a restituir · **2**: Farmácia (Restituir) e Presente da mãe (Só leitura).
- O seed não tem saque restituído, então a linha de restituídos não aparece. Nos testes do front, um saque quitado a faz aparecer.

## Contrato da API
| Método e rota | Entrada | Saída | Erros |
|---|---|---|---|
| `GET /api/month?month=AAAA-MM` | | como antes, mais `balance`, `composition: {reserved_awaiting, withdrawals_to_repay, paid_leftovers}` e `reserved_by_user: {<user_id>: centavos}` (os dois, com 0 quando não há) | `400 invalid_month`, `401` sem sessão |
| `GET /api/bills?month=AAAA-MM&user=all` | `user=all` | as contas dos dois, na regra da Home, com as despesas em ordem única (atrasadas, vencimento) e depois os saques por data | `400 invalid_user` para outro id desconhecido, `401` sem sessão |

## Dados
Nada muda na tabela. A composição e o separado por pessoa já são calculados no ledger, a partir das despesas registradas e dos saques. Só passam a sair no JSON.

## Critérios de aceite
- [x] `/api/month` no seed: `balance` 83740, `composition` 115000 / 35000 / 3740, `reserved_by_user` userA 25000 e userB 90000.
- [x] `/api/bills?user=all` no seed: 8 despesas na ordem do aceite e depois Farmácia e Presente da mãe. `user=fulano` → `400 invalid_user`.
- [x] A Gestão mostra o card do saldo com os números do aceite, os chips e os três rótulos.
- [x] Os totais do mês batem com o aceite.
- [x] Despesas em aberto · 8, com Separar e Pagar. A linha "2 pagas este mês · R$ 3.080,00" abre e fecha (`aria-expanded`) e mostra Aluguel e Condomínio.
- [x] Saques a restituir · 2: Farmácia com Restituir; Presente da mãe com "Só leitura", sem botão.
- [x] Com um saque quitado no mês, aparece "1 restituído este mês". O meu abre o Editar saque; o do outro é só leitura.
- [x] Uma ação na Gestão recarrega os números e a pílula da Home.
- [x] A Home não muda (os testes dela continuam verdes).

## Plano de testes (TDD)
1. Go `internal/expense/month_test.go`: os campos novos no seed.
2. Go `internal/domain/bills_test.go`: os dois juntos no seed, em ordem. `internal/ledger` e `internal/expense/handler_test.go`: `user=all` e `invalid_user`.
3. Front `src/telas/gestao/totais.test.ts`: os totais do aceite.
4. Front: extrair as folhas da `ContasAPagar` para um componente reusável, com os testes da Home verdes antes e depois.
5. Front `src/telas/gestao/Gestao.test.tsx`: card, totais, as listas, as linhas recolhíveis, só leitura, recarga depois de uma ação, carregando e erro.
6. Front `src/App.test.tsx`: a pílula abre a Gestão com o saldo; uma ação na Gestão relê a pílula.

## Verificação em dev
- `GET /api/month?month=2026-12` e `GET /api/bills?month=2026-12&user=all` sem cookie → `401`; health e `/` → `200`.
- O bundle tem "Saldo reservado · conta conjunta" (a caixa alta vem do CSS) e "pagas este mês".
- `BALANCE` = soma das transações (a feature não grava nada).

## Resultado (2026-12-18)
- Prévia local com a API simulada (390 px), comparada com o `Gestao.png`:
  - o card com R$ 837,40, +R$ 1.150,00 (chips UserA R$ 250,00 · UserB R$ 900,00), −R$ 350,00 e +R$ 37,40;
  - os totais com R$ 12.500,00 · R$ 5.129,90 · R$ 500,00;
  - Despesas em aberto · 8 e "2 pagas este mês · R$ 3.080,00", que abre com Aluguel e Condomínio ("Paga · 05/12");
  - Farmácia com Restituir, Presente da mãe com "Só leitura" e, com um saque quitado na prévia, "1 restituído este mês", que abre com o selo "Restituído".
- CI `91a035a` verde (test + deploy, com a invalidação do CloudFront dentro do tempo dessa vez).
- Em dev:
  - `GET /api/month` e `GET /api/bills?user=all` sem cookie → `401`; health e `/` → `200`;
  - o bundle novo tem "Saldo reservado · conta conjunta", "Sobras de contas pagas", "pagas este mês" e "restituídos este mês";
  - `BALANCE` 60000 = soma das 58 transações (a feature não grava nada; a mudança desde a 12 é uso do app em dev).


Nenhuma regra violada. A composição e o separado por pessoa vêm do ledger (acumulados, D1); o `AllUsers` só tira o filtro de pessoa (a regra D3 e a ordem são as da Home); o front só soma o que vem pronto (ADR 0004); os números do aceite batem. Corrigido:
- **(média)** a sobra de contas pagas negativa (pagar mais que o separado) saía "+-R$ 12,60"; agora "−R$ 12,60" (`sempreComSinal` em `telas/home/sinal.ts`), com teste;
- **(baixa)** o `aria-controls` da linha recolhível apontava para uma lista que só existe aberta;
- **(baixa)** o separador entre a linha recolhível e a lista aberta perdia para o `.cartao-contas .lista-contas`;
- **(baixa)** o saldo em 46 px, como no `04-telas.md`; o texto da verificação em dev ("Saldo reservado · conta conjunta"; a caixa alta é do CSS);
- testes da recarga pela `versao` e do selo "Restituído".

Achado na prévia: o rótulo do saldo quebrava em duas linhas e os chips por pessoa ficavam um embaixo do outro; ajustados para ficar como no `Gestao.png`.

Para o dono saber (conforme a spec): um saque de um mês anterior que aparece em dezembro pela D3 sai das listas de dezembro quando é quitado; o desfazer dele fica na linha "restituídos" do mês dele (os restituídos são os do mês, como os totais).

## Perguntas em aberto
Nenhuma: as duas dúvidas (regra das listas e os restituídos) foram respondidas pelo dono.

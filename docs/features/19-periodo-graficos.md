# 19 · Período nos Gráficos

> Status: feita · Roteiro: [`docs/roadmap.md`](../roadmap.md) (rodada 2, respostas 11 a 14)

## Objetivo
Nos Gráficos, recortar o mês do seletor em um período de dias (de X a Y) e ver todos os cartões só com o que tem data nesse período.

## Escopo
- **Chip "Período"**, primeiro da fileira de chips, nas três abas (Despesas, Saques, Receitas).
  - Um período só vale para as três abas.
  - Valor no chip: "Mês inteiro" (padrão), "5 a 15 de dez." ou, quando De e Até são o mesmo dia, "15 de dez.".
  - O chip fica aceso (estilo `ativo` do `ChipFiltro`) quando o período não é o mês inteiro.
- **Folha "Período"** (`Folha`):
  - dois campos de data, **De** e **Até**, presos ao mês do seletor (`min` = dia 1, `max` = último dia);
  - ao abrir, eles vêm com o período atual (o mês inteiro: do dia 1 ao último);
  - **"Aplicar"** aplica e fecha. Com De depois de Até, fica desligado e o campo Até mostra "A data inicial vem depois da final.". Campo vazio também desliga;
  - **"Mês inteiro"** volta ao padrão e fecha;
  - Esc, véu e `x` fecham sem mudar nada.
- **O que o período recorta**, sempre pela `date` do lançamento ("mês de um lançamento = mês da data dele"; nunca a data da separação nem a do pagamento):
  - **Despesas**: o anel e a legenda;
  - **Saques**: o anel, a legenda e "Cada saque, dividido". O que voltou e o que falta continuam sendo os de **hoje**, como a API manda (resposta 14);
  - **Receitas**: o anel e a legenda;
  - **% da renda**: A pagar e A receber de cada um só com as despesas e receitas do período (resposta 13). O texto troca "da receita do mês" por "da receita do período" quando há recorte.
- **Rótulo e vazio do anel**:
  - o rótulo usa o período no lugar do nome do mês: `despesas · 5 a 15 de dez.`, `saques · …`, `restituído · …`, `receitas · …`. "falta restituir" não muda;
  - sem nada no período e sem outro filtro: "Nada lançado de 5 a 15 de dez." (com o mês inteiro continua "Nada lançado em dezembro.", como hoje).
- **Opções do chip Categoria**: saem dos lançamentos do período. Uma categoria escolhida que não aparece no período vale como "Todas", como já acontece ao trocar de mês.
- **Trocar de mês** volta ao mês inteiro (resposta 12). O período guarda o mês dele e só vale nesse mês; não é preciso efeito.
- O período vive enquanto se está em Gráficos, como os outros filtros. Sair da aba e voltar começa do mês inteiro.

## Fora do escopo
- Período que atravessa meses, atalhos ("última semana") e período na Home ou na Gestão.
- Saque sem devolução (20).
- Backend: nada muda. O `/api/month` já traz cada lançamento com `date`, e recortar por data é filtro, que mora no front ([ADR 0004](../decisions/0004-regra-derivada-no-backend.md)).

## Referências
- Regras: `CLAUDE.md` ("Mês de um lançamento = mês da data dele"; "o front só soma, agrupa e filtra"). `docs/produto/luna.md:128` ("Período: sempre um mês") continua valendo: o recorte é **dentro** do mês, e só nos Gráficos. A nota vai para o `luna.md` ao fechar.
- Handoff: `Graficos.png`, `GraficosSaques.png`, chip de filtro em `03-design-system.md`. A folha de período não está desenhada: segue o visual dos campos do `FormDespesa` (`linha-campo` com o ícone `Calendar`) e os botões das outras folhas.
- Código: `frontend/src/telas/graficos/` (`Graficos.tsx`, `agrupar.ts`, `PctRenda.tsx`, `CadaSaque.tsx`, `ChipFiltro`, `FolhaFiltro`); `resumoHome` em `telas/home/resumo.ts`; o rótulo de dia com `Intl` em `telas/historico/agrupar.ts`.

## Contrato da API
Sem mudança. Usa `GET /api/month?month=` como hoje.

## Dados
Sem mudança.

## Critérios de aceite
Números das fixtures de dezembro do seed (`telas/gestao/fixtures-teste.ts`, hoje 16/12/2026). Mês inteiro, para comparar: despesas R$ 5.129,90; % da renda UserA 51,8% e UserB 29,4%.

- [x] **Chip**: abre em "Período Mês inteiro", apagado, nas três abas. Depois de aplicar de 1 a 15 fica "Período 1 a 15 de dez.", aceso, e continua assim ao trocar de aba. De 6 a 6 mostra "6 de dez.".
- [x] **Folha**: abre com De 2026-12-01 e Até 2026-12-31, com `min` e `max` iguais a esses. De 15 e Até 10 desligam o "Aplicar" e mostram "A data inicial vem depois da final.". "Mês inteiro" volta ao padrão. Esc fecha sem mudar.
- [x] **Despesas de 1 a 15 de dez.**:
  - total no centro **R$ 3.870,00**, com o rótulo "despesas · 1 a 15 de dez.";
  - legenda: Moradia R$ 3.080,00 · Móveis R$ 450,00 · Contas da casa R$ 340,00;
  - Streaming (18), Internet (20), Água (22), Plano pet (25) e Mercado (28) ficam fora. Gás (data 14, separado no dia 13) entra pela data dele.
- [x] **% da renda de 1 a 15 de dez.**: UserA **49,1%** (R$ 3.190,00 de R$ 6.500,00) e UserB **11,3%** (R$ 680,00 de R$ 6.000,00), com "da receita do período" no texto.
- [x] **De 10 a 15 de dez.**:
  - despesas R$ 790,00 (Móveis R$ 450,00 · Contas da casa R$ 340,00);
  - o chip Categoria oferece só Todas, Contas da casa e Móveis;
  - com Moradia escolhida antes, a categoria vale como Todas;
  - receitas: só a de R$ 800,00 de UserB (dia 12). % da renda: UserA "—" (R$ 790,00 de R$ 0,00), UserB 0,0%.
- [x] **Saques**:
  - de 1 a 5 de dez., só Farmácia: total R$ 200,00; "Cada saque, dividido" mostra Restituído R$ 150,00 e Pendente R$ 50,00 (os de hoje);
  - Estado Pendente: "falta restituir" R$ 50,00;
  - de 10 a 15 de dez.: "Nada lançado de 10 a 15 de dez." e "Nenhum saque com esses filtros.".
- [x] **Vazio**: despesas de 16 a 17 de dez. dão "Nada lançado de 16 a 17 de dez.". Com outro filtro, "Nada para mostrar com esses filtros." como hoje.
- [x] **Trocar de mês** (dezembro com período → janeiro) volta para "Mês inteiro", e voltar a dezembro não traz o período de volta.
- [x] Toques ≥ 44 px, rótulos nos campos De e Até, e o erro ligado ao campo (`aria-describedby`).

## Plano de testes (TDD)
1. Front `src/telas/graficos/periodo.test.ts`, table-driven:
   - `noPeriodo(xs, periodo)`: inclui os limites e, sem período, devolve tudo;
   - `rotuloPeriodo(periodo)`: "Mês inteiro", "1 a 15 de dez.", "6 de dez.";
   - `limitesDoMes('2026-12')`: 2026-12-01 a 2026-12-31, e 2027-02 termina no dia 28.
2. Front `src/telas/graficos/FolhaPeriodo.test.tsx`: campos com valor, `min` e `max`, Aplicar, o erro e o botão desligado com De depois de Até, Mês inteiro e Esc.
3. Front `src/telas/graficos/Graficos.test.tsx`: os critérios acima com o `MES_API` (chip, despesas, % da renda, categorias, saques, vazio e troca de mês com `rerender`).
4. CSS da folha (campos e botões). Se entrar animação, ela ganha a linha no bloco `reduce`.

## Verificação em dev
- CI verde no push da `development`.
- O bundle tem "Período" e "A data inicial vem depois da final.".
- No celular, em Gráficos de dezembro em dev: escolher de 1 a 15 e conferir que o total das despesas e o % da renda mudam e que o chip fica aceso; trocar de mês volta para "Mês inteiro".

## Perguntas em aberto
Nenhuma: o escopo é o das respostas 11 a 14. Decisões de tela que o handoff não cobre, para o dono aprovar junto com esta spec:
- **Textos**: "Período", "Mês inteiro", "De", "Até", "Aplicar", "A data inicial vem depois da final.", "Nada lançado de X a Y." (num dia só, "Nada lançado em 6 de dez.") e "da receita do período".
- **Um período para as três abas** (os outros filtros são por aba). Recomendação: um só, porque é o recorte de tempo da tela inteira.
- **Campos de data nativos** (`type="date"`, como nos formulários), sem calendário próprio.

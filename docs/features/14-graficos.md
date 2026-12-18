# 14 · Gráficos

> Status: em andamento · Roteiro: [`docs/roadmap.md`](../roadmap.md)

## Objetivo
A aba Gráficos mostra para onde vai o dinheiro do mês:
- despesas, saques e receitas por categoria, num anel com legenda e filtros;
- o % da renda de cada um;
- cada saque dividido entre o que já voltou e o que falta.

## Escopo
- Segmentado Despesas | Saques | Receitas.
- Chips de filtro por aba, que abrem uma folha com as opções.
- Anel por categoria com o total no centro, e a legenda com ladrilho, valor, barra e %.
- Cartão "% da renda" (aba Despesas) e cartão "Cada saque, dividido" (aba Saques).
- Vazio, carregando e erro.

## Fora do escopo
- Mudança no backend: tudo vem pronto do `GET /api/month`.
- Toque numa fatia ou numa linha da legenda: não está desenhado, então não abre nada.
- Comparar meses ou ver evolução no tempo (fora do MVP).

## Decisões do dono (2026-12-18)
- Tocar num chip de filtro abre uma **folha com as opções em rádio grande**. Escolher aplica e fecha.
- No filtro Categoria aparecem **só as categorias com lançamento no mês**, na aba aberta.

## Referências
- Regras:
  - `CLAUDE.md`: pessoa efetiva, valor efetivo, saque (o que voltou e o que falta);
  - ADR 0004: o front só filtra, agrupa e soma.
- Handoff:
  - `reference/capturas/Graficos.png` e `GraficosSaques.png`;
  - `04-telas.md` → Gráficos e `02-dados.md` → Gráficos;
  - `03-design-system.md` (Chip de filtro, Segmentado, Diálogo com rádio grande);
  - `06-decisoes.md` (o gráfico de Receitas segue o padrão, sem tela própria);
  - `dominio.mjs` (`graficoDespesas`, `graficoSaques`, `graficoReceitas`, `pctRenda`);
  - `07-aceite.md` → Gráficos.

## Regras

### Segmentado e filtros
- **Despesas | Saques | Receitas**, começando em Despesas. O item ativo fica em superfície 2 com contorno (`aria-pressed`).
- Chips "Rótulo Valor ▾" (altura ≥ 44 de toque, raio 18). O chip ativo, com filtro diferente de "Todos", tem fundo e borda luar. Filtros de cada aba:
  - **Despesas**: Pessoa (a efetiva), Categoria, Status (Todos, Pendente, Separada, Paga);
  - **Saques**: Pessoa (o responsável), Categoria, Estado (Todos, Pendente, Restituído);
  - **Receitas**: Pessoa (o responsável), Categoria.
- As opções de Pessoa são Todos e os dois usuários. As de Categoria são Todas e as categorias com lançamento no mês naquela aba, em ordem de nome.
- Tocar no chip abre uma folha com o título do filtro ("Pessoa", "Categoria", "Status", "Estado") e as opções com o visual do rádio grande. Escolher aplica e fecha. As opções são botões (`aria-pressed`): tocar na já marcada também fecha, e as setas do teclado não aplicam uma opção a cada passo.
- Trocar para um mês em que a categoria filtrada não tem lançamento: o filtro vale como Todas (o chip não fica ativo à toa).
- Os filtros de cada aba ficam guardados enquanto se está em Gráficos (trocar de segmentado não os perde). Sair da aba Gráficos volta tudo ao padrão.

### Anel e legenda
- Agrupa por categoria o que passa nos filtros. A ordem é a do valor, do maior para o menor; as categorias com valor zero ficam de fora. O valor somado é:
  - **despesas**: o valor efetivo;
  - **saques**: com Pendente, o que **falta**; com Restituído, o que **voltou**; sem filtro, o valor. Um saque de R$ 200 com R$ 150 devolvidos soma R$ 50 em Pendente e R$ 150 em Restituído;
  - **receitas**: o valor.
- O anel é um SVG feito à mão (sem biblioteca nova), com uma fatia por categoria na cor dela. É decorativo (`aria-hidden`): quem informa é a legenda.
- No centro ficam o total e um rótulo:
  - "despesas · dezembro";
  - "saques · dezembro", "falta restituir" (Pendente) ou "restituído · dezembro" (Restituído);
  - "receitas · dezembro".
- A legenda tem uma linha por categoria: ladrilho (ícone e cor), nome, valor, barra (% do total, na cor da categoria) e o % com uma casa ("60,0%").

### % da renda (só na aba Despesas)
- Título "% da renda" e o texto "Quanto as despesas de cada um (pela pessoa efetiva) consomem da receita do mês.".
- Uma linha por pessoa: avatar, nome, "R$ x de R$ y" (A pagar de A receber, como na Home), o % grande e uma barra na cor da pessoa (cheia até 100%). Sem receita, "—".
- **Não** depende dos filtros.

### Cada saque, dividido (só na aba Saques)
- Título "Cada saque, dividido" e o texto "Um saque de R$ 200 com R$ 150 devolvidos soma R$ 50 em Pendente e R$ 150 em Restituído.".
- Um saque do mês por linha, em ordem de data:
  - ladrilho tracejado com o selo do responsável, nome e valor;
  - uma barra com a parte restituída cheia (verde-água) e a pendente hachurada;
  - "Restituído R$ x" e "Pendente R$ y".
- Segue os filtros Pessoa e Categoria. Com Estado Pendente, só os que ainda têm falta; com Restituído, só os que têm algo devolvido.

### Vazio, carregando e recarga
- Sem nada para somar:
  - o anel e a legenda dão lugar a "Nada lançado em dezembro.", quando não há filtro ativo;
  - ou a "Nada para mostrar com esses filtros.", quando há.
- Carregando e erro com "Tentar de novo", como na Home.
- Recarrega com o mês e com a `versao` (lançar pelo "+").

### Números de aceite (seed, dezembro)
- **Despesas sem filtro**: total R$ 5.129,90 ("despesas · dezembro"). Legenda:
  - Moradia R$ 3.080,00 · 60,0%;
  - Mercado R$ 900,00 · 17,5%;
  - Contas da casa R$ 555,00 · 10,8%;
  - Móveis R$ 450,00 · 8,8%;
  - Pets R$ 89,00 · 1,7%;
  - Lazer R$ 55,90 · 1,1%.
- **Despesas com Status Paga**: só Moradia.
- **Saques com Estado Pendente**: total R$ 350,00 ("falta restituir"), com Presentes R$ 300,00 · 85,7% e Saúde R$ 50,00 · 14,3%.
- **Saques com Estado Restituído**: só Saúde, R$ 150,00.
- **% da renda**: UserA 51,8% (R$ 3.365,90 de R$ 6.500,00) e UserB 29,4% (R$ 1.764,00 de R$ 6.000,00).
- **Cada saque**: Farmácia (Restituído R$ 150,00 · Pendente R$ 50,00) e Presente da mãe (Restituído R$ 0,00 · Pendente R$ 300,00).

## Contrato da API
Nada muda. A tela usa o `GET /api/month?month=AAAA-MM` (despesas com estado, pessoa e valor efetivos; saques com `repaid` e `remaining`; receitas) e o `GET /api/categories`.

## Dados
Nada muda.

## Critérios de aceite
- [x] Despesas sem filtro: o total e a legenda batem com o aceite.
- [x] Status Paga deixa só Moradia; o chip fica ativo e mostra "Status Paga".
- [x] Saques Pendente: R$ 350,00 "falta restituir", Presentes e Saúde com os %. Restituído: Saúde R$ 150,00.
- [x] Receitas: o anel com as receitas do mês por categoria; Pessoa UserB soma R$ 6.000,00.
- [x] O filtro Categoria só oferece as categorias com lançamento no mês na aba aberta.
- [x] % da renda (só em Despesas): UserA 51,8% e UserB 29,4%, sem mudar com os filtros.
- [x] Cada saque, dividido (só em Saques): Farmácia e Presente da mãe com os valores; os filtros valem.
- [x] Trocar de segmentado e voltar mantém os filtros.
- [x] Vazio, carregando, erro e a recarga pela `versao`.

## Plano de testes (TDD)
1. Front `src/telas/graficos/agrupar.test.ts`: as somas por categoria, os filtros e as categorias do mês, com o dezembro do seed (`telas/gestao/fixtures-teste.ts`).
2. Front `src/telas/graficos/Graficos.test.tsx`: os segmentados, os filtros pela folha, o anel (total e rótulo), a legenda, o % da renda, "Cada saque, dividido", o vazio, carregando/erro e a recarga.
3. Front `src/App.test.tsx`: a aba Gráficos abre com as despesas do mês.

## Verificação em dev
- `GET /api/month?month=2026-12` sem cookie → `401`; health e `/` → `200`.
- O bundle tem "Cada saque, dividido" e "% da renda".

## Revisão (code-reviewer)
Nenhuma regra violada: `agrupar.ts` só filtra, agrupa e soma o que vem pronto (ADR 0004), igual ao `dominio.mjs`, e os números do aceite batem. Corrigido:
- **(média)** com uma categoria filtrada, trocar para um mês sem ela deixava o chip ativo mostrando "Todas" e o gráfico vazio; agora a categoria fora do mês vale como Todas (com teste);
- **(baixa)** tocar na opção já marcada não fechava a folha, e as setas do teclado aplicavam a cada passo: as opções viraram botões com o visual do rádio grande;
- **(baixa)** "Por categoria" anunciado duas vezes (o cartão e a legenda); o raio do chip (18); "Cada saque, dividido" sem nenhum saque agora diz "Nenhum saque com esses filtros.";
- testes: a troca de mês, as categorias da aba Saques, o filtro Pessoa no "Cada saque", o anel (decorativo, uma fatia por categoria) e sair da aba zerando os filtros.

Fica como está (igual à Gestão): se o `GET /api/categories` falhar, as fatias saem cinza como "Sem categoria".

## Perguntas em aberto
Nenhuma: as duas dúvidas (como o chip abre e quais categorias o filtro oferece) foram respondidas pelo dono.

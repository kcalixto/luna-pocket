# 03 · Design system

Os valores exatos estão em `tokens/tokens.json` e `tokens/tokens.css`. A visão geral visual está em `reference/capturas/DesignSystem.png`.

## Direção
Noite calma e números claros. Tema único e escuro: fundo azul-marinho, "luar" lavanda para ações e foco, e a **lua dourada reservada ao saldo e à marca**. Há estrelas discretas no fundo de todas as telas.

## Cores
| Token | Hex | Uso |
|---|---|---|
| noite | `#0B1020` | fundo |
| superficie | `#121A2F` | cartões, folhas |
| superficie2 | `#1A2340` | campos, destaques, rodapé de lista |
| linha | `#263052` | bordas e divisórias |
| texto / 2 / 3 | `#ECEFF8` / `#A9B2CC` / `#8790AD` | principal, secundário, rótulos |
| luar | `#C7CEFF` | botão principal, aba ativa, botão "+" |
| lua | `#F3D58A` | ícone da lua (marca e saldo) |
| aPagar | `#FF6B6B` | valor "A pagar" e valores negativos de sobra |
| receita | `#8BE0A4` | valores de receita, "A receber", sobra positiva |
| despesa | `#FF8FA3` | ícone e valor no formulário de despesa |
| perigo | `#FF8A8A` | botão "Excluir" |

Todos os textos passam de 4,5:1 sobre o fundo e a superfície.

## Estados: forma + cor
O estado se lê pela **forma** do marcador, e não só pela cor. Os SVGs estão em `assets/status/`.

| Estado | Marcador | Cor |
|---|---|---|
| Pendente | círculo vazio | `#A9B2CC` |
| Pagamento pendente (separada) | meia-lua (metade esquerda cheia) | `#7FB2FF` |
| **Atrasada** | mesma forma do estado, em **laranja** | `#FF9F5A` |
| Saque a restituir | círculo tracejado | `#5FD4C4` |
| Paga | círculo cheio com check | `#8BE0A4` |

Na linha, a meta é `[marcador] Estado · vence 18/12`. Quando atrasada, a frase inteira fica laranja com "venceu 10/12".

## Tipografia
- **Manrope** em todo o app, com `font-variant-numeric: tabular-nums` para os valores alinharem. **Fraunces 500** só no nome "Luna". Os arquivos estão em `reference/fonts/` (OFL). Também existem no Google Fonts e no `@fontsource`.

| Papel | Tamanho/peso |
|---|---|
| Saldo (Gestão) | 46/800, −0.03em |
| A pagar, A receber | 24/800, −0.02em |
| Título de folha | 20/800 |
| Título de seção, nome do item, valor do item | 15/800, 15/700, 15/800 |
| Meta da linha | 12,5/600 |
| Rótulo | 11/800, caixa alta, +0.08em |

## Ícones (Lucide)
- **Navegação:** `house` (Home), `wallet` (Gestão), `chart-pie` (Gráficos), `settings` (Ajustes), `plus` (botão "+").
- **Tipos:** receita `arrow-up-right`, despesa `arrow-down-right`, saque `hand-coins`.
- **Interface:** `chevron-left`, `chevron-right`, `chevron-down`, `x`, `pencil`, `trash-2`, `undo-2`, `check`, `lock`, `eye`, `info`, `circle-alert`, `calendar`, `tag`, `pen-line`, `text`, `user-round`, `log-out`, `arrow-right`, `folder-input`, `calculator`, `delete`.
- **Marca:** `moon`, preenchido com a cor lua e sem contorno.
- **Categorias de exemplo:** Moradia `house`, Contas da casa `lightbulb`, Mercado `shopping-cart`, Móveis `sofa`, Lazer `tv`, Pets `paw-print`, Saúde `heart-pulse`, Presentes `gift`, Salário `briefcase`, Freela `laptop`.
- Traço 2 (1,8 nas abas inativas, 2,2 na aba ativa). Tamanhos: 20 na linha, 22 nas abas, 28 no botão "+".

## Avatares
- Use a biblioteca `animal-avatar-generator`: `avatar(usuario.nome, { size, backgroundColors: [usuario.cor] })`. Ela devolve um SVG redondo. O nome define o animal e a cor define o fundo.
- **Atenção:** o pacote (v1.2.0) publica ESM com imports sem extensão. Funciona com bundler (Vite, webpack), mas falha no Node ESM puro. No servidor, empacote antes ou gere só no cliente.
- Tamanhos: 64 no perfil, 32 no cabeçalho da Gestão, 28 no seletor de home e no formulário, 20 no selo da linha (canto inferior direito do ícone da categoria, com anel de 2,5 px da cor da superfície).
- Os exemplos estão em `assets/avatares/`.

## Componentes
| Componente | Especificação |
|---|---|
| **Barra superior** | Lua 22 + "Luna" (Fraunces 22) + "· Título" opcional; à direita, a pílula do saldo (Home) ou os avatares (Gestão). Padding 16/20. |
| **Pílula de saldo** | Altura 44, raio 22, superfície + borda; lua 16, rótulo "SALDO" 10/700 e valor 14/700. O toque abre a Gestão. |
| **Seletor de mês** | `‹` · botão "Dezembro 2026 ▾" (superfície, raio 22) · `›`. Toques de 44. Sempre abre no mês atual. |
| **Seletor de home** | Segmentado em 2 metades com avatar 28 + nome ("· você" em quem está logado). A metade ativa tem fundo na cor do usuário com alfa `2E` e borda com alfa `A6`. |
| **Cartão** | Superfície, borda linha, raio 20, margem lateral 16. |
| **Ladrilho de categoria** | 44×44, raio 14, fundo cor+`1F`, borda cor+`33`, ícone 20 na cor. **Saque:** borda tracejada verde-água de 1,5 px. Selo do avatar 20 no canto. |
| **Linha de despesa** | Altura mínima 76, padding 12/16: ladrilho · nome (15/700) + meta · à direita, valor (15/800) e a pílula do próximo passo. |
| **Pílula de ação** | Altura 36, largura mínima 84, raio 18, 13/800. "Separar": contorno luar. "Pagar": fundo azul `#7FB2FF`, texto escuro. "Restituir": contorno verde-água. Na home do outro, o saque mostra `lock` + "Só leitura" no lugar do botão. |
| **Linha de saque** | Selo "SAQUE" (contorno verde-água) + nome; barra de devolução de 5 px; "R$ x de R$ y devolvidos"; à direita, "FALTA" + valor verde-água. |
| **Linha de receita** | Seta `arrow-up-right` verde + "Receita · Fixa"; valor verde com "+". |
| **Rodapé de Contas a pagar** | Grade de 3 colunas em superfície2, separadas por linha: Separado (meia-lua azul, valor azul), Esperando separação (círculo vazio, valor em texto), Pago até agora (check verde, valor verde). Rótulo 11/700, valor 14/800. |
| **Barra de abas** | Altura 84 (22 de área segura), fundo `#0E1426`, borda superior, 5 colunas. Botão "+" central de 58 px na cor luar, 30 px acima da barra, com anel de 6 px da cor noite. |
| **Folha (bottom sheet)** | Superfície, raio 28 no topo, alça de 40×5, padding 10/20/28, gap 18. Véu `#04060ECC` sobre a tela. Cabeçalho com título 20/800, subtítulo e fechar `x` de 44. |
| **Diálogo** | Superfície, raio 24, padding 20. Opções em rádio grande (raio 14; a selecionada com fundo luar+`14` e borda luar+`66`). Dois botões lado a lado. |
| **Botões** | Altura 52, raio 16, 15/800. Variantes: principal (luar), pagar (azul), restituir (verde-água), secundário (superfície2 + borda), fantasma (texto luar), perigo (contorno vermelho), desabilitado (tracejado com cadeado). |
| **Campo de valor** | Altura 64, raio 16, borda de 1,5 px na cor da ação, valor 28/800 e lápis à direita, dica embaixo. |
| **Prévia do saldo** | Lua · "Saldo" · valor antigo riscado → valor novo. Aparece em Separar e em Restituir. |
| **Chip de filtro** | Altura 36, raio 18, "Rótulo Valor ▾". Quando ativo, fundo luar+`1F` e borda luar+`80`. |
| **Segmentado** | Fundo superfície, padding 4, raio 16; o item ativo fica em superfície2 com contorno. |
| **Passo a passo do ciclo** | 3 passos verticais: feito (check verde), atual (círculo azul preenchido com halo), próximo (tracejado). |
| **Estrelas do fundo** | SVG absoluto atrás do conteúdo (`z-index: -1` dentro de um container com `isolation: isolate`). Cerca de 1 estrela a cada 5.200 px², mais densas no topo, raio de 0,6 a 1,6, opacidade de 0,25 a 0,85. Cerca de 35% piscam (3–7 s), mais alguns brilhos de 4 pontas. Sem animação com `prefers-reduced-motion`. |

Toque mínimo de 44 px. Use botões e links reais (`<button>`, `<a>`), `aria-label` nos ícones sem texto e `aria-current` na aba ativa.

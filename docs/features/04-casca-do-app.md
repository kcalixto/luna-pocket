# 04 · Casca do app

> Status: feita (2026-12-17) · Roteiro: [`docs/roadmap.md`](../roadmap.md)

## Objetivo
Depois do login, o app tem a estrutura onde as próximas features entram: as quatro abas com URL própria, o botão "+" com a folha "Novo lançamento", o seletor de mês compartilhado, a barra superior, as estrelas em todas as telas e os componentes base (avatar, marcador de estado, folha, estado vazio e carregando).

Decisões do dono: abas com **URLs reais** (react-router); o toque no nome do mês **volta ao mês atual** (sem folha de meses).

## Referências
`docs/handoff/docs/03-design-system.md` (barra de abas, folha, seletor de mês, avatares, estados, estrelas), `04-telas.md` (Navegação, Botão "+"), `reference/capturas/{Main,NovoLancamento,Gestao}.png`, `assets/status/`, ADR 0004.

## Escopo
- **Rotas** (react-router, versão exata no `package.json`):
  - `/` = Home, `/gestao`, `/graficos`, `/ajustes`;
  - rota desconhecida → `/`;
  - o login continua decidindo antes de tudo (`/api/me`);
  - o CloudFront já serve o `index.html` em rotas sem extensão (`SiteRouter`).
- **Barra de abas** (`03-design-system.md`, "Barra de abas"):
  - 4 abas com os ícones `house`, `wallet`, `chart-pie` e `settings`;
  - traço 1,8 na aba inativa e 2,2 na ativa;
  - `aria-current="page"` na ativa;
  - botão "+" central de 58 px na cor luar, com anel na cor noite e `aria-label="Novo lançamento"`;
  - área segura (`env(safe-area-inset-bottom)`).
- **"+" → folha "Novo lançamento"**, com Despesa, Receita e Saque, nos textos e ícones da captura `NovoLancamento.png`.
  - Os formulários chegam nas features 07, 10 e 11. Até lá, tocar numa opção só fecha a folha.
- **Folha (bottom sheet)**, componente reutilizável:
  - véu `#04060ECC`, raio 28, alça;
  - título 20/800 e fechar `x` de 44;
  - `role="dialog"` + `aria-modal` + `aria-labelledby`;
  - fecha com Esc, com o toque no véu e com o `x`, e devolve o foco a quem abriu;
  - animação desligada com `prefers-reduced-motion`.
- **Barra superior**:
  - lua 22 + "Luna" (Fraunces 22), com "· Gestão", "· Gráficos" e "· Ajustes" nas outras abas;
  - na Gestão, à direita, os dois avatares sobrepostos (32);
  - a pílula de saldo da Home fica para a 12, que traz o saldo.
- **Seletor de mês** em Home, Gestão e Gráficos:
  - layout `‹` · "Dezembro 2026" · `›`, com toques de 44;
  - setas com `aria-label` "Mês anterior" e "Próximo mês";
  - o toque no nome volta ao mês atual;
  - o mês é **um só para as três abas** enquanto o app está aberto, e abrir o app começa sempre no mês atual;
  - o nome do mês em pt-BR, com a inicial maiúscula.
- **O "hoje" vem do backend**: `GET /api/me` passa a devolver `today` (`AAAA-MM-DD`, `clock.Today`, São Paulo). O front não calcula fuso nem data atual (ADR 0004), só soma e subtrai meses de `AAAA-MM`.
- **Componentes base** (em `src/componentes/`, com testes):
  - `Avatar`:
    - usa o `animal-avatar-generator` com a versão **exata** `1.2.0`;
    - chamado como `avatar(nome, { size, backgroundColors: [cor] })`;
    - o SVG vira `<img src="data:image/svg+xml,...">` (nunca `dangerouslySetInnerHTML`);
    - `alt` = nome, ou vazio quando o nome já está escrito ao lado.
  - `MarcadorEstado`:
    - recebe `pending` | `reserved` | `paid` | `withdrawal` e `overdue`;
    - SVG em JSX com as formas de `docs/handoff/assets/status/`;
    - em atraso, a forma é a mesma, na cor laranja;
    - acompanha um texto acessível.
  - `EstadoVazio`: frase curta + botão "+" que abre a mesma folha. Texto da tela não desenhada: "Nada lançado em {mês}." + "Toque no + para lançar." (recomendação, em Perguntas).
  - `Carregando`: esqueleto discreto com `aria-busy`, sem animação com reduced-motion. Ele substitui o `<main>` vazio da abertura do app.
  - `Estrelas`: passa a cobrir todas as telas, atrás do conteúdo (`isolation: isolate`), com densidade maior no topo como no design system. O Login reaproveita o componente.
- **Conteúdo das abas nesta feature**:
  - Home, Gestão e Gráficos: barra superior, seletor de mês e uma nota neutra "Em construção" até a feature de cada uma (07/12, 13, 14);
  - Ajustes: barra superior e **Sair**, que sai da casca provisória, com o mesmo erro "Não deu para sair. Tente de novo.". O perfil chega na 06 e as categorias na 05.
- **Layout**: coluna central de 390–480 px no desktop; as abas e o "+" acompanham a coluna.

## Fora do escopo
- Pílula de saldo, seletor de home, cards e listas (07, 12, 13).
- Formulários de lançamento (07, 10, 11).
- Folha de escolha de mês (o dono escolheu "volta ao mês atual").
- Offline de leitura (16).

## Contrato da API
| Rota | Mudança |
|---|---|
| `GET /api/me` | `200 {user, users, today}`; `today` = `"2026-12-16"` (dia civil em São Paulo) |

## Critérios de aceite
- [x] `/api/me` devolve `today` a partir do relógio injetado (teste com 16/12/2026 às 23h30 em São Paulo, que já é 17/12 em UTC).
- [x] Logado, `/` mostra a Home com "Dezembro 2026" quando `today` é `2026-12-16`.
- [x] As setas trocam para Novembro 2026 e Janeiro 2027, cruzando o ano; o toque no nome volta para Dezembro 2026.
- [x] O mês escolhido continua o mesmo ao trocar de aba.
- [x] Cada aba muda a URL. Abrir `/gestao` direto mostra a Gestão com `aria-current` na aba certa; rota desconhecida vai para `/`.
- [x] O "+" abre "Novo lançamento" com as 3 opções. Esc, o véu e o `x` fecham a folha, e o foco volta ao "+".
- [x] Sair em Ajustes volta ao Login; se falhar, mostra o erro.
- [x] `Avatar` gera `<img>` com `data:image/svg+xml` e a cor no SVG; a versão do pacote está fixada sem `^`.
- [x] `MarcadorEstado` desenha uma forma distinta por estado, laranja quando em atraso, sempre com texto acessível.
- [x] Gestão mostra os dois avatares na barra superior.
- [x] Testes, check, lint e build verdes; o backend com `make test lint` verde.

## Plano de testes (TDD, nesta ordem)
1. Go `internal/auth/handler_test.go`: `Me` com `today` (relógio fixo no `Options.Now`, fuso de São Paulo).
2. Front `src/mes.test.ts`: aritmética de `AAAA-MM` (anterior/próximo com virada de ano) e o rótulo "Dezembro 2026".
3. Componentes: `Avatar.test.tsx`, `MarcadorEstado.test.tsx`, `Folha.test.tsx` (Esc, véu, foco), `SeletorMes.test.tsx`.
4. `App.test.tsx`: rotas, abas com `aria-current`, "+" e folha, mês compartilhado, Sair em Ajustes. Usa `MemoryRouter` ou `window.history` no teste.

## Verificação em dev
- Depois do push e do CI verde:
  - `curl` em `/gestao` devolve o `index.html` (200);
  - `/api/me` sem cookie continua 401.
- No celular, o dono confere:
  - as abas, o voltar do Android, o "+" e a folha;
  - o mês e a volta ao mês atual;
  - o avatar na Gestão e Sair em Ajustes;
  - a versão nova chegando sozinha (a correção do PWA). Desta última vez ainda pode ser preciso recarregar duas vezes.

**Resultado (2026-12-17, CI `434ace5` verde):** `/`, `/gestao`, `/graficos`, `/ajustes` e rota desconhecida devolvem o `index.html` (200); `/api/me` sem cookie 401; o bundle novo e o `sw.js` com `skipWaiting`/`clientsClaim` estão no ar. A conferência no celular ficou com o dono, que seguiu para a 05. A conferência visual local não rodou (sem navegador disponível na máquina do agente).

**Revisão (`code-reviewer`)**: corrigidos o mês velho ao retomar o PWA, o aviso quando o `/api/me` falha logo depois do login, a entrada na Home depois de sair, o foco preso da folha com `#root` inerte, a regra de atraso no `MarcadorEstado`, a altura da barra de abas, as estrelas no desktop e o seletor de mês como grupo. Ficaram no roadmap: o voltar do Android fechar a folha e as folhas empilhadas.

## Perguntas em aberto (seguindo a recomendação)
- Textos do estado vazio (tela não desenhada): "Nada lançado em {mês}." / "Toque no + para lançar."
- Nota provisória das abas: "Em construção."

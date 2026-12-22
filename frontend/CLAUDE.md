# frontend — como mexer aqui

React + TypeScript + Vite + vite-plugin-pwa, servido do S3 atrás do CloudFront, que também encaminha `/api/*` para o backend. As **regras de negócio** estão no `CLAUDE.md` da raiz; este arquivo é só o que é específico deste pacote.

> Estado: features 03 a 21. `src/App.tsx` abre por `/api/me` (usuário, os dois usuários e o `today`) e mostra o Login (`src/telas/Login.tsx`) ou a `Casca` (`src/componentes/Casca.tsx`): rotas `/`, `/gestao`, `/gestao/historico`, `/graficos`, `/ajustes` (react-router, `BrowserRouter` no `main.tsx`), barra de abas, o "+" com a folha "Novo lançamento" e o mês compartilhado. Mês `AAAA-MM` em `src/mes.ts`. Componentes base em `src/componentes/` (`Avatar`, `MarcadorEstado`, `Folha`, `SeletorMes`, `BarraSuperior`, `BarraAbas`, `EstadoVazio`, `Carregando`, `Estrelas`). Home (`src/telas/home/Home.tsx`): o seletor de home (`SeletorHome`) e a faixa da outra pessoa (`FaixaOutro`), o card do topo (`ResumoMes`, A pagar · A receber · Sobra · % da renda, com a folha `Receitas`; somas em `resumo.ts`), a pílula de saldo (`componentes/PilulaSaldo`) e Contas a pagar (com o `RodapeContas`) (`LinhaDespesa` com a pílula e, por último, `LinhaSaque` com Restituir). Gestão (`src/telas/gestao/Gestao.tsx`, feature 13): `CardSaldo`, `TotaisMes` (somas em `totais.ts`), as listas dos dois com as linhas recolhíveis (`Recolhivel`) e o rodapé da Home (`RodapeContas`, feature 17); as folhas das linhas (Detalhe, Separar, Pagar, Restituir, Editar saque) em `src/telas/home/FolhaConta.tsx`, as mesmas da Home. Histórico (`src/telas/historico/Historico.tsx`, feature 18): botão na Gestão, lista por mês e dia (`agrupar.ts`), `LinhaHistorico`, filtros Tipo e Pessoa, carregar mais (botão + `IntersectionObserver`); o saque da outra pessoa abre `telas/saque/SaqueSoLeitura`. Gráficos (`src/telas/graficos/Graficos.tsx`, feature 14): segmentado, chips com a `FolhaFiltro`, `Anel`, `Legenda`, `PctRenda` e `CadaSaque`; somas por categoria em `agrupar.ts`; o chip Período (feature 19) com a `FolhaPeriodo` e o recorte em `periodo.ts`; tocar numa categoria da legenda abre a `FolhaCategoria` (feature 21) com os lançamentos, que abrem as folhas da Home. Saque (feature 11) em `src/telas/saque/`: `FormSaque` (Novo e Editar, com excluir e desfazer a última restituição; o interruptor do sem devolução, feature 20) e `Restituir`. Nova e Editar despesa ou receita (`FormDespesa` com `tipo`), Calculadora, Escolher categoria, Separar, Pagar, Detalhe e os diálogos de alcance (`DialogoAlcance`, `ExcluirLancamento`) em `src/telas/despesa/` (com `CampoValor`, `PreviaSaldo` e `OpcoesPessoa` de `src/componentes/`; lógica da calculadora em `src/calculadora.ts`; dinheiro em `src/dinheiro.ts`). Ajustes: Meu perfil (`src/telas/ajustes/Perfil.tsx`, paleta em `src/perfil/`) e Categorias (`src/telas/ajustes/`, `Ladrilho`, `src/categorias/`). API em `src/api/`; service worker em `src/pwa.ts` (registro) e `src/pwa-config.ts` (manifest e cache de leitura da API, feature 16), estado de conexão em `src/conexao.ts` com a `FaixaConexao`; tokens e fontes em `src/styles/`.

## Padrões

- **Celular primeiro**: 390 px de referência; no desktop, coluna central de 390–480 px.
- **Visual**: reproduza `docs/handoff/reference/capturas/*.png` com componentes próprios e os tokens de `docs/handoff/tokens/` (copiados para `src/styles/`). Os HTML de `docs/handoff/reference/telas/` são referência, **nunca** código para copiar.
- **Textos** em pt-BR exatamente como no handoff. Nomes de código em inglês.
- **Fontes** Manrope e Fraunces servidas localmente (`docs/handoff/reference/fonts/`), sem CDN (a CSP proíbe).
- **Ícones** `lucide-react` (nomes em `docs/handoff/docs/03-design-system.md`). **Avatar** `animal-avatar-generator` com versão **exata** fixada; seed = nome, fundo = cor.
- **Regra de negócio não mora aqui** ([ADR 0004](../docs/decisions/0004-regra-derivada-no-backend.md)): estado, pessoa efetiva, valor efetivo e saldo vêm prontos da API. Aqui só se soma, agrupa, filtra e formata.
- **Dinheiro**: centavos inteiros até a borda; formatação com `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })` num helper único.
- **API**: um cliente único (`src/api/`) com `credentials: 'same-origin'`; a sessão é cookie httpOnly, então o JS nunca vê token. `vite dev` usa proxy de `/api`.
- **Acessibilidade**: toques ≥ 44 px, `aria-label` em ícone sem texto, contraste ≥ 4,5:1, estado por forma + cor, sem animação com `prefers-reduced-motion`.
- **Rotas**: tela nova é uma `<Route>` na `Casca`; teste com `MemoryRouter` em volta do `App` (ver `App.test.tsx`).
- **Mês e hoje**: o mês atual sai do `today` do `/api/me` (`mesDe`); nunca `new Date()` para decidir "hoje" (ADR 0004).
- **Folha** (`Folha.tsx`) é o único bottom sheet: modal com foco preso, Esc/véu/`x` fecham e o foco volta a quem abriu. Empilha (só a de cima responde) e entra no histórico: o voltar do Android fecha a de cima (detalhe em `docs/ui.md`).
- **Testes**: vitest + Testing Library (jsdom), `TZ=America/Sao_Paulo` fixado na config. API simulada por rota com `mockApi` (`src/test-api.ts`): rota não declarada falha o teste, então tela nova que busca dados exige a rota nos testes que a abrem (ex.: Ajustes → `GET /api/categories`). `restoreAllMocks` no `afterEach`, nunca no fim do corpo do teste (no Livraria um mock de `matchMedia` vazou assim).

## Comandos

```sh
npm run dev     # localhost:5173; /api vai pro backend local (LUNA_API_PROXY=https://<cdn-dev> aponta pra dev)
npm test        # vitest
npm run check   # tsc -b --noEmit
npm run lint    # oxlint
npm run build   # produção (injeta a CSP)
```

## Armadilhas deste pacote

- `animal-avatar-generator` (v1.2.0) publica ESM com imports sem extensão: funciona com o Vite, falha no Node ESM puro. No vitest ele está em `test.server.deps.inline` (`vite.config.ts`); sem isso, `Cannot find module .../dist/utils/array`. Gere o avatar só no cliente. Ele devolve uma **string SVG**: use como `<img src="data:image/svg+xml,...">` (a CSP permite `data:` em imagem), nunca `dangerouslySetInnerHTML`.
- **O lint (oxlint) pede tag semântica**: `<dialog>` em vez de `role="dialog"`, `<output>` em vez de `role="status"`. A `Folha` usa `<dialog open>` com foco controlado à mão (o `showModal` do jsdom não serve para os testes).
- **`Navigate` redireciona num efeito**: no teste, espere a URL com `waitFor` antes de afirmar a aba ativa.
- **O front importa `backend/internal/category/options.json` e `backend/internal/auth/colors.json`** (cores e ícones aceitos): funciona porque o build roda no monorepo inteiro. Se um dia o front for construído sozinho, copie o JSON no build.
- **Ícone Lucide vindo de dado** (nome em texto): use `createElement(iconeDe(nome), ...)`; `const Icone = iconeDe(nome)` no render cai na regra `react(static-components)` do oxlint.
- Navegar para `/api` nunca cai no `index.html` do precache (`navigateFallbackDenylist` no `vite.config.ts`); as leituras da API passam pelo service worker só pela regra de cache do `src/pwa-config.ts` (escrita e erro nunca são guardados).
- **"Fiz deploy e a página continua igual" (mas a aba anônima está nova) é o service worker, não o CloudFront.** O SW abre o app do precache, sem rede. O registro fica em `src/pwa.ts` (`injectRegister: false` no `vite.config.ts`): com `autoUpdate`, `skipWaiting` e `clientsClaim`, a versão nova assume e a página recarrega sozinha; e o app procura versão nova a cada volta para a tela (`visibilitychange`), porque o PWA instalado é retomado, não recarregado. Não volte para o `injectRegister: 'script'`: ele só registra, e aí era preciso recarregar duas vezes.
- **A página pode recarregar sozinha** quando sai versão nova (logo depois de o app voltar para a tela). Com uma folha aberta (formulário pela metade) o app não procura versão nova (`haFolhaAberta` em `src/main.tsx`/`src/pwa.ts`); procura na volta seguinte.
- **`history.go` é simulado no `test-setup.ts`** (dispara o `popstate` na hora): a `Folha` devolve a entrada do histórico numa tarefa depois, e a pilha mora no módulo. Teste que conta chamadas de `history.go` espera uma tarefa e limpa o mock antes.
- **Dinheiro formatado tem espaço não separável** depois do "R$": em `getByRole(..., { name })` escreva `R$\u00a04.500,00`. No `toHaveTextContent` o texto recebido é normalizado (o espaço não separável vira espaço comum), mas uma **string** esperada não: com `R$\u00a0` ela nunca bate. Use regex com `\s` (`/R\$\s1\.150,00/`).
- **Teste que lê CSS**: no vitest o CSS chega vazio, até com `?raw`; o `app.css` está liberado em `test.css.include` (`vite.config.ts`) para o `styles/movimento.test.ts`, que confere que toda animação é desligada com `prefers-reduced-motion`. Regra nova com `animation`/`transition` precisa da sua linha no bloco `reduce`, senão esse teste falha.
- **Cache de leitura offline** (`src/pwa-config.ts`): as funções do `runtimeCaching` são serializadas para dentro do `sw.js`; nada de `import` nem variável de fora no corpo delas. Para provar offline de verdade, use `vite preview` e **pare o servidor** (um proxy de `/api` com o backend parado devolve 502, que não conta como falta de rede).
- `npm audit` acusa vulnerabilidades moderadas no `workbox-build` (dependência de build do vite-plugin-pwa). Não vão para o bundle; o `audit fix --force` rebaixaria o plugin.

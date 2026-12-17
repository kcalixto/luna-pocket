# UI: casca, componentes e armadilhas de layout

> Regras no [`CLAUDE.md`](../CLAUDE.md) e no [`frontend/CLAUDE.md`](../frontend/CLAUDE.md); visual no handoff (`docs/handoff/docs/03-design-system.md`). Spec da casca: [`features/04-casca-do-app.md`](features/04-casca-do-app.md).

## Mapa

| O quê | Onde | Nota |
|---|---|---|
| Abertura e retomada | [`App.tsx:15`](../frontend/src/App.tsx) | `/api/me` na abertura, depois do login e a cada volta para a tela (`visibilitychange`) |
| Casca e rotas | [`Casca.tsx:15`](../frontend/src/componentes/Casca.tsx) | `/`, `/gestao`, `/graficos`, `/ajustes`; desconhecida → `/` ([`Casca.tsx:44`](../frontend/src/componentes/Casca.tsx)) |
| Mês | [`mes.ts`](../frontend/src/mes.ts) | `AAAA-MM`; o atual vem do `today` do `/api/me`, nunca do relógio do aparelho |
| Barra de abas e "+" | [`BarraAbas.tsx:33`](../frontend/src/componentes/BarraAbas.tsx) | `NavLink end` dá o `aria-current="page"` |
| Novo lançamento | [`NovoLancamento.tsx:18`](../frontend/src/componentes/NovoLancamento.tsx) | as opções só fecham a folha até as features 07, 10 e 11 |
| Folha (bottom sheet) | [`Folha.tsx:16`](../frontend/src/componentes/Folha.tsx) | `<dialog open>` em portal; foco preso, `#root` inerte, Esc/véu/`x` fecham |
| Seletor de mês | [`SeletorMes.tsx:12`](../frontend/src/componentes/SeletorMes.tsx) | setas; o toque no nome volta ao mês atual |
| Barra superior | [`BarraSuperior.tsx:9`](../frontend/src/componentes/BarraSuperior.tsx) | lua + "Luna" + "· Título"; à direita, avatares (Gestão) ou pílula do saldo (12) |
| Avatar | [`Avatar.tsx:16`](../frontend/src/componentes/Avatar.tsx) | seed = nome, fundo = cor, `<img>` com data URI |
| Marcador de estado | [`MarcadorEstado.tsx:28`](../frontend/src/componentes/MarcadorEstado.tsx) | forma + cor; `atrasada` vem pronto da API |
| Estrelas | [`Estrelas.tsx:72`](../frontend/src/componentes/Estrelas.tsx) | céu fixo atrás de tudo, semente fixa, tamanho real em px |
| Estado vazio e carregando | [`EstadoVazio.tsx`](../frontend/src/componentes/EstadoVazio.tsx), [`Carregando.tsx`](../frontend/src/componentes/Carregando.tsx) | textos do estado vazio na spec 04 |
| Ladrilho | [`Ladrilho.tsx:8`](../frontend/src/componentes/Ladrilho.tsx) | ícone da categoria na cor, fundo 12% e borda 20% da cor; decorativo |
| Opções de categoria | [`categorias/opcoes.ts`](../frontend/src/categorias/opcoes.ts) | cores e ícones vêm do `options.json` do backend; aqui, componente e nome pt-BR |
| Categorias em Ajustes | [`ajustes/Categorias.tsx:15`](../frontend/src/telas/ajustes/Categorias.tsx) | lista por nome, nova, edição ([`FormCategoria.tsx:19`](../frontend/src/telas/ajustes/FormCategoria.tsx)) e exclusão guiada ([`ExcluirCategoria.tsx:20`](../frontend/src/telas/ajustes/ExcluirCategoria.tsx)) |
| Meu perfil em Ajustes | [`ajustes/Perfil.tsx:17`](../frontend/src/telas/ajustes/Perfil.tsx) | avatar ao vivo com o rascunho; Salvar só quando mudou; o `App` troca o `me` ([`App.tsx`](../frontend/src/App.tsx), `perfilSalvo`) |
| Estilos | [`app.css`](../frontend/src/styles/app.css) | tokens em `tokens.css` (cópia do handoff) |

## Por que é assim

- **O mês atual vem do backend** (ADR 0004): o relógio do aparelho pode estar errado ou em outro fuso; o `today` do `/api/me` é o dia civil em São Paulo.
- **Retomar pergunta de novo**: o PWA instalado é retomado, não recarregado. O `App` refaz o `/api/me` no `visibilitychange`; se o mês atual mudou, a `Casca` recomeça (ela tem `key` pelo mês atual, [`App.tsx:78`](../frontend/src/App.tsx)). Sem resposta (sem conexão) a tela fica como está.
- **Perfil salvo não pergunta de novo ao `/api/me`**: o `PUT /api/me` devolve o usuário e o `App` o troca em `me.user` e em `me.users`; a Gestão mostra o avatar novo na hora. Se o `/api/me` da retomada trouxer um perfil mudado em outro aparelho, o cartão acompanha só quando não há rascunho.
- **A lista de cores e ícones é uma só** (`backend/internal/category/options.json`): o backend valida contra ela e o front a importa direto. Ícone novo entra no JSON **e** no mapa de `opcoes.ts`; o `opcoes.test.ts` falha se faltar o componente.
- **A contagem da categoria vem pronta** do `GET /api/categories` (ADR 0004). Depois de mover, a folha de excluir espera a lista recarregar para liberar a etapa 2.
- **A barra de abas tem 62 + área segura (mínimo 22)**: o design fala em 84 com 22 de área segura; em iPhone com 34, ela cresce só o que o aparelho pede.

## Armadilhas

- **Estrelas com `viewBox` + `slice` em tela cheia viram bolinhas** no desktop (escala ~5x). O céu é desenhado sem `viewBox`, em px, com cópias de 390 px lado a lado.
- **Folha sobre folha** (calculadora sobre o formulário, feature 07): o Esc fica no `document` e fecharia as duas. Quando houver empilhamento, só a de cima deve ouvir.
- **Voltar do Android com a folha aberta** não fecha a folha (o estado não está no histórico). Anotado no roadmap.
- **Nome acessível come o espaço do começo de um `<span>`**: `Categorias<span> · 4</span>` vira "Categorias· 4". Ponha o espaço fora do `span` ([`Categorias.tsx`](../frontend/src/telas/ajustes/Categorias.tsx)).
- **`<input type=radio>` escondido** (cores e ícones) precisa de `aria-label` e do foco desenhado no `label` com `:has(input:focus-visible)`.
- **`Login` com aviso precisa de `key`**: carregando → anônimo pode acontecer num render só, e o React reaproveitaria o `Login` de antes, ignorando o aviso inicial ([`App.tsx`](../frontend/src/App.tsx)).

# UI: casca, componentes e armadilhas de layout

> Regras no [`CLAUDE.md`](../CLAUDE.md) e no [`frontend/CLAUDE.md`](../frontend/CLAUDE.md); visual no handoff (`docs/handoff/docs/03-design-system.md`). Spec da casca: [`features/04-casca-do-app.md`](features/04-casca-do-app.md).

## Mapa

| O quê | Onde | Nota |
|---|---|---|
| Abertura e retomada | [`App.tsx:15`](../frontend/src/App.tsx) | `/api/me` na abertura, depois do login e a cada volta para a tela (`visibilitychange`) |
| Casca e rotas | [`Casca.tsx:17`](../frontend/src/componentes/Casca.tsx) | `/`, `/gestao`, `/graficos`, `/ajustes`; desconhecida → `/` ([`Casca.tsx:56`](../frontend/src/componentes/Casca.tsx)) |
| Mês | [`mes.ts`](../frontend/src/mes.ts) | `AAAA-MM`; o atual vem do `today` do `/api/me`, nunca do relógio do aparelho |
| Barra de abas e "+" | [`BarraAbas.tsx:33`](../frontend/src/componentes/BarraAbas.tsx) | `NavLink end` dá o `aria-current="page"` |
| Novo lançamento | [`NovoLancamento.tsx:20`](../frontend/src/componentes/NovoLancamento.tsx) | `onEscolher(tipo)`: a `Casca` abre a Nova despesa ou a Nova receita (`FormDespesa` com `tipo`, `key` pelo tipo); o Saque abre o `FormSaque` (feature 11) |
| Folha (bottom sheet) | [`Folha.tsx:66`](../frontend/src/componentes/Folha.tsx) | `<dialog open>` em portal; foco preso, `#root` inerte, Esc/véu/`x` fecham; empilha (só a de cima responde, as de baixo ficam inertes) e entra no histórico (o voltar fecha a de cima, [`Folha.tsx:51`](../frontend/src/componentes/Folha.tsx)); `alta` para formulário, `centro` para diálogo (sem alça nem `x`), `acoes` no lugar do `x` |
| Nova e Editar despesa / receita | [`despesa/FormDespesa.tsx:69`](../frontend/src/telas/despesa/FormDespesa.tsx) | valor pela calculadora, frequência, parcelas 2–48, data, nome, descrição, categoria ([`EscolherCategoria.tsx:16`](../frontend/src/telas/despesa/EscolherCategoria.tsx), folha empilhada) e responsável. Com `despesa`, é o "Editar": preenchido, frequência travada, "VALOR DA PARCELA" na parcelada e o alcance na fixa e na parcelada. `tipo="receita"` (feature 10) troca textos, cor do valor e rotas; `onExcluir` põe a lixeira no cabeçalho |
| Calculadora | [`despesa/Calculadora.tsx:68`](../frontend/src/telas/despesa/Calculadora.tsx) | lógica em [`calculadora.ts`](../frontend/src/calculadora.ts) (porta do `calculadora.mjs`); teclado físico; Usar desabilitado se inválido, ≤ 0 ou acima do teto |
| Home | [`home/Home.tsx:17`](../frontend/src/telas/home/Home.tsx) | card do topo + Contas a pagar; uma ação na lista sobe um contador que recarrega o card |
| Card do topo | [`home/ResumoMes.tsx:31`](../frontend/src/telas/home/ResumoMes.tsx) | `GET /api/month` + categorias; A pagar (Σ `effective_amount` da pessoa efetiva), A receber (Σ receitas do responsável) e Sobra; "A receber" abre a folha |
| Folha A receber | [`home/Receitas.tsx:37`](../frontend/src/telas/home/Receitas.tsx) | total, nota, lista (toque abre "Editar receita"), a conta da sobra e "Nova receita"; o excluir empilha sobre o formulário |
| Contas a pagar (Home) | [`home/ContasAPagar.tsx:36`](../frontend/src/telas/home/ContasAPagar.tsx) | `GET /api/bills` + categorias; despesas e, por último, os saques pendentes (a contagem inclui os dois; saque não entra nas atrasadas); recarrega com mês ou `versao` (a `Casca` sobe ao salvar) e depois de cada ação; controla a folha aberta (Detalhe, Separar, Pagar, Restituir, Editar saque) |
| Linha de despesa | [`LinhaDespesa.tsx:24`](../frontend/src/componentes/LinhaDespesa.tsx) | o corpo (botão) abre o Detalhe; ladrilho com selo da pessoa efetiva, meta "Pendente · vence dd/mm" (laranja quando `overdue`), valor efetivo e a pílula Separar/Pagar (botão irmão) |
| Linha de saque | [`LinhaSaque.tsx:20`](../frontend/src/componentes/LinhaSaque.tsx) | ladrilho tracejado com o selo do responsável, "SAQUE" + descrição, barra (`<progress>`), "R$ x de R$ y devolvidos", FALTA em verde-água e a pílula Restituir (botão irmão); o corpo abre o "Editar saque" |
| Restituir saque | [`saque/Restituir.tsx:23`](../frontend/src/telas/saque/Restituir.tsx) | quadro Devolvido, `CampoValor` (sugerido = o que falta), o chip "Tudo", `PreviaSaldo` + valor; acima do que falta é recusado antes de mandar (só aviso: a API recusa também) |
| Novo e Editar saque | [`saque/FormSaque.tsx:43`](../frontend/src/telas/saque/FormSaque.tsx) | no padrão do `FormDespesa`: valor, data, descrição, categoria e responsável ("quem devolve", travado na edição via `OpcoesPessoa travado`); prévia do saldo (−valor, ou −diferença na edição, só se mudou); na edição, a lixeira (`DialogoAlcance` sem opções) e o "Desfazer última restituição", que deixa o formulário aberto com o saque novo; textos de erro em [`saque/textos.ts`](../frontend/src/telas/saque/textos.ts) |
| Separar e Pagar | [`despesa/FolhaValor.tsx:31`](../frontend/src/telas/despesa/FolhaValor.tsx) | o padrão das duas folhas: [`CampoValor`](../frontend/src/componentes/CampoValor.tsx) (abre a Calculadora), [`PreviaSaldo`](../frontend/src/componentes/PreviaSaldo.tsx) (`GET /api/balance` ± valor), Cancelar \| ação; [`Separar.tsx`](../frontend/src/telas/despesa/Separar.tsx) põe o "quem separa" ([`OpcoesPessoa`](../frontend/src/componentes/OpcoesPessoa.tsx)) |
| Detalhe da despesa | [`despesa/Detalhe.tsx:33`](../frontend/src/telas/despesa/Detalhe.tsx) | passo a passo, próximo passo (abre Separar/Pagar empilhada) e Desfazer; continua aberto com a despesa que a API devolveu; lápis e lixeira no lugar do `x` |
| Diálogo de alcance | [`despesa/DialogoAlcance.tsx:22`](../frontend/src/telas/despesa/DialogoAlcance.tsx) | `Folha centro` com as opções em rádio (a 1ª, a que muda menos, marcada) e Cancelar \| ação; textos em [`textos.ts`](../frontend/src/telas/despesa/textos.ts) (com o `tipo`: "despesa" ou "receita"); a exclusão em [`ExcluirLancamento.tsx`](../frontend/src/telas/despesa/ExcluirLancamento.tsx), que serve às duas |
| Dinheiro e data curta | [`dinheiro.ts`](../frontend/src/dinheiro.ts) | o helper único do `Intl.NumberFormat` (devolve espaço não separável depois do "R$") |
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
- **Folhas no histórico**: abrir faz `pushState` (mantendo o `idx` do roteador); o `popstate` fecha a de cima. Fechar pelo `x`/Esc/véu devolve a entrada com `history.go(-n)` numa tarefa depois: se outra folha abre no mesmo instante (o "+" → Despesa), ela **herda** a entrada. No Chrome, um `back()` seguido de `pushState` perdia a entrada nova e o voltar seguinte saía do app.
- **Com folha aberta o app não procura versão nova** (`haFolhaAberta` no [`pwa.ts`](../frontend/src/pwa.ts)): a versão nova recarrega a página e o formulário pela metade sumiria. Procura na próxima volta para a tela.
- **A calculadora abre com o foco no visor**: o Enter do teclado físico calcula; num botão focado, o Enter é o clique dele.
- **O Detalhe não fecha depois de agir** (decisão do dono, 2026-12-17): é o desfazer rápido. A Home recarrega por trás mantendo a lista na tela (sem esqueleto). A paga sai da lista; o "Desfazer pagamento" só existe no Detalhe aberto até a Gestão (13).
- **O diálogo de alcance é uma `Folha`** (`centro`): herda a pilha, o histórico (o voltar fecha só o diálogo), o foco preso e o `inert`, em vez de um segundo tipo de modal.
- **Na edição, os erros voltam para o formulário**: o diálogo de alcance fecha e o campo com problema (ou o aviso geral, no conflito) aparece onde dá para corrigir. Na exclusão, o erro fica no diálogo.
- **Receita é editada direto, sem Detalhe** (decisão do dono, feature 10): ela não tem separar nem pagar, então um Detalhe repetiria a linha. A lixeira fica no cabeçalho do "Editar receita" (x à esquerda, como no formulário; lixeira à direita).
- **O card guarda a última leitura boa do mês** (`ResumoMes`): uma recarga que falha não fecha a folha "A receber" aberta (nem o formulário sobre ela). O card mostra o erro, e a folha aberta avisa "Não deu para carregar as receitas." por cima dos números de antes, com "Tentar de novo".
- **A prévia do saldo é só soma** (saldo da API ± valor digitado), não regra: o saldo de verdade é o materializado no backend.
- **A barra de abas tem 62 + área segura (mínimo 22)**: o design fala em 84 com 22 de área segura; em iPhone com 34, ela cresce só o que o aparelho pede.

## Armadilhas

- **Estrelas com `viewBox` + `slice` em tela cheia viram bolinhas** no desktop (escala ~5x). O céu é desenhado sem `viewBox`, em px, com cópias de 390 px lado a lado.
- **A pilha de folhas vive no módulo** (`Folha.tsx`): nos testes, a devolução do histórico de uma folha desmontada no cleanup sai numa tarefa depois e pode cair no teste seguinte. O `test-setup.ts` simula `history.go` disparando o `popstate` na hora; teste que conta chamadas espera uma tarefa e limpa o mock antes.
- **Dinheiro formatado tem espaço não separável** (`R$\u00a04.500,00`): o nome acessível não normaliza espaço, então `getByRole(..., { name })` precisa do `\u00a0`. Já o `toHaveTextContent` normaliza só o texto da tela: o esperado vai com espaço comum (`'R$ 6.500,00'`); com NBSP, falha mostrando dois textos "iguais".
- **`.folha-alta .folha-cabecalho > div` centraliza o título com `position: absolute` e `pointer-events: none`**: a regra pegava também o `div.folha-acoes` (botões sem clique, por cima do título). Hoje ela exclui `.folha-acoes` ([`app.css`](../frontend/src/styles/app.css), feature 10).
- **Duas `Folha` montadas no mesmo render invertem a pilha**: o efeito da filha roda antes do da mãe, então a filha entra na pilha primeiro e o voltar fecharia a mãe. No app toda folha empilhada abre por um toque depois da de baixo; num teste, abra a de cima com um clique ([`Folha.test.tsx`](../frontend/src/componentes/Folha.test.tsx), "centro empilhado").
- **`<legend>` só dá nome ao grupo se for filha direta do `<fieldset>`** (`OpcoesPessoa`).
- **A folha da lista fica numa posição fixa da árvore** (`ContasAPagar`, 2º filho do fragmento): se ela fosse renderizada dentro de cada ramo (lista, vazio, erro), a lista ficar vazia depois de um desfazer remontaria o Detalhe com a despesa velha (e mexeria no histórico).
- **Excluir pelo "Editar receita" desmonta o diálogo e o formulário juntos**: os dois devolvem o foco a quem os abriu (a lixeira e a linha), que já saíram da tela, e o foco cai no `body`. É o mesmo do excluir pelo Detalhe (09); anotado, sem correção.
- **Avatar dentro de botão entra no nome acessível**: o corpo da linha tem `aria-label` próprio ("Luz: Pendente · venceu 10/12, conta para UserA"), senão o nome começaria por "Conta para UserA".
- **Nome acessível come o espaço do começo de um `<span>`**: `Categorias<span> · 4</span>` vira "Categorias· 4". Ponha o espaço fora do `span` ([`Categorias.tsx`](../frontend/src/telas/ajustes/Categorias.tsx)).
- **`<input type=radio>` escondido** (cores e ícones) precisa de `aria-label` e do foco desenhado no `label` com `:has(input:focus-visible)`.
- **`Login` com aviso precisa de `key`**: carregando → anônimo pode acontecer num render só, e o React reaproveitaria o `Login` de antes, ignorando o aviso inicial ([`App.tsx`](../frontend/src/App.tsx)).

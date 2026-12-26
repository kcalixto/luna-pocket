# Luna — contexto para agentes

PWA para um casal (UserA e UserB) controlar a **conta bancária conjunta** que usam para pagar as contas da casa. Não é controle de toda a vida financeira dos dois: o app mostra quanto está **reservado** na conta conjunta e quanto as contas de cada um consomem da renda de cada um. Não divide nada sozinho.

Monorepo: `frontend/` (React + TypeScript + Vite + vite-plugin-pwa → S3 atrás de CloudFront) e `backend/` (Go numa única Lambda, `provided.al2023` arm64, Serverless Framework v3, DynamoDB, `sa-east-1`). CI/CD no GitHub Actions. O projeto anda **feature a feature**: ver [Metodologia](#metodologia).

## Fontes da verdade (e quem ganha quando discordam)

1. **Este arquivo**: regras e convenções. Ganha de tudo.
2. [`docs/produto/luna.md`](docs/produto/luna.md): produto e **modelo técnico do dono** (ocorrências fantasma, transações imutáveis, saldo materializado). Ganha do handoff em dados e backend ([ADR 0001](docs/decisions/0001-transacoes-imutaveis-e-fantasmas.md)).
3. [`docs/handoff/`](docs/handoff/README.md): design aprovado pelo Claude Design. Ganha em **visual, textos da interface, fluxos de tela e números de aceite**. Comece por `docs/handoff/LEIA-PRIMEIRO.md`. As telas em `reference/telas/*.html` são referência visual, **nunca** código para copiar.
4. [`docs/produto/design-brief.md`](docs/produto/design-brief.md): o brief que gerou o handoff. Só contexto histórico.

`docs/handoff/reference/logica/dominio.mjs` é o **oráculo dos números**: o modelo de dados dele é o do handoff (descartado), mas os resultados dos testes (`dominio.test.mjs`) e de `docs/handoff/docs/07-aceite.md` são o que o nosso código precisa reproduzir, com `docs/handoff/mock/seed.json` como base.

## Regras de negócio (a alma do projeto — não violar)

O detalhe está em `docs/produto/luna.md`. Os invariantes que mais quebram:

- **Saldo = Σ separações − Σ pagamentos − Σ saques + Σ restituições**, acumulado até hoje (não depende do mês selecionado, decisão D1 do handoff). Receitas **não** entram no saldo. Diferença entre separado e pago fica como resíduo (pode ficar negativo; pagar mais que o separado é permitido).
- **Todo movimento de dinheiro é uma transação imutável** (separação +, pagamento −, saque −, restituição +, estorno). Nada é apagado nem atualizado: deletar e desfazer lançam **estorno** com sinal inverso apontando para a original. O item de saldo é atualizado na **mesma** `TransactWriteItems` da transação.
- **Estado da despesa é derivado**, nunca gravado: o mais avançado em pendente → pagamento pendente (separada) → paga. **Atrasada não é estado**: é cor de aviso para não paga com data < hoje.
- **Separar é o pagamento de fato**: guarda quem separou (pode não ser o responsável). Uma despesa tem **uma** separação. Pagar só a partir de separada e **não** guarda quem pagou.
- **Pessoa efetiva** = quem separou, senão o responsável. É ela que define a home, o avatar e o % da renda.
- **Mês de um lançamento = mês da data dele**, nunca o da separação ou do pagamento.
- **Valor efetivo** (usado em todos os totais): pago, senão separado, senão o previsto.
- **Recorrência**: fixa usa **ocorrências fantasma** (modelo + exceções, padrão RRULE); uma ocorrência só é gravada quando alterada, separada, paga ou deletada. **Parcelada** grava todas as parcelas na criação, com os centavos que sobram na **última**. "Esta e as próximas" encerra o modelo na data anterior e cria um novo. Excluir "esta e todas as próximas não finalizadas" só leva as **pendentes**.
- **Saque**: só o responsável restitui; restituição parcial permitida, nunca acima do que falta; nunca atrasa; aparece até `falta = 0`. Saque da outra pessoa é **só leitura**: editar/restituir nem aparecem na interface **e a API recusa**.
- **Saque sem devolução** (`from_leftovers`, feature 20): sai das **sobras de contas pagas** (Σ separado − pago das despesas pagas, menos esses saques) e não se restitui (`falta = 0`, a API recusa restituir). Limite = as sobras dos dois no momento do saque (ao aumentar o valor, sobras + o valor atual; diminuir sempre passa), garantido por condição sobre o saldo contra a corrida ([ADR 0007](docs/decisions/0007-condicao-no-saldo.md)). A marca é escolhida ao lançar e **não muda** depois. Fora das contas a pagar; na composição do saldo desconta das sobras, nunca entra em "saques a restituir".
- **Ações em lote** (feature 25): separar, pagar e restituir até 30 contas numa gravação só, **tudo ou nada**, pelo valor que a pessoa confirmou ([ADR 0008](docs/decisions/0008-lote-num-commit-so.md)). As regras são as da ação de uma conta (a de uma **é** o lote de uma); desfazer é sempre conta por conta.
- **Categoria**: lista única para receita, despesa e saque. Excluir é **bloqueado** se houver qualquer lançamento usando; o caminho é **mover** os lançamentos antes.
- **Usuário**: `user_id` imutável; nome e cor mudam (o nome é a seed do avatar, de propósito). Lançamentos referenciam sempre `user_id`.
- **Dinheiro em centavos inteiros** (`int64` no Go, `number` inteiro no TS). Formatação só na borda: `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`. Datas `AAAA-MM-DD`, mês `AAAA-MM`, fuso `America/Sao_Paulo`.
- **Fora do MVP — não criar**: metas/caixinhas, várias contas ou saldo real do banco, cartão de crédito, notificações, divisão automática, cadastro de usuário, recuperação de senha.

## Arquitetura e convenções

- **Onde mora a regra**: tudo que é **derivado** (estado, atrasada, pessoa efetiva, valor efetivo, saldo, lista limpa de despesas, alcance de recorrência) é calculado no **Go**. O front recebe a lista limpa e só **soma, agrupa e filtra** (totais da Home, Gestão, Gráficos) — [ADR 0004](docs/decisions/0004-regra-derivada-no-backend.md). Nenhuma regra de negócio é reimplementada no front "para adiantar".
- **Backend** (detalhe em `backend/CLAUDE.md`): Go, router **Gin** atrás do adaptador `aws-lambda-go-api-proxy/gin`, uma Lambda só ([ADR 0002](docs/decisions/0002-go-lambda-serverless-v3.md)). Domínio puro em `internal/domain` (sem IO, porta do `dominio.mjs`); um pacote por módulo com `handler.go` (HTTP) + `service.go` (regra) + `store.go` (DynamoDB). `log/slog` estruturado, erros embrulhados com `%w`, sem estado global.
- **Dados**: DynamoDB `PAY_PER_REQUEST` com `DeletionPolicy: Retain`, tabela única `luna-tb-main-{stage}` ([ADR 0005](docs/decisions/0005-tabela-unica-por-tipo.md)), atributos em **snake_case inglês**. **Backup contínuo (PITR) só em prd, com 7 dias de retenção**; dev sem backup. Carga inicial pelos scripts de uso único em `backend/scripts/` (`seed-users.sh`, `seed-data.sh`).
- **Nomes no código em inglês**, textos da interface em **pt-BR** exatamente como no handoff. Glossário: despesa `expense` · receita `income` · saque `withdrawal` · restituição `repayment` · separar/separação `reserve`/`reservation` · pagamento `payment` · estorno `reversal` · saldo `balance` · responsável `responsible_user_id` · pessoa efetiva `effective_user_id` · modelo recorrente `recurring` (`recurring_id`) · ocorrência `occurrence` (`occurrence_date`) · fantasma `ghost` · parcela `installment` · categoria `category` · alcance `scope` (`only_this` | `this_and_following`) · atrasada `overdue`. Estados: `pending` | `reserved` | `paid`.
- **Auth** ([ADR 0003](docs/decisions/0003-sessao-cookie-mesma-origem.md), [ADR 0006](docs/decisions/0006-login-simples.md)): login só por senha; a senha identifica o `user_id`. A senha fica **em texto, como SecureString no SSM** (`/luna/{stage}/password/{user_id}`), definida pelo dono com `aws ssm put-parameter`; as duas precisam ser **diferentes**. Sem hash e sem limite de tentativas, por decisão do dono (app simples, dois usuários fixos). **Cookie de sessão httpOnly, `Secure`, `SameSite=Strict`**, longa duração (o PWA fica instalado), com token opaco e só o sha256 dele na tabela. A Lambda **só aceita chamadas que vêm do CloudFront**: ele manda o header `X-Luna-Origin` com o segredo de `/luna/{stage}/origin-secret`, que precisa existir no SSM antes do deploy do stage (detalhe em `docs/infra.md`). A API é servida **atrás do mesmo CloudFront do site em `/api/*`**: mesma origem, sem CORS e sem cookie de terceiros. **A fronteira é o backend**: toda rota exige sessão (menos login e health) e toda escrita confere dono quando a regra exige.
- **Frontend** (detalhe em `frontend/CLAUDE.md`): celular primeiro (390 px de referência; desktop = coluna central de 390–480 px). Tokens do `docs/handoff/tokens/` viram CSS do app; fontes Manrope e Fraunces **servidas localmente** (sem CDN). Ícones `lucide-react`. Avatar `animal-avatar-generator` com **versão fixa exata** no `package.json` (seed = nome, fundo = cor). Estado se distingue por **forma + cor** (SVGs em `docs/handoff/assets/status/`). Toques ≥ 44 px, contraste ≥ 4,5:1, respeitar `prefers-reduced-motion`.
- **Segurança**: React escapa strings (proibido `dangerouslySetInnerHTML`); CSP no build; segredos só no SSM (`/luna/...`), nunca no repo nem no bundle.
- **Offline**: cache **só de leitura** (último estado); ações exigem conexão. Recomendação do handoff adotada até decisão contrária.
- **Ambientes**: dev e prd por stage do Serverless. Push na `development` → deploy dev; push na `main` → deploy prd. Domínio próprio: a definir (ver backlog).

## Metodologia

- **Feature a feature, passo a passo.** O roteiro e o status de cada feature estão em [`docs/roadmap.md`](docs/roadmap.md). Cada feature tem uma spec em `docs/features/NN-nome.md` (modelo em `docs/features/_template.md`) **aprovada pelo dono antes de qualquer código**. Pedido novo, que ainda não está no roteiro, começa pela skill `nova-feature` (`.claude/skills/nova-feature/SKILL.md`: ler o código, caçar contradições, perguntar em rodadas e escrever a spec). Daí em diante, o rito completo está na skill `feature` (`.claude/skills/feature/SKILL.md`). Uma feature por vez; nada fora do escopo da spec (anote no roadmap em vez de fazer).
- **TDD estrito**: teste RED antes de qualquer código de produção. Go: `testing` + testify, table-driven para mais de um cenário, store testado com **mock do cliente DynamoDB** (como o `aws-sdk-client-mock` do Livraria), afirmando sobre a entrada do comando; nada de Docker nos testes. Front: vitest + Testing Library, `TZ=America/Sao_Paulo` fixado na config. Os números de `07-aceite.md` viram testes antes da interface.
- **Antes de commit**: `make test` + `make lint` no backend e `npm test` + `npm run check` no frontend, todos verdes.
- **Git**: trabalho direto na branch `development`, em commits pequenos por passo verde. Push na `development` (= deploy dev) ao fechar a feature, seguido de verificação no ambiente dev. **Push/merge na `main` é deploy prd: só com autorização explícita do dono**, a cada vez.
- **Pergunte em vez de inventar**: item `[EM ABERTO]` do handoff, tela não desenhada ou regra ambígua → pergunte, ou siga a recomendação registrada e deixe isso escrito na spec.

## Ambiente local

WSL2 (Linux). Go 1.26, Node 22, `aws` e `gh` instalados. Remote: `git@github.com:kcalixto/luna-pocket.git`.

## Onde está o resto (este arquivo continua sendo a fonte única das REGRAS)

Os arquivos abaixo carregam o que este não tem: **mapa do código** (`file:line`), **o porquê** das decisões, os **gotchas** e as **receitas de verificação**. Nunca reescrevem uma regra: se houver conflito, este arquivo ganha e o doc está desatualizado.

- **Índice dos docs**: [`docs/README.md`](docs/README.md).
- **Roteiro de features**: [`docs/roadmap.md`](docs/roadmap.md) · specs em [`docs/features/`](docs/features/).
- **Decisões datadas**: [`docs/decisions/`](docs/decisions/README.md).
- **Por pacote** (carrega sozinho ao mexer na pasta): `backend/CLAUDE.md`, `frontend/CLAUDE.md`.
- **Agentes**: `code-reviewer` (revisa o diff contra estas regras) e `explorer` (localiza onde algo mora). **Skills**: `nova-feature` (do pedido à spec) e `feature` (da spec aprovada ao deploy dev).

### Manter isso vivo (detalhe em `docs/self-improvement.md`)

| Quando | Faça |
|---|---|
| Fechou uma feature | Status no `docs/roadmap.md` + doc do escopo atualizado |
| Mudou comportamento de um escopo | Atualize o doc do escopo (e a regra aqui, se a regra mudou) |
| Tomou decisão estrutural / descartou alternativa | Novo ADR em `docs/decisions/` |
| Perdeu tempo com uma armadilha | Registre o gotcha com `file:line` no doc do escopo |
| Doc contradiz o código | O código ganha: corrija o doc |
| A estrutura não cobriu seu caso | Anote em "Gaps" no fim de `docs/README.md` |

## Backlog e pendências (não implementar sem pedir)

Domínio próprio e certificado (CloudFront exige ACM em `us-east-1`, como no Livraria); WAF/throttling; alarme de custo; skills de rito `deploy-dev` e `verificar-dev` (criar quando a infra existir); auditoria automática dos docs (`scripts/check-docs.mjs`, como no Livraria).

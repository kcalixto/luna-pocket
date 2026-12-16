# 00 · Fundação

> Status: feita · Roteiro: [`docs/roadmap.md`](../roadmap.md)

## Objetivo
Deixar o caminho de ponta a ponta funcionando antes de qualquer regra de negócio: um backend Go e um frontend React, ambos testados no CI e publicados em dev atrás de um único CloudFront. Ao final, abrir a URL de dev mostra a marca Luna e confirma que a API responde pela mesma origem.

## Escopo
- **Branch** `development` (já existe localmente) publicada no GitHub ao fechar a feature.
- **backend/**:
  - módulo Go `github.com/kcalixto/luna-pocket/backend`;
  - Gin com `GET /api/health` → `200 {"status":"ok","stage":"<stage>"}` e 404 em JSON para rota desconhecida em `/api/*`;
  - `cmd/api/main.go` roda na Lambda (`ginadapter.NewV2`) quando `AWS_LAMBDA_FUNCTION_NAME` existe, e como servidor HTTP local (`:8080`) fora dela;
  - Makefile com `test`, `lint`, `build` (gera `bin/bootstrap.zip` linux/arm64) e `run`;
  - golangci-lint fixado por versão via `go run`, como no fulgurite-ecs-api;
  - `package.json` só com `serverless@3`.
- **serverless.yml** (stack `luna-<stage>`, `sa-east-1`):
  - Lambda única `provided.al2023` arm64 com evento `httpApi`;
  - bucket do site privado criado pelo stack, lido pelo CloudFront via OAC (Origin Access Control);
  - CloudFront com dois comportamentos: `/api/*` → API Gateway, sem cache e repassando cookies, query e headers menos o Host; o resto → bucket. `assets/*` com cache longo e o resto sem cache, como no Livraria;
  - headers de segurança por `ResponseHeadersPolicy` (HSTS, nosniff, frame DENY, referrer-policy);
  - fallback de SPA por CloudFront Function no comportamento do site (caminho sem extensão → `/index.html`), e **não** por `CustomErrorResponses`, que valem para a distribuição inteira e transformariam um 404 da API em `index.html`;
  - outputs `SiteCdnDomain`, `SiteCdnId` e `SiteBucketName`.
- **frontend/**:
  - Vite + React + TS + vite-plugin-pwa com manifest mínimo (nome "Luna", `theme_color` `#0B1020`, ícone da lua de `docs/handoff/assets/lua.svg`);
  - tokens de `docs/handoff/tokens/tokens.css` em `src/styles/`, fontes Manrope e Fraunces locais;
  - tela provisória com a marca (lua + "Luna" em Fraunces) e uma linha discreta do estado da API (`/api/health`);
  - CSP injetada no build (`connect-src 'self'`, fontes e imagens `'self'` e `data:`);
  - proxy de `/api` no `vite dev`;
  - vitest + Testing Library com `TZ=America/Sao_Paulo` e oxlint.
- **CI** em `.github/workflows/deploy.yml`:
  - job de teste em todo push e PR: Go test + lint, npm check + test + lint;
  - job de deploy em push na `development` (dev) ou na `main` (prd): `make build`, `npx serverless@3 deploy`, build do front, `s3 sync` para o bucket lido do output do stack e invalidação do CloudFront.
- **Docs**: nascem `docs/infra.md` e `docs/testes.md`; os comandos de `backend/CLAUDE.md` e `frontend/CLAUDE.md` são completados.

## Fora do escopo
- DynamoDB e qualquer tabela → feature 02.
- SSM, login e cookie de sessão → feature 03.
- Roteamento, abas e componentes do design system → feature 04.
- Offline e ícones completos do PWA → feature 16.
- Domínio próprio, certificado e backup → backlog.

## Referências
- Regras: `CLAUDE.md` (Arquitetura, Auth, Segurança, Metodologia), ADRs [0002](../decisions/0002-go-lambda-serverless-v3.md) e [0003](../decisions/0003-sessao-cookie-mesma-origem.md).
- Infra de referência: `../livraria/backend/serverless.yml`, `../livraria/.github/workflows/deploy.yml`, `../livraria/frontend/vite.config.ts`.
- Handoff: `docs/03-design-system.md`, `tokens/`, `reference/fonts/`, `assets/lua.svg`, `07-aceite.md` (manifest: nome "Luna", `theme_color` `#0B1020`).

## Contrato da API
| Método e rota | Entrada | Saída | Erros |
|---|---|---|---|
| `GET /api/health` | — | `200 {"status":"ok","stage":"dev"}` | — |
| qualquer outra em `/api/*` | — | — | `404 {"error":"not found"}` |

## Dados
Nenhum.

## Critérios de aceite
- [x] `make -C backend test lint build` verde; `bin/bootstrap.zip` contém um `bootstrap` ELF arm64.
- [x] `npm --prefix frontend run check`, `test`, `lint` e `build` verdes; o `dist/index.html` tem a meta CSP e o `manifest.webmanifest` tem nome "Luna" e `theme_color` `#0B1020`.
- [x] Localmente, `make -C backend run` + `npm --prefix frontend run dev` mostram a marca e "API ok" em `localhost:5173`.
- [x] O CI roda os testes num PR e faz o deploy dev num push na `development`.
- [x] Em dev, pela URL do CloudFront:
  - `/` serve o app;
  - `/qualquer/rota` também serve o app (fallback de SPA);
  - `/api/health` responde 200 com `stage: dev`;
  - `/api/nao-existe` responde **404 em JSON**, e não o `index.html`;
  - os headers de segurança estão presentes;
  - o bucket do site **não** é acessível direto.

## Plano de testes (TDD)
1. Go `internal/httpapi`: `GET /api/health` devolve 200 com `status` e o `stage` injetado (table-driven com `httptest`).
2. Go `internal/httpapi`: rota desconhecida em `/api/*` devolve 404 em JSON.
3. Go `cmd/api`: um `events.APIGatewayV2HTTPRequest` para `/api/health` passado ao adaptador devolve 200. Isso prova a ligação com a Lambda sem AWS.
4. Front `src/App.test.tsx`: renderiza a marca "Luna".
5. Front `src/App.test.tsx`: com `fetch` mockado, mostra "API ok" quando `/api/health` responde 200 e um aviso discreto quando falha.
6. Infra (sem teste automático): os itens de dev dos critérios de aceite, verificados por `curl`.

## Verificação em dev
Feita em 2026-12-16 contra `d2b6kp2r1vdm9m.cloudfront.net` (stack `luna-dev`), depois do run 49835176931 do CI: todos os itens responderam como esperado.

```sh
CDN=$(aws cloudformation describe-stacks --stack-name luna-dev --region sa-east-1 \
  --query "Stacks[0].Outputs[?OutputKey=='SiteCdnDomain'].OutputValue" --output text)
curl -sI "https://$CDN/" | head -1                 # 200, text/html
curl -sI "https://$CDN/gestao" | head -1           # 200 (fallback SPA)
curl -s  "https://$CDN/api/health"                 # {"status":"ok","stage":"dev"}
curl -si "https://$CDN/api/nao-existe" | head -1   # 404, application/json
curl -sI "https://$CDN/" | grep -i -E 'strict-transport|x-frame|nosniff'
```

## Perguntas em aberto
1. **Credenciais da AWS no GitHub.** Recomendo os mesmos secrets do Livraria (`AWS_ACCESS_KEY_ID` e `AWS_SECRET_ACCESS_KEY`), cadastrados por você no repositório `kcalixto/luna-pocket`. A alternativa, mais segura e mais trabalhosa, é OIDC com uma role IAM própria do Luna.
2. **Bucket de deployment do Serverless.** Recomendo reusar o `kcalixto-serverless-framework`, o mesmo do Livraria.
3. **Bucket do site.** Recomendo bucket privado criado pelo próprio stack e lido via OAC. É diferente do Livraria, que usa bucket público de website criado à mão. A alternativa é criar à mão como no Livraria.
4. **Primeiro push da `development`.** Recomendo só no fechamento da feature, quando o CI já existe e os secrets estão cadastrados; esse push já faz o primeiro deploy dev.
5. **Proxy do `vite dev`.** Recomendo apontar para o backend local (`localhost:8080`) por padrão, com variável para apontar para dev quando quiser.

# Infra — stack, CloudFront, CI/CD e deploy

> Regras no [`CLAUDE.md`](../CLAUDE.md); decisões em [ADR 0002](decisions/0002-go-lambda-serverless-v3.md) e [ADR 0003](decisions/0003-sessao-cookie-mesma-origem.md). Aqui: onde cada peça mora, por que é assim e o que já custou tempo.

## Ambientes

| | dev | prd |
|---|---|---|
| Stack | `luna-dev` | `luna-prd` (ainda não criado) |
| Site e API | `https://d2b6kp2r1vdm9m.cloudfront.net` (API em `/api`) | — |
| Segredos SSM | `/luna/dev/origin-secret`, `/luna/dev/password-hash/*` | `/luna/prd/origin-secret` (criar antes do 1º deploy), `/luna/prd/password-hash/*` |
| Tabela | `luna-tb-main-dev` (seed via `go run ./cmd/seed -stage dev -check`) | — |

## Mapa

| Peça | Onde | Nota |
|---|---|---|
| Stack `luna-<stage>` | `backend/serverless.yml` | Serverless v3, `sa-east-1`, deployment bucket `kcalixto-serverless-framework` |
| Lambda | [`serverless.yml:28`](../backend/serverless.yml) | `provided.al2023` arm64, artefato `bin/bootstrap.zip` gerado por `make build` ([`Makefile:24`](../backend/Makefile)) |
| HTTP API | [`serverless.yml:31`](../backend/serverless.yml) | `httpApi: '*'`, payload 2.0 → `ginadapter.NewV2` |
| Lambda ou servidor local | [`cmd/api/main.go:36`](../backend/cmd/api/main.go) | decide por `AWS_LAMBDA_FUNCTION_NAME` |
| Bucket do site | `SiteBucket` + [`SiteBucketPolicy` (`serverless.yml:59`)](../backend/serverless.yml) | privado; só a distribuição lê (OAC + `AWS:SourceArn`) |
| Fallback de SPA | [`SiteRouter` (`serverless.yml:97`)](../backend/serverless.yml) | CloudFront Function só no comportamento do site |
| Distribuição | [`SiteCdn` (`serverless.yml:116`)](../backend/serverless.yml) | default → site sem cache; [`/api/*` (`:155`)](../backend/serverless.yml) → API Gateway; `assets/*` → cache longo |
| Outputs | [`serverless.yml:172`](../backend/serverless.yml) | `SiteCdnDomain`, `SiteCdnId`, `SiteBucketName` (o CI lê os dois últimos) |
| CI/CD | `.github/workflows/deploy.yml` | testes em push e PR; push na `development` → dev, na `main` → prd |
| CSP | [`frontend/vite.config.ts:23`](../frontend/vite.config.ts) | `<meta>` injetada só no build; tudo `'self'` |
| Proxy local | [`frontend/vite.config.ts:38`](../frontend/vite.config.ts) | `/api` → `localhost:8080`, ou `LUNA_API_PROXY` |

## Por que é assim

- **Uma distribuição para site e API**: o cookie de sessão (feature 03) precisa ser da mesma origem para funcionar no Safari/iOS. Por isso não há CORS nem `x-api-key`.
- **`/api/*` com origin request policy própria** (`ApiOriginRequestPolicy`): o API Gateway recusa um `Host` que não seja o dele, então o `Host` fica de fora; cookies, query e uma lista de headers (inclusive `CloudFront-Viewer-Address`) chegam na Lambda. Header novo que a Lambda precise ler entra nessa lista.
- **Bucket privado com OAC** em vez de bucket público de website (como no Livraria): o site só sai pelo CloudFront, com HTTPS e headers de segurança.

## Armadilhas

- **`CustomErrorResponses` valem para a distribuição inteira.** No Livraria, o fallback de SPA é um `404 → /index.html`. Aqui isso transformaria um 404 da API em HTML. O fallback é a `SiteRouter`, associada só ao comportamento default ([`serverless.yml:97`](../backend/serverless.yml)). Sem `s3:ListBucket` na policy, arquivo inexistente no bucket responde 403, e não 404.
- **O service worker não pode capturar a API**: `navigateFallbackDenylist` em [`vite.config.ts:61`](../frontend/vite.config.ts).
- **Não ligue `HandleMethodNotAllowed` no Gin**: o default manda método sem rota para o `NoRoute` em JSON ([`router.go`](../backend/internal/httpapi/router.go)); ligado, o Gin responde 405 em texto.
- **Cache dos objetos do site**: o `s3 sync` grava `assets/*` com `immutable` (um ano) e o resto com `no-cache`. Sem isso, o navegador guardava o `index.html` por heurística e, depois de um deploy com `--delete`, pedia um JS que não existe mais: tela em branco.
- **IP do cliente atrás do CloudFront**: o `RemoteAddr` que chega na Lambda é o IP da borda, e o `X-Forwarded-For` é falsificável. Resolvido na feature 03: o `/api/*` usa a `ApiOriginRequestPolicy` própria, que repassa `CloudFront-Viewer-Address`, e o Gin não confia em proxy nenhum. Detalhe em [`auth.md`](auth.md).
- **`/api` sem barra** não casa com `/api/*` e cai no site (devolve o `index.html`). Hoje é inofensivo.
- **A API segue alcançável direto no `execute-api`.** O caminho oficial é o CloudFront; fechar o acesso direto é backlog.

## Verificação

Em [`features/00-fundacao.md`](features/00-fundacao.md) (seção "Verificação em dev"). Local:

```sh
make -C backend build && npx --prefix backend serverless package --stage dev   # gera o template sem deploy
```

# Infra — stack, CloudFront, CI/CD e deploy

> Regras no [`CLAUDE.md`](../CLAUDE.md); decisões em [ADR 0002](decisions/0002-go-lambda-serverless-v3.md), [ADR 0003](decisions/0003-sessao-cookie-mesma-origem.md) e [ADR 0006](decisions/0006-login-simples.md). Aqui: onde cada peça mora, por que é assim e o que já custou tempo.

## Ambientes

| | dev | prd |
|---|---|---|
| Stack | `luna-dev` | `luna-prd` (criado em 2026-12-18, CloudFront `E79DC1MA8DZZ6`) |
| Site e API | `https://d2b6kp2r1vdm9m.cloudfront.net` (API em `/api`) | `https://dygu45y93s7zj.cloudfront.net` (API em `/api`) |
| Segredos SSM | `/luna/dev/origin-secret`, `/luna/dev/password/{user_id}` | `/luna/prd/origin-secret` (criado), `/luna/prd/password/{user_id}` (o dono define) |
| Tabela | `luna-tb-main-dev`, sem backup (carga: `scripts/seed-users.sh dev` + `scripts/seed-data.sh dev`) | `luna-tb-main-prd`, PITR de 7 dias (carga feita: `seed-users.sh prd` com `userA`/`userB` e `seed-categories.sh prd`) |

## Mapa

| Peça | Onde | Nota |
|---|---|---|
| Stack `luna-<stage>` | `backend/serverless.yml` | Serverless v3, `sa-east-1`, deployment bucket `kcalixto-serverless-framework` |
| Lambda | [`serverless.yml:47`](../backend/serverless.yml) | `provided.al2023` arm64, artefato `bin/bootstrap.zip` gerado por `make build` ([`Makefile:24`](../backend/Makefile)) |
| HTTP API | [`serverless.yml:53`](../backend/serverless.yml) | `httpApi: '*'`, payload 2.0 → `ginadapter.NewV2` |
| Lambda ou servidor local | [`cmd/api/main.go:66`](../backend/cmd/api/main.go) | decide por `AWS_LAMBDA_FUNCTION_NAME` |
| Tabela | [`MainTable` (`serverless.yml:60`)](../backend/serverless.yml) | PITR só em prd pela `Condition` `IsPrd` (`serverless.yml:57`); TTL `ttl` para sessões vencidas |
| Segredo de origem | [`OriginCustomHeaders` (`serverless.yml:198`)](../backend/serverless.yml) + [`requireOrigin` (`router.go:143`)](../backend/internal/httpapi/router.go) | ver seção abaixo |
| Cargas de uso único | [`backend/scripts/`](../backend/scripts) | `seed-users.sh` (dev e prd), `seed-data.sh` (só dev) |
| Bucket do site | `SiteBucket` + [`SiteBucketPolicy` (`serverless.yml:114`)](../backend/serverless.yml) | privado; só a distribuição lê (OAC + `AWS:SourceArn`) |
| Fallback de SPA | [`SiteRouter` (`serverless.yml:152`)](../backend/serverless.yml) | CloudFront Function só no comportamento do site |
| Distribuição | [`SiteCdn` (`serverless.yml:171`)](../backend/serverless.yml) | default → site sem cache; [`/api/*` (`:215`)](../backend/serverless.yml) → API Gateway; `assets/*` → cache longo |
| Outputs | [`serverless.yml:232`](../backend/serverless.yml) | `SiteCdnDomain`, `SiteCdnId`, `SiteBucketName` (o CI lê os dois últimos) |
| CI/CD | `.github/workflows/deploy.yml` | testes em push e PR; push na `development` → dev, na `main` → prd |
| CSP | [`frontend/vite.config.ts:23`](../frontend/vite.config.ts) | `<meta>` injetada só no build; tudo `'self'` |
| Proxy local | [`frontend/vite.config.ts:38`](../frontend/vite.config.ts) | `/api` → `localhost:8080`, ou `LUNA_API_PROXY` |

## Por que é assim

- **Uma distribuição para site e API**: o cookie de sessão (feature 03) precisa ser da mesma origem para funcionar no Safari/iOS. Por isso não há CORS nem `x-api-key`.
- **`/api/*` com a policy gerenciada `AllViewerExceptHostHeader`**: o API Gateway recusa um `Host` que não seja o dele, então o `Host` fica de fora; cookies, query e os demais headers chegam na Lambda.
- **Backup só em prd**: PITR (restauração para qualquer segundo dos últimos 7 dias) em `luna-tb-main-prd`; dev é descartável e se refaz pelos scripts. Restaurar cria **outra** tabela (`aws dynamodb restore-table-to-point-in-time`), que depois precisa virar a do stage.
- **Bucket privado com OAC** em vez de bucket público de website (como no Livraria): o site só sai pelo CloudFront, com HTTPS e headers de segurança.

## Segredo de origem (`X-Luna-Origin`)

**O que é.** A HTTP API tem uma URL pública própria (`https://<id>.execute-api.sa-east-1.amazonaws.com`) que não passa pelo CloudFront. Sem proteção, qualquer um que a descobrisse falaria direto com a Lambda, sem os headers de segurança do CloudFront. Para fechar isso, o CloudFront manda em toda chamada de `/api/*` o header `X-Luna-Origin` com um valor secreto, e a Lambda responde **403** a quem não o traz.

**Por onde o valor passa.**
1. O valor mora no SSM, em `/luna/<stage>/origin-secret` (SecureString).
2. No deploy, o Serverless lê o valor (`${ssm:...}`) e o grava em dois lugares:
   - no `OriginCustomHeaders` da origem da API no CloudFront ([`serverless.yml:198`](../backend/serverless.yml));
   - na variável `ORIGIN_SECRET` da Lambda ([`serverless.yml:21`](../backend/serverless.yml)).
3. O `requireOrigin` ([`router.go:143`](../backend/internal/httpapi/router.go)) compara os dois em tempo constante. Variável vazia (rodando local) desliga a checagem.

**Criar (uma vez por stage, antes do primeiro deploy dele).** O de dev já existe. Para prd:

```sh
aws ssm put-parameter --region sa-east-1 --type SecureString \
  --name /luna/prd/origin-secret --value "$(openssl rand -hex 32)"
```

Ninguém precisa saber o valor: não imprima nem copie.

**Girar** (se vazar, ou de vez em quando): rode o mesmo comando com `--overwrite` e faça o deploy de novo (push na branch do stage). O CloudFront leva alguns minutos para propagar o header novo, e nesse intervalo a API pode responder 403.

**Sintomas.**
- Sem o parâmetro, o deploy falha ao resolver `${ssm:/luna/<stage>/origin-secret}`.
- Todo `/api/*` respondendo `403 {"error":"forbidden"}`, até pelo site: o header não chegou ou não bate. Confira o `OriginCustomHeaders` da distribuição e a variável da Lambda.
- Pela URL `execute-api`, 403 é o **esperado**.

## Primeira carga de um stage

Scripts de uso único em [`backend/scripts/`](../backend/scripts) (`aws` + `jq`):

1. **Usuários** (`seed-users.sh <stage>`): cria os dois com nome e cor (da paleta de `internal/auth/colors.json`); quem já existe é pulado, porque nome e cor mudam pela tela (06). Edite a lista `USERS` no topo antes de rodar em prd. Em dev, mantenha os `user_id` `userA` e `userB`, que são os do seed.
2. **Senhas** (o dono, à mão; o script imprime o lembrete). Uma por usuário, diferentes entre si:
   ```sh
   aws ssm put-parameter --region sa-east-1 --type SecureString --overwrite \
     --name /luna/<stage>/password/<user_id> --value '<senha>'
   ```
   Para a senha não ficar no histórico do shell, leia sem eco antes: `read -rs senha` e use `--value "$senha"` (depois `unset senha`).
   A Lambda guarda as senhas em memória por 5 minutos: uma troca vale em até 5 minutos, sem deploy. Senha que bate com os dois usuários é recusada como errada.
3. **Categorias** (`seed-categories.sh <stage>`): as 10 do handoff, do `seed-categories.json` (gerado pelo golden do store). Para começar prd com outras, edite o JSON antes; depois, tudo muda em Ajustes. Recusa se o stage já tiver alguma categoria.
4. **Dados de exemplo, só dev** (`seed-data.sh dev`): grava o `seed-data.json` (33 itens, saldo 83740). O JSON é gerado pelo teste golden do store; ver [`dados.md`](dados.md).

## Armadilhas

- **`CustomErrorResponses` valem para a distribuição inteira.** No Livraria, o fallback de SPA é um `404 → /index.html`. Aqui isso transformaria um 404 da API em HTML. O fallback é a `SiteRouter`, associada só ao comportamento default ([`serverless.yml:152`](../backend/serverless.yml)). Sem `s3:ListBucket` na policy, arquivo inexistente no bucket responde 403, e não 404.
- **Navegar para `/api` nunca cai no `index.html` do precache**: `navigateFallbackDenylist` no [`vite.config.ts`](../frontend/vite.config.ts). As leituras da API passam pelo service worker só pela regra `runtimeCaching` de [`pwa-config.ts`](../frontend/src/pwa-config.ts) (feature 16): o `urlPattern` e o plugin viram texto dentro do `sw.js` (o workbox-build serializa as funções), então não podem usar `import` nem nada de fora do próprio corpo.
- **Ícones do PWA**: PNG em `frontend/public/icones/`, gerados uma vez por `node frontend/scripts/icones.mjs` (sem dependência; a lua do Lucide desenhada como dois discos).
- **Não ligue `HandleMethodNotAllowed` no Gin**: o default manda método sem rota para o `NoRoute` em JSON ([`router.go`](../backend/internal/httpapi/router.go)); ligado, o Gin responde 405 em texto.
- **Deploy feito e o navegador mostra a versão antiga** (a aba anônima mostra a nova): é o service worker do PWA, não o CloudFront, que o CI já invalida (`deploy.yml`). Detalhe em `frontend/CLAUDE.md`.
- **Cache dos objetos do site**: o `s3 sync` grava `assets/*` com `immutable` (um ano) e o resto com `no-cache`. Sem isso, o navegador guardava o `index.html` por heurística e, depois de um deploy com `--delete`, pedia um JS que não existe mais: tela em branco.
- **IP do cliente atrás do CloudFront**: o `RemoteAddr` que chega na Lambda é o IP da borda, e o `X-Forwarded-For` é falsificável. Hoje nada usa o IP (sem limite de tentativas, ADR 0006) e o Gin não confia em proxy nenhum. Se precisar, repasse o `CloudFront-Viewer-Address` por uma origin request policy própria.
- **`/api` sem barra** não casa com `/api/*` e cai no site (devolve o `index.html`). Hoje é inofensivo.

## Verificação

Em [`features/00-fundacao.md`](features/00-fundacao.md) (seção "Verificação em dev"). Local:

```sh
make -C backend build && npx --prefix backend serverless package --stage dev   # gera o template sem deploy
```

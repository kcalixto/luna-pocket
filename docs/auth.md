# Auth: login, sessão e limite de tentativas

Login só por senha; a senha diz quem está entrando. Regras no `CLAUDE.md` da raiz e no [ADR 0003](decisions/0003-sessao-cookie-mesma-origem.md); spec em [`features/03-login-e-sessao.md`](features/03-login-e-sessao.md).

## Mapa

| O quê | Onde | Nota |
|---|---|---|
| Hash da senha | [`password.go:31`](../backend/internal/auth/password.go) | argon2id, formato PHC, 19 MiB / 2 passadas |
| De quem é a senha | [`password.go:74`](../backend/internal/auth/password.go) | confere contra **todos** os hashes |
| Hashes no SSM | [`hashes.go:42`](../backend/internal/auth/hashes.go) | `/luna/{stage}/password-hash/{user_id}`, cache de 5 min |
| Login | [`service.go:81`](../backend/internal/auth/service.go) | limite → senha → sessão |
| Sessão | [`service.go:128`](../backend/internal/auth/service.go) | pelo sha256 do token; vencida ou revogada = sem sessão |
| Senha nova | [`service.go:176`](../backend/internal/auth/service.go) | ≥ 8, confirmação, não pode ser a da outra pessoa |
| Contadores | [`store.go:186`](../backend/internal/auth/store.go) | `ADD` com TTL na partição `LOGINFAIL` |
| Middleware | [`handler.go:100`](../backend/internal/auth/handler.go) | 401 em JSON; usuário no contexto (`CurrentUser`) |
| IP do cliente | [`handler.go:125`](../backend/internal/auth/handler.go) | `CloudFront-Viewer-Address`, nunca `X-Forwarded-For` |
| Cookie | [`handler.go:139`](../backend/internal/auth/handler.go) | `luna_session`, `HttpOnly; Secure; SameSite=Strict; Path=/api`, 1 ano |
| Rotas | [`router.go:28`](../backend/internal/httpapi/router.go) | só `/api/health` e `/api/login` abertas; o 404 também exige sessão ([`router.go:58`](../backend/internal/httpapi/router.go)) |
| Definir senha | [`cmd/user/main.go:32`](../backend/cmd/user/main.go) | sem eco no terminal; dev e prd |
| Tela | [`Login.tsx:17`](../frontend/src/telas/Login.tsx) | textos de erro em [`Login.tsx:8`](../frontend/src/telas/Login.tsx) |
| Abertura do app | [`App.tsx:9`](../frontend/src/App.tsx) | `/api/me` decide entre Login e casca |

## Por que é assim

- **Senha no SSM, não na tabela**: o hash é segredo de configuração, trocado pelo dono com o `cmd/user`. A Lambda só lê (`ssm:GetParametersByPath` no caminho do stage); a chave é a `aws/ssm`, que dispensa permissão de KMS.
- **Conferir contra todos os hashes**: a senha identifica o usuário. Parar no primeiro que bate faria o tempo de resposta revelar de quem é a senha.
- **Token só no cookie**: a tabela guarda o sha256. Quem ler a tabela não consegue entrar.
- **Logout marca `revoked`** em vez de apagar: a Lambda continua sem `DeleteItem`. O TTL do DynamoDB limpa sessões e contadores vencidos.
- **CSRF**: `SameSite=Strict`, mesma origem (sem CORS) e login só com `Content-Type: application/json`. Um formulário de outro site não consegue mandar JSON sem preflight.
- **Limite por IP e global**: o IP vem do header que o próprio CloudFront escreve. A URL `execute-api` direta ainda é pública, e lá o header pode ser forjado; o limite global (50 por 15 min) e a lentidão do argon2id cobrem isso até existir WAF (backlog).

## Armadilhas

- **A policy gerenciada `AllViewerExceptHostHeader` não repassa `CloudFront-Viewer-Address`**: o `/api/*` usa a `ApiOriginRequestPolicy` (`backend/serverless.yml`), com lista própria de headers. Header novo que a Lambda precise ler tem que entrar nessa lista, senão chega vazio.
- **IPv6 no `CloudFront-Viewer-Address` vem sem colchetes** (`2001:db8::1:443`): a porta é o que vem depois do **último** `:`.
- **O Gin confia em `X-Forwarded-For` por padrão**: o router chama `SetTrustedProxies(nil)`. Não use `c.ClientIP()` para decisão de segurança; use `auth.ClientIP`.
- **Usuário com hash mas sem item `USER`** dá erro 500 no login (não 401): crie o usuário antes (`cmd/user` exige `-name` e `-color` para usuário novo).
- **Trocar a senha vale em até 5 minutos** (cache dos hashes na Lambda).
- **Cookie `Secure` em `http://localhost`**: Chrome e Firefox aceitam em localhost. Para testar o login local: `TABLE_NAME=luna-tb-main-dev STAGE=dev make run` + `npm run dev`.
- **Testes com argon2id sob `-race`** levam alguns segundos: os hashes de teste são gerados uma vez só (`sync.Once` em `service_test.go`).

## Verificação

```sh
make -C backend test lint
cd backend && go run ./cmd/user -stage dev -id userA   # o dono, com a senha dele
curl -s -o /dev/null -w '%{http_code}\n' https://d2b6kp2r1vdm9m.cloudfront.net/api/me   # 401
```

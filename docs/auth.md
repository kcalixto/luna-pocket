# Auth: login e sessão

Login só por senha; a senha diz quem está entrando. Regras no `CLAUDE.md` da raiz, no [ADR 0003](decisions/0003-sessao-cookie-mesma-origem.md) e no [ADR 0006](decisions/0006-login-simples.md); spec em [`features/03-login-e-sessao.md`](features/03-login-e-sessao.md).

## Mapa

| O quê | Onde | Nota |
|---|---|---|
| Senhas no SSM | [`passwords.go:37`](../backend/internal/auth/passwords.go) | `/luna/{stage}/password/{user_id}`, SecureString em texto, cache de 5 min |
| De quem é a senha | [`passwords.go:72`](../backend/internal/auth/passwords.go) | sha256 dos dois lados, tempo constante, contra **todas**; bater com mais de uma = recusa |
| Login | [`service.go:72`](../backend/internal/auth/service.go) | senha → usuário → sessão |
| Sessão | [`service.go:99`](../backend/internal/auth/service.go) | pelo sha256 do token; vencida ou revogada = sem sessão |
| Sessões na tabela | [`store.go:118`](../backend/internal/auth/store.go) | `pk=SESSION`, `sk=sha256(token)`; criar nunca sobrescreve |
| Middleware | [`handler.go:126`](../backend/internal/auth/handler.go) | 401 em JSON; usuário no contexto (`CurrentUser`) |
| Cookie | [`handler.go:148`](../backend/internal/auth/handler.go) | `luna_session`, `HttpOnly; Secure; SameSite=Strict; Path=/api`, 1 ano |
| Rotas | [`router.go:72`](../backend/internal/httpapi/router.go) | só `/api/health` e `/api/login` abertas; o 404 também exige sessão ([`router.go:137`](../backend/internal/httpapi/router.go)) |
| Segredo de origem | [`router.go:143`](../backend/internal/httpapi/router.go) | `X-Luna-Origin`; detalhe em [`infra.md`](infra.md#segredo-de-origem-x-luna-origin) |
| Usuários | [`backend/scripts/seed-users.sh`](../backend/scripts/seed-users.sh) | cria nome e cor; pula quem já existe e recusa cor fora de `colors.json` |
| Perfil (`PUT /api/me`) | [`profile.go:57`](../backend/internal/auth/profile.go) | só o próprio (sem id na rota); nome 1–40 e diferente do da outra pessoa; cor ∈ [`colors.json`](../backend/internal/auth/colors.json); grava em [`store.go:95`](../backend/internal/auth/store.go) com `attribute_exists(pk)` |
| Tela | [`Login.tsx:17`](../frontend/src/telas/Login.tsx) | textos de erro em [`Login.tsx:7`](../frontend/src/telas/Login.tsx) |
| Hoje do app | [`service.go:123`](../backend/internal/auth/service.go) (`Today`) | `/api/me` devolve `today` (AAAA-MM-DD em São Paulo); o front tira o mês atual daí |
| Abertura do app | [`App.tsx:15`](../frontend/src/App.tsx) | `/api/me` decide entre Login e casca; detalhe em [`ui.md`](ui.md) |

## Por que é assim

- **Senha em texto no SSM**, sem hash e sem limite de tentativas: decisão do dono, por simplicidade (ADR 0006). A Lambda só lê (`ssm:GetParametersByPath` no caminho do stage); a chave é a `aws/ssm`, que dispensa permissão de KMS.
- **Conferir contra todas, em tempo constante**: a senha identifica o usuário. Parar na primeira que bate, ou comparar direto strings de tamanhos diferentes, deixaria o tempo de resposta revelar algo. Comparar o sha256 dos dois lados dá tamanho fixo.
- **As duas senhas precisam ser diferentes**: com senhas iguais, o login viraria um sorteio (a ordem de um map no Go é aleatória). Por isso a senha que bate com mais de um usuário é recusada como errada.
- **Token só no cookie**: a tabela guarda o sha256. Quem ler a tabela não consegue entrar.
- **Logout marca `revoked`** em vez de apagar: a Lambda continua sem `DeleteItem`. O TTL do DynamoDB limpa as sessões vencidas.
- **CSRF**: `SameSite=Strict`, mesma origem (sem CORS) e login só com `Content-Type: application/json`. Um formulário de outro site não consegue mandar JSON sem preflight.
- **O front ainda trata `429`** ("Muitas tentativas…"), mesmo sem limite no backend: fica pronto caso um limite ou o throttling do API Gateway volte.

- **Nome do perfil diferente do da outra pessoa**: o nome é a seed do avatar; dois nomes iguais dariam dois animais iguais. A cor pode repetir. Dois renomeios simultâneos para o mesmo nome passam os dois (sem trava entre os itens): com dois usuários, aceito (spec 06).
- **A paleta do perfil é uma só** (`internal/auth/colors.json`, as 8 cores do handoff): o Go a embute e o front a importa ([`perfil/cores.ts`](../frontend/src/perfil/cores.ts)), como o `options.json` das categorias.

## Armadilhas

- **O Gin confia em `X-Forwarded-For` por padrão**: o router chama `SetTrustedProxies(nil)`. Não use `c.ClientIP()` para decisão de segurança; atrás do CloudFront ele devolve o IP da borda.
- **Senhas iguais dão `401` para os dois**, sem aviso: se ninguém entra com a senha certa, confira se as duas não ficaram iguais no SSM.
- **Rodar `seed-users.sh` de novo não muda nome nem cor** de quem já existe (pula, com aviso): o perfil é da tela. Para forçar, edite o item na tabela.
- **Senha sem item `USER`** dá erro 500 no login (não 401). Rode `scripts/seed-users.sh <stage>` antes de criar as senhas, com o mesmo `user_id`.
- **Trocar a senha vale em até 5 minutos** (cache na Lambda), e **não** derruba as sessões abertas. Para expulsar alguém, marque `revoked` nas sessões dele na tabela.
- **O segredo de origem precisa existir no SSM antes do deploy** do stage (`${ssm:...}` no `serverless.yml`): sem `/luna/prd/origin-secret`, o deploy de prd falha. Ele vai em texto no template gerado em `.serverless/` (ignorado pelo git) e na env da Lambda.
- **Cookie `Secure` em `http://localhost`**: Chrome e Firefox aceitam em localhost. Para testar o login local: `TABLE_NAME=luna-tb-main-dev STAGE=dev make run` + `npm run dev`.

## Verificação

```sh
make -C backend test lint
aws ssm put-parameter --region sa-east-1 --type SecureString --overwrite \
  --name /luna/dev/password/userA --value '<senha>'   # o dono
curl -s -o /dev/null -w '%{http_code}\n' https://d2b6kp2r1vdm9m.cloudfront.net/api/me   # 401
```

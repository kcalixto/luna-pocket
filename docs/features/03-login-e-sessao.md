# 03 · Login e sessão

> Status: feita (2026-12-16) · Roteiro: [`docs/roadmap.md`](../roadmap.md)

## Objetivo
Entrar no app só com a senha. A senha diz quem está entrando. A sessão é um cookie httpOnly de longa duração (o PWA fica instalado). A partir daqui, toda rota da API exige sessão, menos `/api/health` e `/api/login` ([ADR 0003](../decisions/0003-sessao-cookie-mesma-origem.md), D6 do handoff).

## Escopo
- **Usuários** na tabela (`pk=USER`, `sk=user_id`, `name`, `color`).
  - Gravados pelo `backend/scripts/seed-users.sh <stage>` (dev e prd, uma vez). O dono edita a lista no topo do script com os nomes e cores reais.
- **Senhas** em texto, como SecureString no SSM, em `/luna/{stage}/password/{user_id}` ([ADR 0006](../decisions/0006-login-simples.md)). Nunca no repo, na tabela ou no log.
  - O dono define com `aws ssm put-parameter`. As duas precisam ser diferentes.
  - A Lambda lê o caminho inteiro e guarda em memória por 5 minutos.
  - A conferência compara o sha256 dos dois lados em tempo constante, contra todas as senhas.
- **Sessão** na tabela (`pk=SESSION`, `sk=sha256(token)`, `user_id`, `expires_at`, `ttl`, `revoked?`).
  - O token é de 32 bytes aleatórios. A tabela guarda só o hash do token.
  - Validade de 1 ano. Logout marca `revoked` (a Lambda continua sem `DeleteItem`). O TTL do DynamoDB limpa as vencidas.
- **Cookie** `luna_session`: `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api`, `Max-Age` de 1 ano.
- **URL `execute-api` fechada**: o CloudFront manda `X-Luna-Origin` com o segredo de `/luna/{stage}/origin-secret` (SSM, resolvido no deploy), e a Lambda recusa sem ele (`403`, antes de qualquer rota).
- O Gin não confia em `X-Forwarded-For` (`SetTrustedProxies(nil)`).
- **Rotas**:
  - `POST /api/login` `{password}`: `200 {user}` + cookie; `401 {"error":"wrong_password"}`. Exige `Content-Type: application/json`, porque um formulário de outro site não consegue mandar JSON sem preflight.
  - `POST /api/logout` → `204` e o cookie apagado.
  - `GET /api/me` → `200 {user, users}`; `401` sem sessão válida.
  - Middleware `RequireSession` para todo o resto do grupo `/api`.
- **Front**:
  - Tela **Login** como no handoff: lua, "Luna", subtítulo, **Sua senha** com mostrar/ocultar, ajuda "Cada um tem a sua. A senha diz quem está entrando.", **Entrar**.
  - O erro aparece inline abaixo do campo. Essa parte não foi desenhada; os textos estão em Perguntas.
  - O app abre consultando `/api/me`: sem sessão mostra o Login; com sessão mostra a casca provisória ("Olá, {nome}" + **Sair**) até a Home (features 04 e 06).

## Fora do escopo
- Trocar nome, cor ou senha pela interface (Ajustes, feature 15 ou a que o roteiro indicar). Por ora, senha pelo `aws ssm put-parameter` e nome/cor pelo `seed-users.sh`.
- Limite de tentativas (removido por decisão do dono, ADR 0006). O front continua tratando um eventual `429`.
- WAF e throttling do API Gateway (backlog).

## Referências
`docs/handoff/docs/04-telas.md` (Login), `06-decisoes.md` (D6), `reference/telas/Login.html`, ADR 0003, ADR 0006, `docs/infra.md` (segredo de origem).

## Dados
| pk | sk | atributos |
|---|---|---|
| `USER` | user_id | name, color |
| `SESSION` | sha256 do token (hex) | user_id, created_at, expires_at, ttl, revoked? |

## Critérios de aceite
- [x] A senha identifica o usuário: confere contra **todas**, em tempo constante (sha256 dos dois lados). Prefixo, espaço a mais ou senha vazia não conferem; senha guardada vazia nunca confere; senha que bate com os dois usuários é recusada.
- [x] Login certo devolve o usuário daquela senha e grava a sessão com o hash do token (nunca o token).
- [x] Senha errada dá `401` e não grava sessão.
- [x] Sem o header `X-Luna-Origin` certo, qualquer rota dá `403`.
- [x] O cookie sai com `HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=31536000`.
- [x] `/api/me` com cookie válido → `200`. Sem cookie, com token desconhecido, revogado ou vencido → `401`.
- [x] Logout revoga a sessão e apaga o cookie (`Max-Age=0`).
- [x] `/api/health` e `/api/login` abertos; qualquer outra rota `/api/*` sem sessão → `401` em JSON (rota inexistente com sessão continua `404`).
- [x] `POST /api/login` sem `Content-Type: application/json` → `415`.
- [x] Um `X-Forwarded-For` falsificado é ignorado pelo Gin.
- [x] As senhas são lidas de `/luna/{stage}/password/`, com paginação e cache de 5 minutos.
- [x] Front:
  - sem sessão mostra o Login;
  - Entrar com a senha certa mostra "Olá, {nome}";
  - senha errada mostra o erro inline e mantém o campo;
  - 429 mostra o texto de espera (pronto para o futuro; hoje o backend não devolve 429);
  - mostrar/ocultar alterna o tipo do campo;
  - Sair volta ao Login.
- [x] `make -C backend test lint` e `npm test`, `npm run check` e `npm run lint` no front, todos verdes.

## Plano de testes (TDD)
1. `auth/passwords_test.go`: de quem é a senha, contra todas.
2. `auth/store_test.go` (mock DynamoDB e SSM): sessão (put, get, revoke), usuários, senhas do SSM (caminho, paginação, cache).
3. `auth/service_test.go`: login certo e errado, sessão vencida e revogada.
4. `auth/handler_test.go` (`httptest` sobre o engine): cookie, códigos, `415`, middleware.
5. Front: `Login.test.tsx` e `App.test.tsx`.

## Verificação em dev
1. **O dono** define as duas senhas (fora do alcance do agente). Os usuários de dev já foram gravados pelo `scripts/seed-users.sh dev`:
   ```sh
   aws ssm put-parameter --region sa-east-1 --type SecureString --overwrite --name /luna/dev/password/userA --value '<senha>'
   aws ssm put-parameter --region sa-east-1 --type SecureString --overwrite --name /luna/dev/password/userB --value '<outra senha>'
   ```
2. No celular, abrir `https://d2b6kp2r1vdm9m.cloudfront.net`: Login → senha de cada um → "Olá, {nome}" → Sair.
3. Antes do deploy de **prd**, o parâmetro `/luna/prd/origin-secret` precisa existir (o deploy falha sem ele). O de dev foi criado pelo agente com valor aleatório.
4. O agente confere:
   - `curl /api/me` sem cookie → `401`;
   - `describe-continuous-backups` da tabela de dev → PITR desligado;
   - a URL `execute-api` direta → `403`;
   - o cookie com os atributos certos (via `curl -i`).

**Resultado (2026-12-16, CI `8098a5a` e `dc0ddf7` verdes):** `/api/health` 200; `/api/me` sem cookie 401; rota inexistente sem sessão 401; senha errada 401 `wrong_password` (prova que a Lambda lê `/luna/dev/password/`); login sem JSON 415; `execute-api` direto 403 `forbidden`; PITR de dev `DISABLED`; sem erros no log da Lambda. Os atributos do cookie são cobertos pelo teste do handler; o login no celular foi conferido pelo dono, que seguiu para a 04. No caminho apareceu o service worker servindo versão velha depois do deploy, corrigido em `dc0ddf7` (`frontend/CLAUDE.md`).

## Perguntas em aberto (seguindo a recomendação)
- **Textos do erro** (tela não desenhada):
  - senha errada: "Senha incorreta. Confira e tente de novo.";
  - erro do servidor: "Não deu para entrar agora. Tente de novo.";
  - Sair que falhou: "Não deu para sair. Tente de novo.";
  - 429: "Muitas tentativas. Espere alguns minutos e tente de novo.";
  - sem conexão: "Sem conexão. Tente de novo quando a internet voltar."
- **Duração da sessão**: 1 ano, sem renovação automática.
- **Usuários em prd**: o dono edita a lista do `scripts/seed-users.sh` com os nomes e cores reais e roda `./scripts/seed-users.sh prd` uma vez.

## Mudança depois da revisão do dono (2026-12-16)
A primeira versão tinha hash argon2id, o comando `cmd/user` e um limite de tentativas atômico no DynamoDB. O dono achou complexidade demais para dois usuários fixos e pediu senha em texto no SSM, sem limite (ADR 0006). Na mesma revisão:
- o `cmd/seed` virou `backend/scripts/seed-data.sh` (só dev, sem usuários), e os usuários ganharam o `seed-users.sh`;
- o backup contínuo (PITR) ficou só em prd, com 7 dias.

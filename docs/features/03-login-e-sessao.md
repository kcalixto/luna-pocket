# 03 · Login e sessão

> Status: em andamento (aprovação delegada pelo dono em 2026-12-16: seguir até precisar de validação ou de uma decisão dele) · Roteiro: [`docs/roadmap.md`](../roadmap.md)

## Objetivo
Entrar no app só com a senha. A senha diz quem está entrando. A sessão é um cookie httpOnly de longa duração (o PWA fica instalado). A partir daqui, toda rota da API exige sessão, menos `/api/health` e `/api/login` ([ADR 0003](../decisions/0003-sessao-cookie-mesma-origem.md), D6 do handoff).

## Escopo
- **Usuários** na tabela (`pk=USER`, `sk=user_id`, `name`, `color`).
  - O `cmd/seed` grava os dois do seed em dev. O `Reset` não apaga usuários.
- **Senhas**: hash argon2id (formato PHC) no SSM, em `/luna/{stage}/password-hash/{user_id}` (SecureString). Nunca no repo, na tabela ou no log.
  - A Lambda lê o caminho inteiro e guarda em memória por 5 minutos.
- **`cmd/user`**: cria ou atualiza um usuário (`-name`, `-color`) e define a senha.
  - A senha é lida do terminal sem eco, duas vezes.
  - Recusa senha curta (< 8) ou igual à da outra pessoa, porque a senha identifica quem entra.
  - Valida tudo antes de gravar; depois de gravar o hash, **encerra as sessões abertas** daquele usuário.
  - Aceita dev e prd: é assim que prd ganha os usuários. Quem roda é o dono.
- **Sessão** na tabela (`pk=SESSION`, `sk=sha256(token)`, `user_id`, `expires_at`, `ttl`, `revoked?`).
  - O token é de 32 bytes aleatórios. A tabela guarda só o hash do token.
  - Validade de 1 ano. Logout marca `revoked` (a Lambda continua sem `DeleteItem`). O TTL do DynamoDB limpa as vencidas.
- **Cookie** `luna_session`: `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api`, `Max-Age` de 1 ano.
- **Limite de tentativas** (contadores na tabela, com TTL, janela de 15 minutos):
  - a vaga é **reservada de forma atômica antes** de conferir a senha (soma condicionada a estar abaixo do máximo), e um login certo devolve a vaga; assim uma rajada paralela não fura o limite e a tentativa bloqueada nem roda o argon2id;
  - 5 senhas erradas por IP (IPv6 pela faixa /64) → `429`;
  - 100 erradas no total → `429` para todos;
  - concorrência reservada na Lambda não é possível (a conta tem limite total de 20); esse limite já segura rajadas.
- **URL `execute-api` fechada**: o CloudFront manda `X-Luna-Origin` com o segredo de `/luna/{stage}/origin-secret` (SSM, resolvido no deploy), e a Lambda recusa sem ele (`403`, antes de qualquer rota).
- **IP do cliente**: header `CloudFront-Viewer-Address`.
  - Ele é repassado por uma origin request policy própria do `/api/*`, que substitui a gerenciada. Essa policy repassa uma lista de headers necessários, todos os cookies e a query.
  - O Gin não confia mais em `X-Forwarded-For` (`SetTrustedProxies(nil)`).
  - Sem o header (local), vale o `RemoteAddr`.
- **Rotas**:
  - `POST /api/login` `{password}`: `200 {user}` + cookie; `401 {"error":"wrong_password"}`; `429 {"error":"too_many_attempts"}` + `Retry-After`. Exige `Content-Type: application/json`, porque um formulário de outro site não consegue mandar JSON sem preflight.
  - `POST /api/logout` → `204` e o cookie apagado.
  - `GET /api/me` → `200 {user, users}`; `401` sem sessão válida.
  - Middleware `RequireSession` para todo o resto do grupo `/api`.
- **Front**:
  - Tela **Login** como no handoff: lua, "Luna", subtítulo, **Sua senha** com mostrar/ocultar, ajuda "Cada um tem a sua. A senha diz quem está entrando.", **Entrar**.
  - O erro aparece inline abaixo do campo. Essa parte não foi desenhada; os textos estão em Perguntas.
  - O app abre consultando `/api/me`: sem sessão mostra o Login; com sessão mostra a casca provisória ("Olá, {nome}" + **Sair**) até a Home (features 04 e 06).

## Fora do escopo
- Trocar nome, cor ou senha pela interface (Ajustes, feature 15 ou a que o roteiro indicar). Por ora, só pelo `cmd/user`.
- WAF e throttling do API Gateway (backlog). Risco aceito até lá: alguém com muitos IPs ainda consegue esgotar o limite global (100 por 15 min) e travar o login dos dois durante o ataque.

## Referências
`docs/handoff/docs/04-telas.md` (Login), `06-decisoes.md` (D6), `reference/telas/Login.html`, ADR 0003, `docs/infra.md` (gotcha do IP).

## Dados
| pk | sk | atributos |
|---|---|---|
| `USER` | user_id | name, color |
| `SESSION` | sha256 do token (hex) | user_id, created_at, expires_at, ttl, revoked? |
| `LOGINFAIL` | `ip#<ip>#<janela>` ou `all#<janela>` | count, ttl |

## Critérios de aceite
- [ ] O hash argon2id faz ida e volta. Senha errada não confere. A comparação é em tempo constante e roda contra **todos** os hashes, sem sair no primeiro.
- [ ] Login certo devolve o usuário daquela senha e grava a sessão com o hash do token (nunca o token).
- [ ] Senha errada dá `401` e conta a falha (no IP e no total). Com 5 falhas no IP, a 6ª tentativa dá `429` sem conferir a senha, mesmo com a senha certa. 20 tentativas paralelas: 5 conferidas, 15 bloqueadas.
- [ ] Sem o header `X-Luna-Origin` certo, qualquer rota dá `403`.
- [ ] Trocar a senha pelo `cmd/user` encerra as sessões abertas daquele usuário.
- [ ] O cookie sai com `HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=31536000`.
- [ ] `/api/me` com cookie válido → `200`. Sem cookie, com token desconhecido, revogado ou vencido → `401`.
- [ ] Logout revoga a sessão e apaga o cookie (`Max-Age=0`).
- [ ] `/api/health` e `/api/login` abertos; qualquer outra rota `/api/*` sem sessão → `401` em JSON (rota inexistente com sessão continua `404`).
- [ ] `POST /api/login` sem `Content-Type: application/json` → `415`.
- [ ] O IP vem de `CloudFront-Viewer-Address`; um `X-Forwarded-For` falsificado é ignorado.
- [ ] `cmd/user` recusa senha curta, senhas diferentes na confirmação e senha igual à da outra pessoa.
- [ ] Front:
  - sem sessão mostra o Login;
  - Entrar com a senha certa mostra "Olá, {nome}";
  - senha errada mostra o erro inline e mantém o campo;
  - 429 mostra o texto de espera;
  - mostrar/ocultar alterna o tipo do campo;
  - Sair volta ao Login.
- [ ] `make -C backend test lint` e `npm test`, `npm run check` e `npm run lint` no front, todos verdes.

## Plano de testes (TDD)
1. `auth/password_test.go`: hash e conferência, formato PHC, comparação contra todos.
2. `auth/store_test.go` (mock DynamoDB): sessão (put, get, revoke), contadores (`ADD` com TTL), usuários.
3. `auth/service_test.go`: login certo e errado, limite por IP e global, sessão vencida e revogada.
4. `auth/handler_test.go` (`httptest` sobre o engine): cookie, códigos, `415`, middleware, IP.
5. `cmd/user`: validação da senha.
6. Front: `Login.test.tsx` e `App.test.tsx`.

## Verificação em dev
1. **O dono** define as duas senhas (fora do alcance do agente):
   ```sh
   cd backend && go run ./cmd/user -stage dev -id userA
   go run ./cmd/user -stage dev -id userB
   ```
2. No celular, abrir `https://d2b6kp2r1vdm9m.cloudfront.net`: Login → senha de cada um → "Olá, {nome}" → Sair.
3. Antes do deploy de **prd**, o parâmetro `/luna/prd/origin-secret` precisa existir (o deploy falha sem ele). O de dev foi criado pelo agente com valor aleatório.
4. O agente confere:
   - `curl /api/me` sem cookie → `401`;
   - 6 senhas erradas → `429`;
   - a URL `execute-api` direta → `403`;
   - o cookie com os atributos certos (via `curl -i`).

## Perguntas em aberto (seguindo a recomendação)
- **Textos do erro** (tela não desenhada):
  - senha errada: "Senha incorreta. Confira e tente de novo.";
  - erro do servidor: "Não deu para entrar agora. Tente de novo.";
  - Sair que falhou: "Não deu para sair. Tente de novo.";
  - 429: "Muitas tentativas. Espere alguns minutos e tente de novo.";
  - sem conexão: "Sem conexão. Tente de novo quando a internet voltar."
- **Duração da sessão**: 1 ano, sem renovação automática.
- **Usuários em prd**: são criados pelo dono com o `cmd/user`, com os nomes e cores reais do casal.

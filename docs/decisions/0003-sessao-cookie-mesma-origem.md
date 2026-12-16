# 0003 · Sessão por cookie httpOnly e API na mesma origem

Data: 2026-12-16

## Contexto
O Livraria usa `x-api-key` embarcada no bundle + JWT por perfil, com a API exposta direto no `execute-api`. O handoff do Luna (D6) pede sessão longa, porque o PWA fica instalado, senha com hash e limite de tentativas. Cookie entre domínios diferentes (site no CloudFront, API no `execute-api`) é cookie de terceiros e o Safari/iOS bloqueia.

## Decisão
- O CloudFront do site encaminha `/api/*` para o API Gateway. Site e API ficam na **mesma origem**.
- Login por senha que identifica o `user_id`. Hash argon2id ou bcrypt guardado no servidor (SSM), nunca texto puro.
- Sessão em **cookie httpOnly, `Secure`, `SameSite=Strict`**, de longa duração, assinado com segredo do SSM.
- Limite de tentativas de login no backend.

## Consequências
- Sem CORS e sem `x-api-key`; o token não fica acessível ao JavaScript (protege de XSS).
- O `vite dev` usa proxy de `/api` para manter a mesma origem localmente.
- A API deixa de ser divulgada pelo `execute-api`: o caminho oficial é o do CloudFront (o que no Livraria ainda é backlog).

## Alternativas descartadas
- **JWT em localStorage como no Livraria**: mais simples de portar, mas exposto a XSS e com a API fora do CloudFront.

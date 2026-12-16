# Luna

PWA para um casal controlar a conta bancária conjunta que usam para pagar as contas da casa: quanto está reservado para as contas e quanto as contas de cada um consomem da renda de cada um.

## Stack

- **frontend/**: React + TypeScript + Vite + vite-plugin-pwa, servido do S3 atrás do CloudFront
- **backend/**: Go numa única AWS Lambda (`provided.al2023`, arm64), router Gin, DynamoDB, `sa-east-1`, deploy com Serverless Framework v3
- **CI/CD**: GitHub Actions. Push na `development` → dev; push na `main` → prd

## Onde está cada coisa

- Regras e convenções: [CLAUDE.md](CLAUDE.md)
- Produto: [docs/produto/luna.md](docs/produto/luna.md)
- Design aprovado (telas, tokens, aceite): [docs/handoff/](docs/handoff/README.md)
- Roteiro de features: [docs/roadmap.md](docs/roadmap.md)
- Decisões: [docs/decisions/](docs/decisions/README.md)

## Verificar a lógica de referência

```sh
node --test docs/handoff/reference/logica/dominio.test.mjs
```

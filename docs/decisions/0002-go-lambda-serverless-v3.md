# 0002 · Go numa Lambda única com Serverless Framework v3

Data: 2026-12-16

## Contexto
O dono quer backend em Go na AWS Lambda, com CI/CD no GitHub Actions, semelhante ao projeto Livraria (Node + Hono numa Lambda, Serverless Framework v3, S3 + CloudFront + domínio no mesmo stack).

## Decisão
- Uma Lambda só, runtime `provided.al2023`, arquitetura `arm64`, binário `bootstrap` compilado pelo Makefile (`GOOS=linux GOARCH=arm64 CGO_ENABLED=0 -tags lambda.norpc`).
- Router **Gin**, adaptado à Lambda pelo `github.com/awslabs/aws-lambda-go-api-proxy/gin` (`ginadapter.NewV2`, payload 2.0 do HTTP API). O mesmo binário roda como servidor HTTP local (`gin.Run`) fora da Lambda.
- Deploy com **Serverless Framework v3** (`npx serverless@3`), reaproveitando a estrutura do `serverless.yml` do Livraria (site no S3, CloudFront, outputs).

## Consequências
- O `serverless.yml` do Livraria serve de ponto de partida; o empacotamento muda para o zip com o `bootstrap`.
- O v3 não recebe mais atualizações. Se um dia quebrar, a troca é por SAM ou v4 (o `resources` é CloudFormation puro e migra).
- Uma Lambda só mantém o cold start e o deploy simples para um app de dois usuários.

## Alternativas descartadas
- **AWS SAM**: mantido pela AWS, mas exigiria reescrever o stack do site.
- **Terraform**: o que mais se afasta do Livraria.
- **Uma Lambda por rota**: mais infraestrutura sem ganho para dois usuários.
- **chi** (o router do fulgurite-ecs-api): o dono preferiu o Gin e o adaptador dele para a Lambda.

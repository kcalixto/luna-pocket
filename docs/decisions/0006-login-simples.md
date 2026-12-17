# 0006 · Login simples: senha em texto no SSM, sem limite de tentativas

Data: 2026-12-16

## Contexto
A primeira versão da feature 03 seguia a decisão D6 do handoff ao pé da letra:
- hash argon2id das senhas no SSM;
- um comando `cmd/user` para defini-las;
- limite de tentativas atômico no DynamoDB, por IP e global.

Revisando, o dono achou a complexidade desproporcional. São dois usuários fixos, ninguém novo vai entrar, os dados não são críticos, e o app é para ser simples.

## Decisão
- **Senha em texto, como SecureString no SSM**, uma por usuário, em `/luna/{stage}/password/{user_id}`.
  - O dono define com `aws ssm put-parameter`.
  - A Lambda lê o caminho, guarda em memória por 5 minutos e compara o sha256 dos dois lados em tempo constante, contra **todas** as senhas: a senha diz quem entra, então as duas precisam ser diferentes (senha que bate com os dois é recusada).
- **Sem limite de tentativas** no backend. O front continua tratando um eventual 429.
- **Sem script de senha.** Os usuários (nome e cor) são criados uma vez pelo `backend/scripts/seed-users.sh`.
- **Fica o que é barato e protege bastante**:
  - sessão em cookie httpOnly/`Secure`/`SameSite=Strict` com token opaco, só o sha256 na tabela;
  - a URL `execute-api` fechada pelo header de origem (`X-Luna-Origin`, segredo no SSM).

## Riscos aceitos
- Quem tem permissão de ler o SSM da conta (admin, chave vazada, a própria Lambda) vê as senhas em texto. Senha repetida de outro serviço fica exposta junto.
- Força bruta só é freada pela latência da Lambda e pelo limite de 20 execuções simultâneas da conta. Use senhas longas.
- WAF e throttling do API Gateway continuam no backlog.

## Alternativas descartadas
- **argon2id + `cmd/user` + validação de senha nova**: feito e removido. Protege a senha de quem lê o SSM, mas exige um comando próprio para cada troca.
- **Limite de tentativas atômico no DynamoDB** (contadores `LOGINFAIL` com TTL, por IP e global): feito e removido junto com a origin request policy própria que repassava o `CloudFront-Viewer-Address`.

# Decisões (ADRs)

Uma entrada por decisão **estrutural**: aquela que alguém, seis meses depois, vai querer reverter sem saber o que ela protegia.

Formato fixo e curto: **Contexto · Decisão · Consequências · Alternativas descartadas**. Data no cabeçalho. ADR não se edita para mudar de opinião: escreve-se uma nova que supera a anterior (e a antiga ganha uma linha "Superada por").

O que **não** vira ADR: regra de negócio (vive no [`CLAUDE.md`](../../CLAUDE.md)), detalhe de implementação (vive no doc do escopo), preferência de estilo.

| ADR | Assunto |
|---|---|
| [0001](0001-transacoes-imutaveis-e-fantasmas.md) | modelo técnico do luna.md prevalece sobre o modelo de dados do handoff |
| [0002](0002-go-lambda-serverless-v3.md) | Go numa Lambda única, deploy com Serverless Framework v3 |
| [0003](0003-sessao-cookie-mesma-origem.md) | sessão por cookie httpOnly e API na mesma origem do site |
| [0004](0004-regra-derivada-no-backend.md) | regra derivada no Go; o front só soma, agrupa e filtra |
| [0005](0005-tabela-unica-por-tipo.md) | tabela única com partição por tipo |
| [0006](0006-login-simples.md) | senha em texto no SSM, sem limite de tentativas |
| [0007](0007-condicao-no-saldo.md) | limite do saque sem devolução: condição sobre o saldo materializado |
| [0008](0008-lote-num-commit-so.md) | ações em lote: um Commit só, tudo ou nada, até 30 contas |

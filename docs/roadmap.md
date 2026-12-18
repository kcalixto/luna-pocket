# Roteiro de features

Uma feature por vez, na ordem abaixo, salvo pedido do dono. Cada linha vira uma spec em `docs/features/NN-nome.md` (modelo em [`features/_template.md`](features/_template.md)) **aprovada antes de qualquer código**. O rito está na skill `feature`.

Status: `—` não começada · `spec` spec em revisão · `aprovada` · `em andamento` · `feita` (testes verdes, deploy dev verificado, docs atualizados).

| # | Feature | Entrega | Referências do handoff | Status |
|---|---|---|---|---|
| 00 | Fundação | Branch `development`; esqueleto do `backend/` (Go, Gin, adaptador Lambda, `GET /api/health`, Makefile, golangci-lint) e do `frontend/` (Vite + React + TS + PWA, tokens, fontes locais, vitest); `serverless.yml` com Lambda + S3 + CloudFront servindo o site e `/api/*`; CI no GitHub Actions; primeiro deploy dev | `03-design-system.md`, `tokens/` | feita |
| 01 | Domínio em Go | `internal/domain` puro: porta do `dominio.mjs` com os 11 testes passando com os mesmos números (estado, atrasada, pessoa efetiva, valor efetivo, saldo, parcelas, alcance, lista limpa) | `reference/logica/`, `02-dados.md`, `07-aceite.md` (Regras) | feita |
| 02 | Persistência | Desenho das tabelas (ADR), transações imutáveis + estorno, saldo materializado via `TransactWriteItems`, leitura de mês com ocorrências fantasma; testes com mock do cliente DynamoDB; carga do `seed.json` em dev | `docs/produto/luna.md` (Modelo técnico) | feita |
| 03 | Login e sessão | Dois usuários fixos, senha no SSM (ADR 0006), cookie httpOnly, logout; tela de Login | `04-telas.md` (Login), D6 | feita |
| 04 | Casca do app | Abas (Home, Gestão, Gráficos, Ajustes), botão "+" global, seletor de mês, fundo de estrelas, componente de avatar, marcadores de estado, estados vazio e carregando | `03-design-system.md`, `04-telas.md` | feita |
| 05 | Categorias | CRUD em Ajustes (nome, cor, ícone Lucide), mover lançamentos, exclusão bloqueada com o caminho guiado | Ajustes, ExcluirCategoria, `05-fluxos.md` | feita |
| 06 | Perfil | Nome e cor do usuário em Ajustes (muda o avatar) | Ajustes | feita |
| 07 | Despesa: lançar e listar | Formulário (única, fixa, parcelada) com a calculadora e lista "Contas a pagar" da Home | FormDespesa, NovoLancamento, Main, Calculadora | feita |
| 08 | Separar, pagar e desfazer | Folhas de separar e pagar com valor sugerido; desfazer um passo por vez | Separar, Detalhe, `05-fluxos.md` | feita |
| 09 | Editar e excluir com alcance | Diálogos "só esta" / "esta e as próximas" / "não finalizadas" | Alcance | feita |
| 10 | Receita | Formulário e folha de Receitas aberta por "A receber"; card do topo da Home (A pagar · A receber · Sobra); editar e excluir receita | Receitas, Main | feita |
| 11 | Saque e restituição | Formulário, linha na Home, restituição parcial, desfazer a última, editar e excluir; a API recusa a outra pessoa (a vista só leitura vem na 12) | Restituir, Main | feita |
| 12 | Home completa | % da renda, rodapé, pílula de saldo, home da outra pessoa com os saques só leitura (o card com A pagar / A receber / Sobra veio na 10); antes, o Nome obrigatório no saque (ajuste da 11) | Main, HomeOutro, `07-aceite.md` (Homes) | feita |
| 13 | Gestão | Saldo em destaque e composição, totais do mês, separado por pessoa, despesas dos dois | Gestao, `07-aceite.md` (Gestão) | em andamento |
| 14 | Gráficos | Despesas, saques e receitas por categoria com filtros; % da renda | Graficos, GraficosSaques | — |
| 15 | Calculadora do valor | Calculadora no campo de valor | Calculadora, `calculadora.mjs` | feita na 07 (decisão do dono, 2026-12-17) |
| 16 | PWA e aceite final | Manifest, ícone da lua, cache de leitura offline, checklist completo de `07-aceite.md` | `07-aceite.md` (Interface) | — |

## Fora do roteiro (anotado durante o trabalho)

Ideias e pedidos que surgirem no meio de uma feature entram aqui, não no código.

- **Feature 16 (offline)**: `me()` em `frontend/src/api/auth.ts` trata do mesmo jeito "sem conexão" e "sem sessão"; para abrir o último estado offline, separar os dois casos.
- **`ConditionCheck` no `Commit`** (achado da revisão da 07): lançar regrava a categoria para travar a versão, o que dá `409` num rename simultâneo à toa. Um item de só conferência não subiria a versão.
- **Formulários de receita e saque** (10 e 11): reaproveitar `Calculadora` e `EscolherCategoria` de `frontend/src/telas/despesa/`.
- **Desfazer a restituição final** (11): um saque restituído por inteiro sai da Home; o desfazer dele precisa de uma lista que o mostre (Gestão, 13).
- **Trocar senha pela interface** (Ajustes): hoje só pelo `aws ssm put-parameter` (vale em até 5 min; não derruba sessões abertas).

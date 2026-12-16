# 0004 · Regra derivada no Go; o front só soma, agrupa e filtra

Data: 2026-12-16

## Contexto
O `luna.md` define uma função de listagem que monta a visão limpa das despesas e diz que os filtros dos gráficos ficam no front. Sem uma fronteira clara, regras como estado, pessoa efetiva e valor efetivo acabariam implementadas duas vezes (Go e TS) e divergiriam.

## Decisão
- O Go calcula tudo o que é derivado: estado, atrasada, pessoa efetiva, valor efetivo, saldo, lista limpa (fantasmas + registradas, cada despesa uma vez) e efeitos de alcance.
- A API devolve esses campos prontos. O front soma, agrupa e filtra a lista (totais da Home, Gestão, Gráficos) e formata.

## Consequências
- Os testes do `dominio.mjs` são portados para Go (feature 01). No front, os testes cobrem as agregações com os números de `07-aceite.md`.
- Mudar uma regra derivada mexe só no backend.

## Alternativas descartadas
- **Domínio duplicado em TS** (portar o `dominio.mjs` também para o front): resposta mais rápida na interface, mas duas fontes de verdade.
- **Totais calculados no backend**: tiraria toda a soma do front, mas contraria o `luna.md` (filtros no front) e multiplica rotas.

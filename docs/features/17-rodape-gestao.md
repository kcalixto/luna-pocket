# 17 · Rodapé de totais na Gestão

> Status: feita · Roteiro: [`docs/roadmap.md`](../roadmap.md) (rodada 2)

## Objetivo
Na Gestão, ver de relance quanto das despesas do mês dos dois já está separado, quanto ainda espera separação e quanto já foi pago, com o mesmo rodapé da Home.

## Escopo
- O rodapé da Home (`RodapeContas`: Separado · Esperando separação · Pago até agora) entra **no fim do cartão da seção "Despesas em aberto"** da Gestão, depois da linha recolhível "N pagas este mês", como na Home (o rodapé fecha o cartão da lista).
- **Os dois juntos** (resposta 1 do dono, 2026-12-20): soma as despesas **do mês selecionado** dos dois, pelo estado de cada uma e pelo **valor efetivo** (D2), com os dados do `GET /api/month` que a Gestão já lê.
  - Separado = Σ das `reserved`; Esperando separação = Σ das `pending`; Pago até agora = Σ das `paid`.
  - Os três somam o "Despesas" dos Totais do mês (Separado + Esperando = "em aberto"; Pago = "pagas").
- Mesma regra de exibição da Home: o rodapé só aparece quando o total do mês é maior que zero. Mês sem despesa continua com "Nenhuma despesa em aberto." e sem rodapé.
- A soma mora em `telas/gestao/totais.ts` (`totaisGestao` ganha `separado` e `esperando`; `pagas` já existe). O componente é o mesmo `RodapeContas`, que passa a receber só os três números. O nome acessível da lista na Gestão vira "Despesas do mês por estado", para não repetir o "Totais do mês" do card de cima.
- Recarrega junto com o resto da Gestão (mês, `versao`, ações nas folhas): nada novo a ligar.

Como na Home, o rodapé é do **mês** e a lista segue as contas a pagar (que trazem também as atrasadas de meses anteriores): uma despesa atrasada de novembro aparece na lista e não entra no rodapé de dezembro. É o mesmo comportamento da Home, de propósito.

## Fora do escopo
- Rodapé por pessoa (o dono escolheu os dois juntos).
- Qualquer mudança no backend: os números já vêm prontos.
- Histórico, período nos Gráficos e saque sem devolução (features 18 a 20).

## Referências
- Regras: valor efetivo (D2) e estado derivado (`CLAUDE.md`); ADR 0004 (o front só soma).
- Handoff: rodapé de Contas a pagar em `04-telas.md` (Home, item 5) e `06-decisoes.md`; visual em `reference/capturas/Main.png`. Gestão em `reference/capturas/Gestao.png` (o handoff não desenhou o rodapé na Gestão: o visual é o mesmo da Home).
- Código: `frontend/src/telas/home/RodapeContas.tsx`, `frontend/src/telas/home/ContasAPagar.tsx` (como a Home coloca o rodapé no cartão), `frontend/src/telas/gestao/Gestao.tsx`, `frontend/src/telas/gestao/totais.ts`.

## Contrato da API
Nenhuma rota nova nem alterada. Usa o `GET /api/month` que a Gestão já lê.

## Dados
Nenhuma mudança.

## Critérios de aceite
Números do seed (dezembro de 2026), os dois juntos. A soma é a dos rodapés da Home de cada uma:
UserA 250,00 · 715,90 · 2.400,00 (`07-aceite.md`) e UserB 900,00 · 184,00 · 680,00 (`telas/home/resumo.test.ts`).
- [x] `totaisGestao` de dezembro: separado **R$ 1.150,00**, esperando **R$ 899,90**, pagas **R$ 3.080,00**; separado + esperando + pagas = despesas (**R$ 5.129,90**).
- [x] A Gestão de dezembro mostra no fim da seção Despesas o rodapé com Separado **R$ 1.150,00** · Esperando separação **R$ 899,90** · Pago até agora **R$ 3.080,00**, dentro do cartão da lista, depois da linha "pagas este mês".
- [x] A lista do rodapé na Gestão tem o nome acessível "Despesas do mês por estado"; o "Totais do mês" continua sendo só o card de cima. Na Home, o nome continua "Totais do mês".
- [x] Mês sem despesa: "Nenhuma despesa em aberto." e nenhum rodapé.
- [x] Separar uma despesa pendente pela Gestão recarrega o mês e o rodapé passa o valor de Esperando para Separado.
- [x] A Home continua igual (testes da Home verdes sem mudança de comportamento).

## Plano de testes (TDD)
1. Front `src/telas/gestao/totais.test.ts`: `separado` e `esperando` de dezembro do seed e a soma dos três igual a `despesas` (RED: os campos não existem).
2. Front `src/telas/gestao/Gestao.test.tsx`:
   - o rodapé com os três valores de dezembro dentro da seção Despesas, com o nome acessível;
   - o mês vazio sem rodapé;
   - depois de separar, o rodapé recarregado com os valores novos.
3. Front `src/telas/home/*.test.tsx`: os testes existentes do rodapé da Home seguem verdes (o `RodapeContas` só muda a forma da prop).

## Verificação em dev
- CI verde no push da `development`.
- O bundle publicado tem "Despesas do mês por estado".
- `GET /api/month` sem cookie dá `401` (nada mudou na API).
- No celular, a Gestão em dev mostra o rodapé no fim da seção Despesas.

## Revisão
- `code-reviewer` (2026-12-20): sem achado de regra nem de correção; pediu só os docs (`docs/ui.md`, `frontend/CLAUDE.md`). Conferiu também o ajuste da folha (`583966a`): nenhuma folha dependia de filho encolher (a `.barra-salvar` sticky da folha alta segue grudada; a `.folha-centro` passa a rolar inteira se passar da altura).
- Prévia local em 390 px com a API simulada: rodapé no fim do cartão (R$ 1.150,00 · R$ 899,90 · R$ 3.080,00). Em 375 × 600, a folha "Escolher categoria" rola até a última categoria e o formulário de fundo não se mexe.

## Perguntas em aberto
Nenhuma. A posição (fim do cartão da seção Despesas, os dois juntos) é a resposta 1 do dono; o visual repete o da Home.

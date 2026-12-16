# frontend — como mexer aqui

React + TypeScript + Vite + vite-plugin-pwa, servido do S3 atrás do CloudFront, que também encaminha `/api/*` para o backend. As **regras de negócio** estão no `CLAUDE.md` da raiz; este arquivo é só o que é específico deste pacote.

> Estado: ainda vazio. A feature 00 cria o esqueleto e completa os comandos abaixo.

## Padrões

- **Celular primeiro**: 390 px de referência; no desktop, coluna central de 390–480 px.
- **Visual**: reproduza `docs/handoff/reference/capturas/*.png` com componentes próprios e os tokens de `docs/handoff/tokens/` (copiados para `src/styles/`). Os HTML de `docs/handoff/reference/telas/` são referência, **nunca** código para copiar.
- **Textos** em pt-BR exatamente como no handoff. Nomes de código em inglês.
- **Fontes** Manrope e Fraunces servidas localmente (`docs/handoff/reference/fonts/`), sem CDN (a CSP proíbe).
- **Ícones** `lucide-react` (nomes em `docs/handoff/docs/03-design-system.md`). **Avatar** `animal-avatar-generator` com versão **exata** fixada; seed = nome, fundo = cor.
- **Regra de negócio não mora aqui** ([ADR 0004](../docs/decisions/0004-regra-derivada-no-backend.md)): estado, pessoa efetiva, valor efetivo e saldo vêm prontos da API. Aqui só se soma, agrupa, filtra e formata.
- **Dinheiro**: centavos inteiros até a borda; formatação com `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })` num helper único.
- **API**: um cliente único (`src/api/`) com `credentials: 'same-origin'`; a sessão é cookie httpOnly, então o JS nunca vê token. `vite dev` usa proxy de `/api`.
- **Acessibilidade**: toques ≥ 44 px, `aria-label` em ícone sem texto, contraste ≥ 4,5:1, estado por forma + cor, sem animação com `prefers-reduced-motion`.
- **Testes**: vitest + Testing Library (jsdom), `TZ=America/Sao_Paulo` fixado na config. `restoreAllMocks` no `afterEach`, nunca no fim do corpo do teste (no Livraria um mock de `matchMedia` vazou assim).

## Comandos

```sh
npm run dev     # localhost:5173 com proxy de /api
npm test        # vitest
npm run check   # tsc --noEmit
npm run lint    # oxlint
npm run build   # produção (injeta a CSP)
```

## Armadilhas deste pacote

- `animal-avatar-generator` (v1.2.0) publica ESM com imports sem extensão: funciona com o Vite, falha no Node ESM puro. Gere o avatar só no cliente.

# Luna: pacote de handoff (MVP)

Design do Luna pronto para implementação: regras de negócio, modelo de dados, lógica executável com testes, design system, tokens, telas de referência e assets.

Canvas de design original: https://claude.ai/artifact/JgHMvt8f7pY5u9bPQoWQ7n

## Estrutura
```
LEIA-PRIMEIRO.md           ponto de entrada original do handoff (o CLAUDE.md da raiz do repo prevalece)
docs/
  01-produto.md            conceitos e regras de negócio
  02-dados.md              entidades, campos e fórmulas
  03-design-system.md      tokens, tipografia, componentes, ícones, avatares
  04-telas.md              especificação tela a tela
  05-fluxos.md             ações e diálogos
  06-decisoes.md           decisões tomadas e questões em aberto
  07-aceite.md             checklist de pronto
tokens/
  tokens.json              tokens em JSON
  tokens.css               variáveis CSS
reference/
  index.html               galeria das telas (abra no navegador)
  telas/*.html             cada tela como HTML estático (referência visual)
  capturas/*.png           capturas em 2x
  logica/dominio.mjs       regras de domínio em JS puro
  logica/calculadora.mjs   lógica da calculadora do campo de valor
  logica/dominio.test.mjs  testes com os números das telas
  fonts/                   Manrope e Fraunces (woff2, licença OFL)
mock/seed.json             dados de exemplo (dezembro de 2026, em centavos)
assets/
  avatares/                exemplos gerados para UserA e UserB
  status/                  marcadores de estado em SVG
  lua.svg                  marca
```

## Verificar
```
node --test reference/logica/dominio.test.mjs
```
Precisa do Node 18 ou mais recente. Os 11 testes devem passar.

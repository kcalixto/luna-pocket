# Luna: instruções para o Claude Code

> **Nota do repositório:** este era o `CLAUDE.md` do pacote de handoff. O stack já foi definido e as regras do projeto estão no [`CLAUDE.md` da raiz](../../CLAUDE.md), que prevalece sobre este arquivo. Os caminhos abaixo são relativos a `docs/handoff/`.

Este pacote é o handoff de design do **Luna**, um PWA para um casal controlar a conta bancária conjunta que usa para pagar as contas da casa. O design está aprovado. Sua tarefa é implementá-lo.

## Leia nesta ordem
1. `docs/01-produto.md`: o que o app é e as regras de negócio. **Comece aqui.**
2. `docs/02-dados.md`: modelo de dados e fórmulas de cada número da interface.
3. `reference/logica/dominio.mjs` e `calculadora.mjs`: as regras como código executável. `node --test reference/logica/dominio.test.mjs` confere os números das telas. Porte esses testes para o projeto antes de escrever a interface.
4. `docs/03-design-system.md` e `tokens/`: cores, tipografia, componentes.
5. `docs/04-telas.md`: cada tela, com captura (`reference/capturas/`) e HTML de referência (`reference/telas/`).
6. `docs/05-fluxos.md`: ações (separar, pagar, desfazer, restituir, alcance de recorrência, excluir categoria, calculadora).
7. `docs/06-decisoes.md`: o que foi decidido no design e o que ainda está em aberto.
8. `docs/07-aceite.md`: checklist de pronto.

## Regras para a implementação
- **Idioma pt-BR e moeda BRL.** Guarde dinheiro em **centavos inteiros** e formate com `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`.
- **Celular primeiro** (390 px de largura de referência), instalável como PWA. O desktop é secundário: centralize a coluna do app.
- Os arquivos em `reference/telas/*.html` são **referência visual**, não código de produção. Reproduza o visual com os componentes do seu stack e os tokens de `tokens/`. Não copie o HTML gerado.
- **Ícones:** [Lucide](https://lucide.dev) (nomes em `docs/03-design-system.md`). **Avatares:** `animal-avatar-generator` (ver o mesmo documento).
- **Fora do MVP, não crie:** metas e caixinhas; várias contas ou saldo real do banco; cartão de crédito; notificações; divisão automática de despesas; cadastro de usuários; recuperação de senha.
- O stack não foi definido. Se o repositório já tiver um, siga-o. Se não tiver, pergunte antes de escolher (há uma sugestão em `docs/06-decisoes.md`).
- Os itens marcados **[EM ABERTO]** em `docs/06-decisoes.md` não estão resolvidos. Pergunte em vez de inventar, ou use a recomendação indicada e deixe isso registrado.

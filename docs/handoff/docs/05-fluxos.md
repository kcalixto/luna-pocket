# 05 · Fluxos e interações

As funções citadas estão em `reference/logica/dominio.mjs`. Depois de qualquer ação, recalcule tudo a partir dos registros: o saldo e os totais **nunca são gravados**.

## Separar (pendente → pagamento pendente)
Origem: pílula **Separar** na linha, ou o botão no Detalhe.
1. Abre a folha Separar com o valor sugerido = `d.valor` (editável) e "quem separa" = quem está logado (pode trocar).
2. Mostra a prévia do saldo: saldo atual → saldo + valor.
3. Confirmar chama `separar(d, porId, valor, hoje)`. A pessoa efetiva passa a ser `porId`, e a linha muda de dono se outra pessoa separou: na home do outro, a linha sai da lista dele e vai para a de quem separou.

## Pagar (pagamento pendente → paga)
Origem: pílula **Pagar**, ou o Detalhe.
1. Valor sugerido = `separacao.valor` (editável; pode ser maior, e o saldo então fica negativo).
2. Confirmar chama `pagar(d, valor, hoje)`. A linha sai de Contas a pagar, e o valor passa para "Pago até agora" no rodapé.
- O design não tem uma folha própria para Pagar. Use o mesmo padrão da folha Separar (campo de valor + prévia do saldo), sem o seletor de pessoa.

## Desfazer
No Detalhe, o botão fantasma **Desfazer** volta um passo (`desfazer(d)`):
- paga → separada: o saldo sobe o valor pago.
- separada → pendente: o saldo desce o valor separado, e a pessoa efetiva volta a ser o responsável.

Mostre embaixo do botão o efeito no saldo ("Volta para Pendente e tira R$ 130,00 do saldo."). Sugestão: depois de desfazer, um toast com "Refazer".

## Restituir saque
Origem: pílula **Restituir** (só nos próprios saques).
1. Valor sugerido = `falta(s)`. Pode ser menor (parcial). O valor não pode passar do que falta nem ser ≤ 0.
2. Confirmar chama `restituir(s, valor, hoje)`. Quando `falta === 0`, o saque some da lista.

## Lançar (botão "+")
"+" → folha com 3 opções → formulário do tipo.
- **Despesa e receita:** valor (calculadora), frequência, parcelas (se parcelada), data, nome, descrição, categoria e responsável.
- **Saque:** data, descrição, categoria, valor e responsável (padrão: quem está logado).
- Parcelada: `parcelar(total, n)` gera as N ocorrências mensais a partir da data da 1ª parcela, com o nome exibido como "Nome · k/N".

## Calculadora do valor
Tocar no bloco do valor abre a folha da Calculadora, iniciada com o valor atual.
- Teclas: dígitos, `00`, `,`, `+ − × ÷`, `C`, `⌫`, `=`.
- No máximo 2 casas decimais por número. Um operador repetido substitui o anterior. A precedência é a usual. O resultado é atualizado ao vivo.
- **Usar R$ x** grava `resultadoEmCentavos(expr)` no campo e fecha a folha. Um resultado inválido (÷ 0) desabilita o botão.
- Lógica pronta em `reference/logica/calculadora.mjs`. Em desktop, aceite também o teclado físico.

## Editar e excluir lançamento recorrente
- **Editar** uma ocorrência de série: o diálogo pergunta "Só esta" ou "Esta e as próximas". Em lançamento único, salva direto.
- **Excluir** uma ocorrência de série: "Só esta ocorrência" ou "Esta e todas as próximas não finalizadas" (`excluirDespesa`). Em lançamento único, peça uma confirmação simples.
- Excluir uma despesa separada ou paga é permitido, e o saldo se ajusta sozinho.

## Ver a home do outro
Toque na metade da outra pessoa no seletor de home. A tela troca para a home dela, com a faixa explicativa. As despesas continuam com as ações. Os saques dela não têm nenhuma ação. Para voltar: a metade "você" ou o link "Voltar para a minha home".

## Receitas do mês
Toque em **A receber** no card principal da Home. Abre a folha Receitas com a lista e a conta da sobra. "Nova receita" abre o formulário de receita.

## Excluir categoria
Ajustes → categoria → Excluir:
1. Se `podeExcluirCategoria` for falso, abre a folha em 2 etapas. Na etapa 1, escolher o destino e tocar em **Mover N lançamentos para X** (`moverLancamentos`, que transfere despesas, receitas e saques).
2. A etapa 2 libera **Excluir categoria**.

Se a categoria já estiver vazia, peça só a confirmação simples de exclusão.

## Perfil
Editar o nome regenera o avatar (`animal-avatar-generator(nome)`). Trocar a cor muda o fundo do avatar e o tom do usuário na interface (seletor de home, gráficos, faixa da home do outro). Duas pessoas com a mesma cor são permitidas.

## Seletor de mês
`‹` e `›` trocam o mês. O toque no nome do mês abre um seletor de mês e ano. Home, Gestão e Gráficos compartilham o mês selecionado durante a sessão e sempre abrem no mês atual.

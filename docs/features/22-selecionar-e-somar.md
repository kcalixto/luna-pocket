# 22 · Selecionar e somar contas a pagar

> Status: feita · Roteiro: [`docs/roadmap.md`](../roadmap.md) (rodada 3)

## Objetivo
Na Home, segurar uma conta de "Contas a pagar" para entrar no modo de seleção, marcar outras com um toque e ver numa barra quantas estão marcadas e quanto somam.

## Escopo
- **Segurar** (toque longo) uma linha de "Contas a pagar", despesa ou saque, entra no **modo de seleção** com ela marcada.
  - O gesto: o dedo parado por **500 ms**. Mexer mais de 10 px (rolar a lista) ou soltar antes cancela.
  - Depois de segurar, o toque que solta não abre o Detalhe.
  - O menu de contexto também entra no modo. Ele vem do toque longo do Android, do botão direito no computador e da tecla de menu (ou Shift+F10) no teclado.
  - As linhas não selecionam texto nem abrem o menu do navegador ao segurar.
- **No modo de seleção**:
  - tocar numa linha **marca ou desmarca**; não abre o Detalhe, o Editar saque nem as folhas das pílulas;
  - no lugar das pílulas (Separar, Pagar, Restituir) e do selo "Só leitura" aparece um **marcador redondo**: vazio quando desmarcada, com check quando marcada. A linha marcada ganha um fundo de destaque;
  - para o leitor de tela, a linha é um botão com `aria-pressed`;
  - o saque da outra pessoa (na home da outra pessoa) também entra: somar não altera nada.
- **Barra da seleção**, fixa embaixo, acima das abas:
  - "1 selecionada" ou "N selecionadas" e o total;
  - um botão x ("Sair da seleção");
  - anuncia as mudanças ao leitor de tela (`<output>`);
  - o "+" fica escondido enquanto ela está aberta.
- **Soma**: a despesa soma o **valor da linha** (o valor efetivo) e o saque soma **o que falta** restituir (o valor da linha).
- **Sair do modo** desmarca tudo e volta as pílulas:
  - x da barra;
  - Esc;
  - o **voltar do Android/navegador** (se houver uma folha aberta por cima, o voltar fecha a folha primeiro);
  - desmarcar a última;
  - trocar de mês ou de home (a outra pessoa).
- **Recarga da lista** (outra ação, volta do app): ficam marcadas só as contas que continuam na lista.

## Fora do escopo
- Seleção na Gestão ou nos Gráficos; "selecionar tudo"; ações em lote (separar ou pagar várias de uma vez; vieram na [25](25-acoes-em-lote.md)).
- Backend: nada muda. Somar é do front ([ADR 0004](../decisions/0004-regra-derivada-no-backend.md)).

## Referências
- Regras: `CLAUDE.md` (o front só soma; valor efetivo; toques ≥ 44 px; `prefers-reduced-motion`).
- Handoff: `Main.png` e as linhas de `03-design-system.md`. O modo de seleção e a barra não estão desenhados: seguem os tokens (superfície da barra como a `barra-abas`, marcador com a cor `luar`).
- Código:
  - `frontend/src/telas/home/ContasAPagar.tsx`, `componentes/LinhaDespesa.tsx`, `componentes/LinhaSaque.tsx`;
  - a pilha de histórico da `componentes/Folha.tsx` (o voltar do Android);
  - a `barra-abas` em `styles/app.css`.

## Contrato da API
Sem mudança. Usa `GET /api/bills` como hoje.

## Dados
Sem mudança.

## Critérios de aceite
Fixtures de dezembro do seed (`telas/gestao/fixtures-teste.ts`, hoje 16/12/2026), na home de UserA.

- [x] **Segurar a Luz** por 500 ms entra no modo:
  - a barra mostra "1 selecionada" e R$ 210,00;
  - as pílulas somem e cada linha mostra o marcador;
  - o Detalhe não abre.
- [x] **Tocar no Gás** marca: "2 selecionadas · R$ 340,00". Tocar na Farmácia (saque, falta R$ 50,00): "3 selecionadas · R$ 390,00".
- [x] **Tocar de novo no Gás** desmarca: "2 selecionadas · R$ 260,00". Desmarcar a última sai do modo e as pílulas voltam.
- [x] **Soltar antes de 500 ms** é um toque normal (abre o Detalhe). **Mexer o dedo mais de 10 px** segurando não entra no modo.
- [x] O **menu de contexto** numa linha entra no modo, sem o menu do navegador.
- [x] Sair pelo **x**, pelo **Esc** e pelo **voltar** do navegador. O voltar não sai da Home, e depois de sair pelo x o próximo voltar não fica "morto".
- [x] **Trocar de mês** com seleção aberta sai do modo.
- [x] **Uma recarga** que tira a Luz da lista deixa só as outras marcadas, com o total refeito.
- [x] O marcador e o x têm ≥ 44 px de toque; a linha tem `aria-pressed`; a barra é um `<output>`. Uma animação da barra, se houver, é desligada com `prefers-reduced-motion`.

## Plano de testes (TDD)
1. `src/segurar.test.ts`, com timers falsos:
   - 500 ms parado dispara;
   - soltar antes não dispara;
   - mexer mais de 10 px cancela;
   - o click depois de disparar é engolido;
   - o `contextmenu` dispara e tem o `preventDefault`.
2. `src/telas/home/selecao.test.ts`: `somaSelecao(contas, selecionadas)` com despesas e saques, e os ids que sumiram da lista são ignorados.
3. `src/componentes/Folha.test.tsx`: o hook novo `useVoltar(ativo, fechar)` na mesma pilha da `Folha`:
   - o voltar chama `fechar`;
   - uma folha aberta por cima fecha primeiro;
   - sair pelo código devolve a entrada do histórico;
   - os testes atuais da `Folha` continuam verdes.
4. `src/componentes/BarraSelecao.test.tsx`: o texto no singular e no plural, o total, o x e o `<output>`.
5. `src/telas/home/ContasAPagar.test.tsx`: os critérios acima (entrar, marcar, desmarcar, pílulas, saque, sair de cada jeito, mês e recarga).
6. `src/styles/movimento.test.ts` continua verde.

## Verificação em dev
- CI verde no push da `development`.
- O bundle tem "selecionadas" e "Sair da seleção".
- No celular (o PWA instalado), na Home em dev:
  - segurar uma conta, marcar outras e um saque, e conferir a soma;
  - rolar a lista com o dedo não entra no modo;
  - o voltar do Android sai do modo sem sair do app.

## Perguntas em aberto
Nenhuma: as respostas da rodada 3 fecham o escopo. Decisões de tela para o dono aprovar junto com esta spec:
- **Textos**: "1 selecionada", "N selecionadas" e "Sair da seleção" (leitor de tela, no x).
- **Tempo do toque longo**: 500 ms, o padrão dos celulares.
- **O "+" escondido** enquanto a barra está aberta, para os dois não se sobreporem.
- **Desmarcar a última sai do modo**: assim não sobra uma barra com "0 selecionadas".

## Decisões na implementação
- **Navegar com a seleção aberta** (achado da revisão): tocar noutra aba ou na pílula do saldo sai do modo e fica na tela nova. A entrada que o modo pôs no histórico fica para trás: um voltar a mais na tela nova cai na Home de novo, sem efeito visível.
- **Foco pelo teclado**: entrar pela pílula (que dá lugar ao marcador) e sair pelo x levam o foco ao corpo da linha segurada, ou da primeira marcada.
- **Poda**: cada lista nova tira da seleção as contas que saíram dela, então uma conta que sai e volta não volta marcada. Uma recarga que falha zera a seleção.
- **Anúncio**: o `<output>` da barra fica montado, vazio e escondido, com a barra fechada, para o leitor de tela anunciar a primeira seleção.
- **Toque longo no Android**: o menu de contexto do sistema pode chegar antes dos 500 ms; ele também entra no modo, uma vez só.
- **Com o modo aberto**, o app não procura versão nova (como com uma folha aberta).


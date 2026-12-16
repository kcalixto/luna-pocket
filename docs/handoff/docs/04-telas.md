# 04 · Telas

Cada tela tem uma captura em `reference/capturas/<Nome>.png` e um HTML estático em `reference/telas/<Nome>.html`. Os números das telas vêm de `mock/seed.json`.

## Navegação
Barra de 4 abas (**Home · Gestão · Gráficos · Ajustes**) com o **botão "+"** no centro, visível em todas as abas. O "+" abre a escolha entre despesa, receita e saque. Home, Gestão e Gráficos têm o **seletor de mês** no topo e sempre abrem no mês atual.

---

### Login: `Login`
Lua e estrelas, "Luna" e o subtítulo "A conta conjunta da casa, em paz." Embaixo: o campo **Sua senha** (com o botão mostrar/ocultar) e **Entrar**. A senha identifica o usuário. Sem cadastro e sem recuperação. Uma senha errada deve mostrar um erro inline abaixo do campo (essa tela não foi desenhada).

### Home (minha): `Main`
1. Barra superior com a **pílula de saldo** (discreta, no canto).
2. Seletor de mês.
3. **Seletor de home** (UserA · você | UserB). Tocar na outra pessoa abre a home dela.
4. **Card principal:**
   - **A pagar** em vermelho, total do mês. **A receber** em verde, é um link (sublinhado + `›`) que abre a folha **Receitas**.
   - **Sobra do mês** (a receber − a pagar), verde quando positiva e vermelha com "−" quando negativa.
   - Barra "As contas usam X% da renda", na cor do usuário.
5. **Contas a pagar · N** (à direita, "⚠ N atrasadas" quando houver): as linhas de despesa da pessoa efetiva, com as atrasadas primeiro, e depois os saques pendentes dela. **Rodapé** com Separado, Esperando separação e Pago até agora.
6. Barra de abas.

A Home não tem mais a seção de receitas: as receitas estão na folha aberta por "A receber".

### Home da outra pessoa: `HomeOutro`
Igual à Home, mas:
- A metade ativa do seletor é a da outra pessoa (na cor dela).
- Uma **faixa** na cor dela: "Você está vendo a home de UserB. Dá para separar e pagar as contas dela. Os saques são só leitura." + "‹ Voltar para a minha home".
- As despesas mantêm as ações. Os **saques não têm ação**: mostram "🔒 Só leitura", e editar e restituir não aparecem.

### Receitas (toque em "A receber"): `Receitas`
Folha sobre a Home: título "A receber", subtítulo com o mês e a pessoa, total grande em verde e a nota "Referência da renda do mês. Receitas não mexem no saldo." Depois, a lista de receitas da pessoa no mês, um quadro com a conta (A receber − A pagar = Sobra do mês) e o botão **Nova receita**.

### Gestão: `Gestao`
1. Barra superior "Luna · Gestão" com os dois avatares sobrepostos.
2. Seletor de mês.
3. **Card do saldo em destaque:** lua, "SALDO RESERVADO · CONTA CONJUNTA", valor 46/800 e a explicação "Dinheiro separado para as contas. Receitas não entram aqui." Embaixo, a composição:
   - meia-lua: Separado, aguardando pagamento (+). Logo abaixo, chips por pessoa (avatar + nome + valor). **Essa linha veio da Home.**
   - tracejado: Saques a restituir (−).
   - lua: sobras de contas já pagas (+). No mock aparece como "Sobra de novembro". Na implementação, use o rótulo genérico "Sobras de contas pagas".
4. **Totais do mês** (3 linhas): Receitas (UserA · UserB), Despesas (pagas · abertas), Saques (restituído · falta).
5. **Despesas em aberto · N**: dos dois, com o avatar da pessoa efetiva; a última linha é recolhível, "N pagas este mês · R$ x ▾".
6. **Saques a restituir · N**: os do outro ficam como só leitura.

### Gráficos (Despesas): `Graficos`
Segmentado **Despesas | Saques | Receitas**, cada um com seus filtros em chips. Para despesas: Pessoa (efetiva), Categoria e Status. Um anel por categoria com o total no centro; legenda com ícone, nome, valor, barra e %. Depois, o cartão **% da renda**: uma linha por pessoa com avatar, "R$ x de R$ y", % grande e barra na cor da pessoa.

### Gráficos (Saques): `GraficosSaques`
Filtros: Pessoa, Categoria e **Estado** (Pendente | Restituído). O anel mostra o que falta restituir (com o filtro Pendente). O cartão "Cada saque, dividido" mostra uma barra por saque com a parte restituída cheia e a parte pendente hachurada.

Gráfico de Receitas: não foi desenhado. Siga o padrão (filtros Pessoa e Categoria; anel e legenda).

### Ajustes: `Ajustes`
- **Meu perfil:** avatar 64, nome, campo Nome (dica: "Mudar o nome troca o animal do avatar, de propósito."), 8 cores em círculos (selecionada com anel e check). O avatar deve atualizar ao vivo enquanto a pessoa digita ou escolhe a cor.
- **Categorias · N** com o botão "+ Nova": cada linha tem ladrilho, nome, "N lançamentos" e `›`. Tocar abre a edição (não desenhada: nome, cor, ícone e Excluir).
- **Sair.**

### Botão "+": `NovoLancamento`
Folha com 3 opções grandes:
- **Despesa** (`arrow-down-right` rosa): "Uma conta da casa: única, fixa ou parcelada."
- **Receita** (`arrow-up-right` verde): "Renda de referência. Não mexe no saldo."
- **Saque** (`hand-coins` verde-água): "Tirar do saldo por um tempo, para devolver depois."

### Nova despesa: `FormDespesa`
- Cabeçalho: fechar `x` · "Nova despesa".
- **Valor** em destaque: um bloco tocável com borda tracejada mostrando o valor grande, a parcela (na parcelada) e "Toque para calcular". O toque abre a **Calculadora**.
- Frequência: segmentado Única | Fixa | Parcelada. Na parcelada, aparece o contador de parcelas (− 10 +), e o valor informado é o total.
- Campos: Data (na parcelada, "Data da 1ª parcela", com um chip "dia 15, todo mês"), Nome, Descrição, Categoria (abre um seletor) e Responsável (2 avatares; vem preenchido com quem está logado).
- Barra fixa embaixo com **Salvar despesa**.

O formulário de **receita** usa os mesmos campos e a mesma calculadora. O de **saque** tem: data, descrição, categoria, valor e responsável (preenchido com quem está logado, pode ser trocado). Nenhum dos dois foi desenhado: siga este formulário.

### Calculadora: `Calculadora`
Folha sobre o formulário:
- Visor: expressão (17/600, ex.: "1.200 + 3.300") e resultado em reais (38/800).
- Teclado 4×5: C, ⌫, ÷, × · 7 8 9 − · 4 5 6 + · 1 2 3 e = (ocupando 2 linhas) · `,` 0 00.
- **Usar R$ x** devolve o valor ao campo.

Lógica em `reference/logica/calculadora.mjs`. Abra a calculadora já com o valor atual do campo.

### Detalhe da despesa: `Detalhe`
Folha:
- Ladrilho + nome + "categoria · frequência", com os botões editar e excluir.
- Valor 34/800 e, se atrasada, o chip laranja "Venceu em 14/12".
- Chips **Responsável** e **Conta para** (a pessoa efetiva, destacada na cor dela).
- O passo a passo do ciclo com o texto de cada passo.
- Botão do próximo passo ("Pagar R$ x", ou "Separar R$ x" quando pendente) e **Desfazer** (fantasma), com a nota do efeito no saldo.

### Separar: `Separar`
Folha:
- Título "Separar dinheiro" e "Luz · vence 10/12 · atrasada".
- Campo **Quanto separar** (sugerido: o valor da despesa; quando é estimativa, a dica pede para ajustar).
- **Quem está separando** (2 avatares, pré-selecionado quem está logado).
- Prévia do saldo e a nota "Separar é o pagamento de fato…".
- Cancelar | **Separar R$ x**.

### Restituir saque: `Restituir`
Folha:
- Progresso "R$ 150,00 de R$ 200,00" e "Falta R$ 50,00".
- Campo **Quanto devolver agora** (sugerido: o que falta), com os chips rápidos "R$ 25" e "Tudo · R$ 50".
- Prévia do saldo.
- Cancelar | **Restituir R$ x**.

### Diálogos de alcance: `Alcance`
- **Editar recorrente:** "Salvar alterações?" com Só esta / Esta e as próximas.
- **Excluir recorrente:** "Excluir “Streaming”?" com Só esta ocorrência / Esta e todas as próximas não finalizadas (explicação: "Apaga as próximas que ainda estão pendentes. Separadas e pagas ficam."). O botão Excluir usa a variante perigo.

### Excluir categoria: `ExcluirCategoria`
Folha:
- Aviso laranja: "Esta categoria tem 12 lançamentos. Para excluir, mova todos para outra categoria primeiro."
- Etapas **1 Mover lançamentos → 2 Excluir categoria**.
- Lista de destinos (rádio).
- **Mover 12 lançamentos para Moradia**. Logo abaixo, "Excluir categoria" desabilitado com cadeado e "Libera quando ‘Móveis’ ficar vazia." Depois de mover, a folha passa à etapa 2 com Excluir habilitado.

# Luna: gestão financeira do casal (rascunho de produto)

Documento de discussão. Ainda não é o brief para o Claude Design.

## O que é
Um web app (PWA) para duas pessoas, UserA e UserB, controlarem a **conta bancária conjunta** que usam para pagar as contas da casa.

- **Não é** controle de toda a vida financeira do casal. Cada um tem suas próprias contas, que ficam fora do app.
- **Objetivo 1:** saber quanto dinheiro está reservado na conta conjunta para as contas.
- **Objetivo 2:** ver quais contas cada um paga e quanto isso consome da renda de cada um. A divisão **não** é meio a meio e o app não divide nada sozinho. Ele só mostra.
- **Referência:** o app Mobills, que o UserA usa há anos. Seguir o estilo dele quando fizer sentido.
- **Identidade:** nome Luna, estilo noturno, ícone de lua.
- **Login:** uma senha para cada pessoa, como no app de tarefas. Sem cadastro.
- **Navegação principal, em abas:**
  - **Home:** individual. Cada pessoa abre a **sua** e pode ver a da outra.
  - **Gestão:** uma home compartilhada, com as informações das duas pessoas agregadas.
    - **Saldo da conta conjunta em destaque.**
    - Totais do mês.
    - Visão agregada das despesas dos dois.
  - **Gráficos:** os gráficos de receitas, despesas e saques.
- **Botão global de "+"**, como no Mobills: aparece em qualquer aba e abre o lançamento de receita, despesa ou saque.
  - **Ajustes:** CRUD de categorias, com a ação de mover, e a alteração do nome e da cor do usuário, que também mudam o avatar.
- **Avatar em miniatura** ao lado de cada despesa e receita, para identificar a pessoa efetiva rapidamente.
- **Home individual:** mostra as despesas em que a pessoa é a **pessoa efetiva** e os saques dela pendentes de restituição.
  - O destaque é **o que a pessoa tem a pagar e a receber**. "A receber" é a soma das receitas do mês, como referência.
  - O saldo aparece num canto, discreto mas visível.
  - Se o UserB separa uma conta do UserA, ela sai da home do UserA e vai para a do UserB.
- **Saque de outra pessoa:** só leitura. As ações de editar e de restituir **nem aparecem** como opção, e a API também as bloqueia.
- **Seletor de mês** no topo da Home, da Gestão e dos Gráficos, como no Mobills. Essas telas sempre abrem no mês atual.
- **Sem notificações** no MVP.

## Conceitos

### Saldo
O saldo é o **dinheiro reservado na conta conjunta**, não o saldo real do banco. As receitas não entram nele.

```
saldo = Σ separações − Σ pagamentos − Σ saques + Σ restituições
```

- Uma despesa separada e paga pelo mesmo valor soma zero no saldo.
- Uma diferença entre o valor separado e o valor pago **fica como resíduo no saldo**:
  - R$ 120 separados e R$ 115 pagos deixam **+R$ 5** no saldo.
  - Pagar mais do que foi separado é permitido. R$ 120 separados e R$ 130 pagos deixam **−R$ 10**.
- Deletar uma despesa remove do saldo tudo o que ela movimentou, por meio de transações de estorno.

### Usuários
- Tabela de cadastro com `user_id`, nome, cor e demais dados de cada usuário.
- **O `user_id` é imutável.** A senha (segredo no servidor) fica atrelada a ele, nunca ao nome.
- **O nome e a cor podem ser alterados** em Ajustes. Os dois podem escolher a mesma cor, sem bloqueio.
- Lançamentos e transações referenciam sempre o `user_id`, nunca o nome. Assim, mudar o nome não exige migrar dados.

### Avatar
- Gerado pela biblioteca [animal-avatar-generator](https://github.com/roma-lukashik/animal-avatar-generator), usando o **nome do usuário como seed**.
- A biblioteca:
  - expõe `avatar(seed, options)`, que devolve uma string SVG;
  - é TypeScript, licença MIT e sem dependências;
  - não depende de framework;
  - aceita como opções: `size`, `round`, `blackout`, `avatarColors` e `backgroundColors`.
- **A troca de avatar é feita pela troca de nome.** Mudar o nome gera um avatar novo, de propósito.
- **A cor do usuário** é usada como fundo do avatar, em `backgroundColors`. Mudar a cor muda o fundo.
- **Determinística por versão:** a mesma seed sempre gera o mesmo avatar, mas uma versão nova pode mudar o desenho. É preciso **fixar a versão** no `package.json`.

### Categoria
Existe **uma única lista** de categorias, compartilhada por receitas, despesas e saques.

## Entidades e features

### Receita
- **Campos:** data, nome, descrição, frequência, categoria, valor e responsável.
- **Frequência:** igual à da despesa (única, fixa ou parcelada), com o mesmo modelo de ocorrências fantasma.
- **Editar e deletar** uma receita recorrente perguntam o alcance, igual à despesa: "só esta" ou "esta e as próximas".
- **Sem status.** Não há pendente nem recebido. Serve só como referência da renda de cada um nos gráficos.

### Despesa
- **Campos:** data, nome, descrição, frequência, categoria, valor e responsável.
  - A data é o dia em que a despesa deve ser paga, ou foi paga. É ela que define o mês da despesa.
  - O valor é o previsto. Contas sem valor fixo, como a luz, usam uma estimativa.
- **Frequência, no estilo Mobills:**
  - **Única.**
  - **Fixa:** repete por tempo indeterminado. Usa ocorrências fantasma.
  - **Parcelada:** N parcelas. Compras parceladas entram no MVP.
    - O valor informado é o **total**.
    - **Todas as parcelas são registradas na criação.** Não há ocorrência fantasma.
    - A **última parcela absorve a diferença** de centavos. Exemplo: R$ 100 em 3 vira 33,33 + 33,33 + 33,34. Se for preciso, o usuário edita uma parcela manualmente.
- **Status:**
  - **Pendente:** nada foi separado.
  - **Pagamento pendente:** o dinheiro foi separado.
  - **Paga:** é a etapa de relatório.
- **Separar:** pergunta o valor, que vem preenchido com o valor da despesa.
  - Monetariamente, **separar é o pagamento de fato**.
  - O app guarda **quem separou**, que pode não ser o responsável.
  - **Uma despesa tem uma única separação.** Não existe separação dividida entre os dois.
- **Pagar:** pergunta o valor pago, que vem preenchido com o valor separado.
  - Só uma despesa com pagamento pendente pode ser paga.
  - O app **não** guarda quem pagou.
- **Atrasada:** qualquer despesa não paga com a data vencida, seja pendente ou com pagamento pendente.
  - **Não é um status nem um filtro.** É só uma **cor de aviso** diferente.
  - A despesa atrasada continua aparecendo nos meses seguintes. Se não for paga, alguém precisa deletá-la manualmente.
- **Visão única de contas a pagar:** uma só lista com as despesas atrasadas, as pendentes, as com pagamento pendente e os **saques pendentes de restituição**. Cada situação tem sua cor de aviso.
  - **As despesas pagas somem da lista.** Continuam nos gráficos, no filtro de pagas.
  - **Selecionar e somar** (feature 22): segurar uma conta da lista entra no modo de seleção; tocar marca ou desmarca, e uma barra mostra quantas estão marcadas e a soma (a despesa pelo valor da linha, o saque pelo que falta).
  - **Ações em lote** (feature 25): tocar na barra da soma mostra o que dá para fazer com as marcadas (separar as pendentes, pagar as separadas, restituir os meus saques), com quantas e quanto em cada uma. Uma confirmação antes, com o saldo depois da ação; ao separar, ela pergunta uma vez quem está separando.
    - Vale o valor da linha (previsto, separado ou o que falta). Para outro valor, a ação é conta por conta.
    - É **tudo ou nada**: se alguma conta não aceita mais a ação (já foi separada, paga, restituída ou excluída), nada é feito e o app avisa. Se só o valor dela mudou no meio, vale o que a pessoa confirmou, como na ação de uma conta.
    - Não se desfaz em lote: o desfazer continua conta por conta.
    - A conta paga e o saque da outra pessoa entram na soma, mas não têm ação.
  - **Tela de Despesas** (feature 23): tocar em "A pagar" abre as despesas do mês da pessoa da home em qualquer estado (pendente, separada ou paga) e os saques dela a restituir ou restituídos, com filtros (Tipo, Status, Categoria, Período), um total e o mesmo selecionar e somar. Pela Gestão (linhas Despesas e Saques dos Totais do mês) a tela mostra os dois, com o filtro Pessoa. O saque sem devolução não entra nessa tela: na prática ele é uma receita.
- **O mês é sempre o da data da despesa**, não o da separação ou do pagamento. Uma conta de novembro separada em dezembro fica em novembro, e uma conta de dezembro separada em novembro fica em dezembro.
- **Desfazer** é permitido: paga → pagamento pendente e pagamento pendente → pendente. O app lança uma transação de estorno.
- **Editar** uma ocorrência recorrente pergunta o alcance, como no Mobills: "só esta" ou "esta e as próximas".
- **Deletar** também pergunta o alcance, no esquema do Mobills:
  - "Só esta ocorrência."
  - "Esta e todas as próximas não finalizadas." Não finalizada é a ocorrência que ainda está **pendente**.
  - Deletar uma despesa separada ou paga é permitido, porque desistir de uma compra é um uso válido. O saldo se ajusta e o app não rastreia para onde o dinheiro foi.

### Saque
É uma retirada temporária do dinheiro separado, com intenção de devolver antes de a conta vencer. Não é uma despesa.

- **Campos:** data, descrição, categoria, valor e responsável.
  - O responsável vem preenchido com o usuário autenticado e pode ser trocado.
- **Status:** pendente → restituído.
  - O saque pendente **aparece para ser restituído**, junto com as despesas a pagar, e continua aparecendo nos meses seguintes até ser restituído.
  - **O saque não tem prazo e nunca fica atrasado.**
  - **Só o responsável pode restituir.** Não há troca de responsável depois da criação.
  - O saque pendente aparece na home de quem é o responsável. A outra pessoa só o vê ao abrir essa home, em modo leitura.
- **Restituição parcial** é permitida. O app registra cada valor restituído e o valor que ainda falta.
- **Saque sem devolução** (feature 20): no formulário, o interruptor "Sacar das sobras · não precisa devolver" tira o valor das **sobras de contas pagas** em vez de pegar emprestado do separado.
  - **Limite:** as sobras acumuladas dos dois no momento do saque. Ao aumentar o valor, o limite é as sobras mais o valor atual; diminuir sempre pode. Sem sobras, a opção fica desligada.
  - **Não se restitui** e não aparece nas contas a pagar. Na Gestão fica numa linha recolhível própria ("N sem devolução este mês"), com o selo "Sem devolução".
  - A linha "Sobras de contas pagas" da Gestão já vem descontada desses saques, e é exatamente o limite do próximo.
  - Editar e excluir seguem o saque normal (só o responsável). Excluir estorna e devolve às sobras. A opção não muda depois de lançado.

### Categoria
- **Campos:** nome, cor e ícone (Lucide).
- **Onde se cria:** em Ajustes ou, no meio de um lançamento, na folha "Escolher categoria" (feature 24): a nova já vem escolhida e fica criada mesmo se o lançamento for cancelado.
- **Delete bloqueado** se houver qualquer receita, despesa ou saque usando a categoria.
- **Mover para outra categoria:** transfere todos os lançamentos de uma categoria para outra. É o passo anterior ao delete.

### Gráficos
- **Período:** sempre um mês. O que conta é o mês da data do lançamento. Dentro do mês, um recorte de dias (De/Até) pela data do lançamento; trocar de mês volta ao mês inteiro (feature 19).
- **O que mostram:** receitas, despesas e saques, agrupados por categoria.
- **Os filtros ficam no front-end**, a partir do status que a API devolve.
- **Gráficos separados** de receitas, despesas e saques, cada um com seus filtros:
  - **Despesas:** pessoa efetiva, categoria e status (pendente, pagamento pendente ou paga).
  - **Saques:** pessoa, categoria e estado (pendente, restituído ou sem devolução).
    - "Pendente" soma o que ainda falta restituir.
    - "Restituído" soma as restituições.
    - "Sem devolução" soma os saques das sobras (feature 20); sem filtro, eles entram pelo valor.
    - Sem filtro, mostra o valor sacado.
    - Exemplo: um saque de R$ 200 com R$ 150 devolvidos aparece com R$ 50 em pendente e R$ 150 em restituído.
  - **Receitas:** pessoa e categoria.
- **Lançamentos da categoria** (feature 21): tocar numa categoria da legenda mostra os lançamentos que formam aquele valor, com os mesmos filtros; tocar num lançamento o abre como na Home.
- **% da renda:** quanto as despesas de cada pessoa consomem da receita dela no mês.
  - Uma despesa conta para a **pessoa efetiva**: quem separou ou, se ninguém separou, o responsável.
  - O responsável é a intenção de quem vai pagar. Quem separou é quem pagou de fato.
- **Valor usado em cada despesa:**

| Estado da despesa | Valor considerado |
|---|---|
| Fantasma (pendente) | valor previsto |
| Registrada e pendente | valor previsto |
| Pagamento pendente | valor separado |
| Paga | valor pago |

## Modelo técnico (decisões do UserA)

### Recorrência com ocorrências fantasma
As despesas recorrentes **não** são materializadas mês a mês.

- **Despesa recorrente (modelo):** guarda os dados base e a regra de repetição.
  ```
  { id: <parent-id>, name: "Luz", value: 120, category, responsible, scheduling: { type: "fixed" | "installment", ... } }
  ```
- **Despesa registrada:** é criada só quando uma ocorrência é alterada, separada, paga ou deletada. Aponta para o modelo e para a ocorrência que substitui.
  ```
  { id: <uuid>, recurring_id: <parent-id>, occurrence_date, name: "Luz", ... }
  ```
- **Leitura de um mês:**
  1. Buscar as despesas registradas do mês.
  2. Buscar os modelos recorrentes e calcular as ocorrências que caem no mês.
  3. Descartar a ocorrência fantasma quando já existe uma registrada com o mesmo `recurring_id` e a mesma `occurrence_date`.
- O padrão é o mesmo dos calendários (RRULE + exceções do iCalendar).
- **"Esta e as próximas":** o modelo antigo é encerrado na data anterior e um modelo novo é criado a partir da ocorrência editada. Assim as ocorrências passadas não mudam.
- **Parcelas** não usam modelo. "Esta e as próximas" atualiza em lote as parcelas registradas a partir da editada.

### Transações imutáveis
Cada movimento de dinheiro é uma transação própria, nunca o update de um registro. Isso preserva o histórico de quanto foi separado e quanto foi pago, e evita que um update quebre o saldo.

- **Tipos:** separação (+), pagamento (−), saque (−), restituição (+) e **estorno**.
- **Nada é apagado.** Deletar e desfazer lançam uma transação de estorno com o sinal inverso, que aponta para a transação original.
- **Saque:** é um objeto com o valor pendente atualizado. Cada restituição é uma transação nova.
- **Escrita atômica:** os updates de objeto usam `TransactWriteItems` do DynamoDB, para evitar inconsistências.
- **Saldo materializado:** um item de saldo é atualizado na mesma `TransactWriteItems` de cada transação. Assim não é preciso somar todo o histórico a cada leitura.

### Função de listagem
É uma única função que monta a visão limpa das despesas.

- Junta as ocorrências fantasma com as registradas.
- Reduz as transações de cada despesa ao **estado mais avançado** na hierarquia pendente → pagamento pendente → paga.
- Devolve uma lista em que cada despesa aparece **uma vez**, com o estado e o valor certos, como se fosse um único objeto que mudou no tempo.

### Update
- Create e update de lançamentos usam o mesmo `PutItem`.

## Fora do MVP
- Juntar dinheiro para projetos (metas e caixinhas).
- Cadastro de várias contas bancárias e controle do saldo real.
- Notificações.
- Divisão automática de despesas entre os dois.

## Em aberto
Nenhum ponto em aberto. O próximo passo é consolidar este documento num brief para o Claude Design.

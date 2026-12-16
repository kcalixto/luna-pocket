# Luna: brief de design do MVP

Documento para o Claude Design criar o design system, a navegação e as telas.

## O que é
Luna é um web app (PWA) para um casal, UserA e UserB, controlar a **conta bancária conjunta** que usam para pagar as contas da casa.

- **O app não controla toda a vida financeira dos dois.** Cada um tem suas próprias contas, que ficam fora do app.
- **Objetivo 1:** saber quanto dinheiro está reservado na conta conjunta para as contas. Esse valor é o **saldo**.
- **Objetivo 2:** ver quais contas cada um paga e quanto isso consome da renda de cada um. O app não divide nada, só mostra.

**Referência principal:** o app **Mobills**, que o UserA usa há anos. Seguir o estilo e os padrões de interação dele sempre que fizer sentido, como o botão "+" global, o seletor de mês e os diálogos de alcance em lançamentos recorrentes.

## Direção de design
- **Identidade:** o nome é **Luna**. Estilo **noturno**, com ícone de lua e uma paleta escura e calma.
- **Idioma:** português (BR). A moeda é o real (R$).
- **Dispositivo:** celular primeiro, instalado como PWA. O desktop é secundário.
- **Ícones de categoria:** [Lucide](https://lucide.dev).
- **Avatar dos usuários:** gerado pela biblioteca [animal-avatar-generator](https://github.com/roma-lukashik/animal-avatar-generator), que devolve um SVG de animal.
  - O desenho do animal vem do **nome** do usuário.
  - O fundo usa a **cor** do usuário.
  - Uma **miniatura do avatar** aparece ao lado de cada despesa e receita, para identificar a pessoa rapidamente.
- **Cores de aviso:** a lista de contas a pagar diferencia cada situação por cor. Os detalhes estão na seção "Situações e cores".

## Conceitos que o design precisa comunicar

### Saldo
O saldo é o dinheiro **reservado** na conta conjunta, não o saldo real do banco.

- **Sobe** quando alguém separa dinheiro para uma conta ou restitui um saque.
- **Desce** quando uma conta é paga ou alguém faz um saque.
- **Receitas não mexem no saldo.** Elas servem só como referência da renda.
- Separar R$ 120 e pagar R$ 115 deixa R$ 5 no saldo. Pagar mais do que foi separado deixa o saldo negativo, e isso é permitido.

### Ciclo de uma despesa
1. **Pendente:** ninguém separou dinheiro ainda.
2. **Pagamento pendente:** alguém separou o dinheiro na conta conjunta. **Separar é o pagamento de fato**, e é aqui que a despesa passa a contar para quem separou.
3. **Paga:** a conta foi quitada. É uma etapa de registro e sai da lista de contas a pagar.

Regras do ciclo:
- **Atrasada** não é um estado. É uma **cor de aviso** para qualquer despesa não paga com data vencida.
- **Desfazer** é sempre possível nos dois sentidos: paga → pagamento pendente → pendente.

### Saque
É uma retirada temporária do dinheiro reservado, com intenção de devolver. Não é uma despesa.

- Fica **pendente** até ser **restituído**.
- A restituição pode ser **parcial**. O app mostra quanto já voltou e quanto falta.
- O saque **nunca fica atrasado**. Ele continua aparecendo até ser restituído.

### Pessoa efetiva
Cada despesa tem um **responsável**, que é a intenção de quem vai pagar. Quando alguém separa o dinheiro, a despesa passa a pertencer a **quem separou**. A pessoa efetiva é quem separou ou, se ninguém separou, o responsável. O avatar ao lado da despesa mostra a pessoa efetiva.

## Navegação
Barra de abas, mais um **botão global "+"** que aparece em todas as abas.

| Aba | Para quê |
|---|---|
| **Home** | Visão individual da pessoa logada, com o que ela tem a pagar e a receber. |
| **Gestão** | Visão compartilhada dos dois, com o saldo em destaque. |
| **Gráficos** | Receitas, despesas e saques do mês, por categoria. |
| **Ajustes** | Categorias, nome e cor do usuário. |

- **Seletor de mês** no topo da Home, da Gestão e dos Gráficos, como no Mobills. Essas telas sempre abrem no mês atual.
- **Botão "+":** abre a escolha entre **receita**, **despesa** e **saque**.

## Telas

### Login
Um campo de senha. Cada pessoa tem a sua, e a senha identifica quem entrou. Não há cadastro nem recuperação de senha.

### Home (individual)
- Abre na home de quem está logado. Um toque no avatar da outra pessoa mostra a home dela.
- **Destaque:** quanto a pessoa tem **a pagar** e **a receber** no mês. "A receber" é a soma das receitas dela no mês, como referência.
- **Saldo:** fica num canto, discreto mas visível.
- **Lista de contas a pagar da pessoa:**
  - as despesas em que ela é a pessoa efetiva: atrasadas, pendentes e com pagamento pendente;
  - os saques dela pendentes de restituição.
- **Home da outra pessoa:** as despesas permitem ação, então é possível separar e pagar uma conta do outro. Os **saques da outra pessoa são só leitura**, e as ações de editar e restituir **nem aparecem**.

### Gestão (compartilhada)
- **Saldo da conta conjunta em destaque.**
- **Totais do mês:** receitas, despesas e saques.
- **Visão agregada das despesas dos dois**, com o avatar da pessoa efetiva em cada item.

### Gráficos
Sempre do mês selecionado. Há três gráficos separados, cada um agrupado por categoria e com seus próprios filtros.

| Gráfico | Filtros |
|---|---|
| **Despesas** | pessoa efetiva, categoria e status (pendente, pagamento pendente ou paga) |
| **Saques** | pessoa, categoria e estado (pendente ou restituído) |
| **Receitas** | pessoa e categoria |

- **Saques:**
  - O filtro "pendente" soma o que falta restituir, e o filtro "restituído" soma o que já voltou.
  - Um saque de R$ 200 com R$ 150 devolvidos aparece com R$ 50 em pendente e R$ 150 em restituído.
- **% da renda:** quanto as despesas de cada pessoa consomem da receita dela no mês. É o indicador de justiça do app.

### Ajustes
- **Categorias:**
  - Listar, criar, editar e excluir. Os campos são nome, cor e ícone Lucide.
  - **Excluir é bloqueado** se a categoria tem lançamentos. Para excluir, é preciso primeiro **mover para outra categoria**, que transfere todos os lançamentos dela. A interface deve guiar esse caminho.
- **Meu perfil:** nome e cor.
  - Mudar o nome muda o animal do avatar, de propósito.
  - Mudar a cor muda o fundo.
  - Os dois podem ter a mesma cor.

## Formulários e diálogos

### Despesa
- **Campos:** data, nome, descrição, frequência, categoria, valor e responsável.
- **Frequência:** única, **fixa** (repete por tempo indeterminado) ou **parcelada**.
  - Na parcelada, o valor informado é o **total**, e o app divide pelo número de parcelas.
- **Contas sem valor fixo, como a luz:** o valor cadastrado é uma estimativa.

### Receita
- **Campos:** iguais aos da despesa: data, nome, descrição, frequência, categoria, valor e responsável.
- **Sem status.** Não existe pendente nem recebido.

### Saque
- **Campos:** data, descrição, categoria, valor e responsável.
- O responsável vem preenchido com quem está logado e pode ser trocado.

### Ações que pedem um valor
| Ação | Valor sugerido | Pode editar? |
|---|---|---|
| **Separar** | valor da despesa | sim |
| **Pagar** | valor separado | sim |
| **Restituir saque** | valor que falta | sim, para restituir parte |

### Diálogos de alcance (lançamento recorrente)
- **Editar:** "Só esta" ou "Esta e as próximas".
- **Excluir:** "Só esta ocorrência" ou "Esta e todas as próximas não finalizadas".
  - "Não finalizada" quer dizer pendente: nem separada nem paga.
- **Excluir uma despesa separada ou paga é permitido**, por exemplo quando se desiste de uma compra. O saldo se ajusta sozinho.

## Situações e cores
O Design define a paleta. As situações que precisam ser distinguíveis entre si são:

| Situação | Onde aparece |
|---|---|
| Pendente | lista de contas a pagar |
| Pagamento pendente (separada) | lista de contas a pagar |
| **Atrasada** (cor de aviso, pendente ou separada) | lista de contas a pagar |
| Saque pendente de restituição | lista de contas a pagar |
| Paga | só nos gráficos e filtros, porque sai da lista |

## Fora do MVP
O Design não deve criar telas para:
- Metas, caixinhas ou dinheiro guardado para projetos.
- Cadastro de várias contas bancárias ou do saldo real do banco.
- Cartão de crédito.
- Notificações.
- Divisão automática de despesas entre os dois.
- Cadastro de usuários e recuperação de senha.

## Perguntas em aberto para o Design resolver
- Como mostrar na Home, de forma clara, a diferença entre "minha home" e "home da outra pessoa", sem confundir o que é só leitura.
- Como fazer o saldo ser destaque na Gestão e discreto na Home, mantendo a mesma linguagem visual.
- Como diferenciar despesa, receita e saque na lista sem poluir, já que todos têm avatar e categoria.
- Como guiar o fluxo de excluir categoria, que passa por mover os lançamentos antes.
- Como tornar óbvio o ciclo pendente → separada → paga e o desfazer.

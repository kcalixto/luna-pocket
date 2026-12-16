# 01 · Produto e regras de negócio

## O que é
Luna é um web app (PWA) para **dois usuários fixos** (um casal, aqui UserA e UserB) controlarem a **conta bancária conjunta** que usam para pagar as contas da casa.

- Não controla toda a vida financeira dos dois. As contas pessoais de cada um ficam fora do app.
- **Objetivo 1:** saber quanto dinheiro está reservado na conta conjunta para as contas. Esse valor é o **saldo**.
- **Objetivo 2:** ver quais contas cada um paga e quanto isso consome da renda de cada um. O app **não divide** nada, só mostra.
- Referência de interação: o app **Mobills** (botão "+" global, seletor de mês, diálogos de alcance em recorrentes).

## Lançamentos
São três tipos: **despesa**, **receita** e **saque**. Todos têm uma categoria e uma pessoa (o responsável).

### Saldo
O saldo é o dinheiro **reservado** na conta conjunta, e não o saldo real do banco.
- **Sobe** quando alguém separa dinheiro para uma conta ou restitui um saque.
- **Desce** quando uma conta é paga ou alguém faz um saque.
- **Receitas não mexem no saldo.** Elas servem só como referência da renda.
- Separar R$ 120 e pagar R$ 115 deixa R$ 5 no saldo. Pagar mais do que foi separado deixa o saldo negativo, e isso é permitido.
- O saldo é acumulado desde o início e não é filtrado pelo mês (ver D1 em `06-decisoes.md`).

### Ciclo de uma despesa
1. **Pendente:** ninguém separou dinheiro ainda.
2. **Pagamento pendente** (na lista aparece como "Separada"): alguém separou o dinheiro. **Separar é o pagamento de fato**, e a despesa passa a contar para quem separou.
3. **Paga:** a conta foi quitada. É uma etapa de registro, e a despesa sai da lista de contas a pagar.

- **Atrasada não é um estado.** É um **aviso** (cor laranja) para qualquer despesa não paga com vencimento anterior a hoje. Pode estar pendente ou separada.
- **Desfazer** é sempre possível, um passo por vez: paga → separada → pendente. Desfazer a separação devolve a despesa ao responsável.

### Pessoa efetiva
Cada despesa tem um **responsável**: quem pretende pagar. Quando alguém separa o dinheiro, a despesa passa a pertencer a **quem separou**. A pessoa efetiva é quem separou ou, se ninguém separou, o responsável. O avatar ao lado da despesa mostra a pessoa efetiva, e todos os totais por pessoa usam a pessoa efetiva.

### Saque
É uma retirada temporária do dinheiro reservado, com intenção de devolver. **Não é uma despesa.**
- Fica pendente até ser **restituído**. A restituição pode ser **parcial**: o app mostra quanto já voltou e quanto falta.
- **Nunca fica atrasado.** Continua aparecendo até ser restituído por completo.

### Receita
Tem os mesmos campos da despesa, mas **não tem estado**: não existe pendente nem recebido. Serve de referência da renda (A receber, % da renda).

### Recorrência
A frequência pode ser **única**, **fixa** (repete por tempo indeterminado) ou **parcelada**.
- **Parcelada:** o valor informado é o **total**, e o app divide pelo número de parcelas. A exibição é "Sofá · 3/10".
- **Contas sem valor fixo**, como a luz: o valor cadastrado é uma **estimativa**. O valor real entra ao separar e pagar, porque os dois valores são editáveis.
- **Editar** uma ocorrência recorrente pergunta: "Só esta" ou "Esta e as próximas".
- **Excluir** pergunta: "Só esta ocorrência" ou "Esta e todas as próximas não finalizadas" (não finalizada = pendente: nem separada nem paga).
- **Excluir uma despesa separada ou paga é permitido**, por exemplo quando se desiste de uma compra. O saldo se ajusta sozinho, porque é calculado a partir dos registros.

### Ações que pedem valor
| Ação | Valor sugerido | Editável |
|---|---|---|
| Separar | valor da despesa | sim |
| Pagar | valor separado | sim |
| Restituir saque | o que falta | sim, para restituir parte |

### Usuários e acesso
- Login com **um campo de senha**: cada pessoa tem a sua, e a senha identifica quem entrou. Não há cadastro nem recuperação.
- Cada um pode agir sobre as despesas do outro, ou seja, separar e pagar uma conta do outro.
- Os **saques do outro são só leitura**: as ações de editar e restituir nem aparecem.

### Categorias
- Compartilhadas por despesas, receitas e saques. Os campos são nome, cor e ícone Lucide.
- **Excluir é bloqueado** se a categoria tem lançamentos. É preciso antes **mover todos os lançamentos** para outra categoria. A interface guia esse caminho em 2 etapas.

### Perfil
- Nome e cor. **Mudar o nome muda o animal do avatar**, de propósito. A cor muda o fundo do avatar. Os dois podem ter a mesma cor.

## Fora do MVP
Metas e caixinhas; várias contas bancárias ou saldo real; cartão de crédito; notificações; divisão automática de despesas; cadastro de usuários; recuperação de senha.

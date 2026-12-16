# 06 · Decisões

## Decididas no design (com o dono do produto)
- **A pagar = total do mês** da pessoa efetiva (pendentes + separadas + pagas), e não só o que falta separar.
- **Sobra do mês = A receber − A pagar**, mostrada no card principal da Home.
- **A pagar em vermelho** (`#FF6B6B`); A receber em verde.
- **Receitas não aparecem mais como seção na Home.** Abrem numa folha pelo toque em "A receber".
- **"R$ x já separados, aguardando pagamento" saiu da Home e foi para a Gestão**, com o valor por pessoa.
- **Rodapé de Contas a pagar:** Separado · Esperando separação · Pago até agora (somam o A pagar).
- **Setas:** receita para cima (`arrow-up-right`), despesa para baixo (`arrow-down-right`).
- **O campo de valor abre uma calculadora.**
- **Fundo com estrelas** discretas em todas as telas.

## Recomendações do design (confirme se quiser outro comportamento)
- **D1 · Saldo acumulado.** O saldo considera todos os registros até hoje, independente do mês selecionado. Assim, a pílula e a Gestão mostram sempre o dinheiro reservado agora. Alternativa: ao ver um mês passado, mostrar o saldo no fim daquele mês (`saldo(db, ultimoDiaDoMes)` já suporta).
- **D2 · valorEfetivo nos totais.** Os totais usam o valor pago, senão o separado, senão o cadastrado. Assim, as estimativas (luz) são corrigidas pelo valor real.
- **D3 · Atrasadas de meses anteriores** aparecem na lista Contas a pagar do mês atual. Saques pendentes de meses anteriores também (eles nunca atrasam, mas continuam aparecendo até serem restituídos).
- **D4 · Centavos das parcelas** vão para a última parcela.
- **D5 · Rótulo da composição do saldo:** "Sobras de contas pagas" (no mock aparece como "Sobra de novembro").
- **D6 · Sessão:** login por senha que identifica o usuário. Guarde a senha com hash (argon2 ou bcrypt), use um cookie de sessão httpOnly de longa duração (o PWA fica instalado) e limite as tentativas.

## [EM ABERTO]
- **Stack e backend.** Os dois usuários precisam ver os mesmos dados, então é preciso um backend com banco. A sugestão, se o repositório ainda não tiver um stack, é **React + Vite + TypeScript + vite-plugin-pwa** no cliente, com **SQLite (ou Postgres) + uma API pequena**, ou Supabase. Confirme antes de criar o projeto.
- **Offline.** O app funciona offline (fila de ações) ou só exibe o último estado em cache? Recomendação para o MVP: cache só de leitura, e ações exigem conexão.
- **Telas não desenhadas** (siga os padrões existentes): erro de senha no login; formulários de receita e de saque; folha de Pagar; edição e criação de categoria (com seletor de ícone Lucide); estados vazios (mês sem lançamentos: frase curta + botão "+"); estado de carregamento.
- **Gráfico de Receitas:** segue o padrão dos outros dois, sem tela própria.
- **Desktop:** a sugestão é manter a coluna de 390–480 px centralizada. Não foi desenhado.

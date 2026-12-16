# 07 · Critérios de aceite

Use `mock/seed.json` como base de teste (hoje = 16/12/2026, mês = dezembro de 2026). Todos os números abaixo também são conferidos por `reference/logica/dominio.test.mjs`. Porte esses testes para o projeto.

## Regras
- [ ] Saldo = **R$ 837,40**. Composição: +1.150,00 separado, −350,00 saques, +37,40 sobras.
- [ ] Separar a Luz por R$ 210,00 leva o saldo a R$ 1.047,40. Desfazer volta a R$ 837,40.
- [ ] Pagar a Internet por R$ 115,00 (separada R$ 120,00) deixa R$ 5,00 de sobra. Pagar mais do que o separado é aceito.
- [ ] Gás: o responsável é UserB e ele foi separado por UserA. Aparece na home de UserA, com o avatar de UserA.
- [ ] Atrasadas: Luz, Gás e Sofá aparecem em laranja; Gás com a meia-lua laranja (separada e atrasada).
- [ ] Desfazer: paga → separada → pendente, um passo por vez. Pendente não tem desfazer.
- [ ] Restituir R$ 25,00 da Farmácia: falta R$ 25,00 e o saldo sobe R$ 25,00. Valor acima do que falta é recusado.
- [ ] Saque nunca fica atrasado e some da lista quando falta = 0.
- [ ] Excluir "Streaming" com "Esta e todas as próximas não finalizadas" remove dezembro e janeiro (pendentes).
- [ ] Categoria "Móveis" não pode ser excluída. Depois de mover para "Moradia", pode.
- [ ] Parcelada de R$ 100,00 em 3 → R$ 33,33 · R$ 33,33 · R$ 33,34.

## Home de UserA
- [ ] A pagar **R$ 3.365,90** (vermelho) · A receber **R$ 6.500,00** (verde, abre Receitas) · Sobra **R$ 3.134,10** · **51,8%** da renda.
- [ ] Lista: Luz, Gás, Sofá · 3/10, Streaming, Internet, saque Farmácia. Mostra "3 atrasadas".
- [ ] Rodapé: Separado **R$ 250,00** · Esperando separação **R$ 715,90** · Pago até agora **R$ 2.400,00**.
- [ ] A pílula de saldo mostra R$ 837,40 e abre a Gestão.

## Home de UserB (vista por UserA)
- [ ] A pagar R$ 1.764,00 · A receber R$ 6.000,00 · 29,4%. A lista tem Água, Plano pet, Mercado e o saque "Presente da mãe".
- [ ] A faixa "Você está vendo a home de UserB" aparece. O saque mostra "Só leitura", sem botão de restituir ou editar.
- [ ] UserA consegue separar e pagar as despesas de UserB.

## Gestão
- [ ] Receitas R$ 12.500,00 · Despesas R$ 5.129,90 (pagas R$ 3.080,00 · abertas R$ 2.049,90) · Saques R$ 500,00 (restituído R$ 150,00 · falta R$ 350,00).
- [ ] Separado por pessoa: UserA R$ 250,00 · UserB R$ 900,00.
- [ ] 8 despesas em aberto + a linha recolhida "2 pagas este mês · R$ 3.080,00".

## Gráficos
- [ ] Despesas por categoria: Moradia 3.080,00 · Mercado 900,00 · Contas da casa 555,00 · Móveis 450,00 · Pets 89,00 · Lazer 55,90.
- [ ] Saques com o filtro Pendente: Presentes 300,00 · Saúde 50,00. Com Restituído: Saúde 150,00.
- [ ] % da renda: UserA 51,8% · UserB 29,4%.

## Interface
- [ ] O visual bate com `reference/capturas/` (cores, tipografia, espaçamentos dos tokens).
- [ ] O estado se distingue por forma (vazio, meia-lua, check, tracejado), e não só por cor.
- [ ] Toques ≥ 44 px. Rótulos acessíveis nos ícones. Contraste ≥ 4,5:1.
- [ ] Calculadora: `1200 + 3300` → "Usar R$ 4.500,00" preenche o campo.
- [ ] Estrelas de fundo presentes. Sem animação com `prefers-reduced-motion`.
- [ ] Instalável como PWA (manifest com o ícone da lua, nome "Luna", `theme_color` `#0B1020`), abre direto na Home de quem está logado.
- [ ] Nenhuma tela ou função fora do MVP.

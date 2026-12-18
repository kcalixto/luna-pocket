# 16 · PWA e aceite final

> Status: em andamento · Roteiro: [`docs/roadmap.md`](../roadmap.md)

## Objetivo
Instalar o Luna no celular como app, com o ícone da lua. Sem internet, ele abre o último estado salvo, só para leitura. E percorrer o checklist completo de `07-aceite.md` para fechar o MVP.

## Escopo

### Instalável (ícone e manifest)
- **Ícones PNG** (decisão do dono, 2026-12-18): a lua `#F3D58A` centralizada num quadrado `#0B1020`. São gerados uma vez a partir do `lua.svg` e ficam no repositório, em `frontend/public/icones/`:
  - `icone-192.png` e `icone-512.png` (`purpose: any`);
  - `icone-maskable-512.png` (`purpose: maskable`, com a lua dentro da área segura de 80%, para o recorte redondo do Android);
  - `apple-touch-icon.png` (180, para o iPhone, que não aceita SVG).

  O script de uso único `frontend/scripts/icones.mjs` gera de novo, sem dependência nenhuma: desenha a lua (dois discos) com antisserrilhado e grava o PNG com o `zlib` do Node.
- **Manifest**:
  - continuam `name` "Luna", `short_name` "Luna", `theme_color` e `background_color` `#0B1020`, `display: standalone` e `start_url: /`;
  - entram `id: /`, `scope: /` e `orientation: portrait`;
  - os ícones são o `lua.svg` (`any`) mais os três PNG.
- **`index.html`**: entram `apple-touch-icon`, `apple-mobile-web-app-capable`, `mobile-web-app-capable`, `apple-mobile-web-app-title` "Luna" e `apple-mobile-web-app-status-bar-style` `black-translucent`.
- **Abre direto na Home de quem está logado**: já é assim (`start_url: /`, o app abre pelo `/api/me`). Fica coberto por teste.

### Cache só de leitura (offline)
É a recomendação do handoff (`06-decisoes.md`), já adotada no `CLAUDE.md`: ações exigem conexão.
- **O que guarda**: o service worker passa a guardar as respostas `200` dos `GET /api/*` (menos `/api/health`), no cache `luna-api`, com a estratégia **rede primeiro**:
  - com rede, a resposta vem do servidor e atualiza o cache;
  - sem rede, ou se a rede não responde em 5 s, vem a última resposta guardada daquela URL.
- **O que nunca guarda**: escritas (`POST`, `PUT`, `DELETE`), respostas de erro (`401` e outras) e o login.
- **Como a tela sabe**: a resposta lida do cache volta com o cabeçalho `x-luna-cache: hit`, que o service worker põe.
- **Faixa no topo**:
  - mostra "Sem conexão · mostrando o último estado salvo.";
  - aparece quando o navegador diz que está offline, ou quando uma leitura veio do cache;
  - some quando uma leitura volta da rede.
  
  Ela é um `output` com `aria-live="polite"`, e o estilo segue a faixa da home da outra pessoa.
- **Quando a conexão volta** (evento `online`): as telas recarregam, como quando um lançamento é salvo (`versao`).
- **Ações offline** (decisão do dono, 2026-12-18): os botões continuam iguais. Tentar uma ação mostra o erro que a folha já tem ("Não deu para salvar. Tente de novo." e os outros). A faixa explica o motivo.
- **Um mês nunca aberto com rede** não tem cache: aparece o erro que a tela já tem ("Não deu para carregar…"), com "Tentar de novo".
- **Primeira abertura sem internet e sem nada guardado**: a `me()` passa a separar "sem conexão" de "sem sessão" (anotado no roadmap desde a 03). Sem conexão, o app abre o Login com o aviso que já existe: "Sem conexão. Tente de novo quando a internet voltar."
- **Sair apaga o cache**: o logout, e também um `401` no `/api/me` (a sessão caiu), apagam o `luna-api`. Assim, os dados da conta não ficam no aparelho depois de sair.

### Aceite final
- Percorrer **todos** os itens de `docs/handoff/docs/07-aceite.md`. Cada um fica registrado na seção [Aceite final](#aceite-final) abaixo, com onde está provado (teste ou verificação). O que faltar vira teste e correção nesta feature.

## Fora do escopo
- Fila de ações offline e sincronização (fora do MVP, pela recomendação adotada).
- Notificações, que estão fora do MVP.
- Domínio próprio e o resto do backlog do `CLAUDE.md`.
- Banner "Instale o app" dentro da interface: a instalação fica com o menu do navegador.

## Referências
- Regras: `CLAUDE.md` → Offline ("cache só de leitura, ações exigem conexão"), Segurança (CSP: `manifest-src` e `worker-src 'self'` já estão lá).
- Handoff: `07-aceite.md` (todo o checklist; Interface → PWA), `06-decisoes.md` (Offline), `assets/lua.svg`, `03-design-system.md` (cores `lua` e fundo).
- Código: `frontend/vite.config.ts` (o `VitePWA`), `frontend/src/pwa.ts`, `frontend/src/api/auth.ts` (`me`, `logout`), `frontend/src/api/client.ts` (`apiGet`), `frontend/src/App.tsx`, `frontend/src/componentes/Casca.tsx`.

## Contrato da API
Sem rota nova e sem mudança no backend.

## Dados
Nada muda no DynamoDB. No aparelho, só o cache `luna-api` do service worker (Cache Storage), apagado ao sair.

## Critérios de aceite
- [x] O manifest do build tem `name` "Luna", `theme_color` `#0B1020`, `start_url` `/`, `display` `standalone` e os ícones (SVG, 192, 512 e maskable 512). Os PNG existem, e o `index.html` tem o `apple-touch-icon`.
- [x] O service worker do build guarda `GET /api/*` com rede primeiro no cache `luna-api`. Não guarda `/api/health`, `POST`, `PUT`, `DELETE` nem respostas que não sejam `200`.
- [x] Uma leitura com `x-luna-cache: hit` mostra a faixa "Sem conexão · mostrando o último estado salvo.". A faixa também aparece com o evento `offline` e some quando uma leitura volta da rede.
- [x] O evento `online` faz as telas abertas recarregarem.
- [x] Sem rede e sem nada guardado, o app abre o Login com "Sem conexão. Tente de novo quando a internet voltar.". Com um `401`, abre o Login sem aviso, como hoje.
- [x] Sair (logout) apaga o cache `luna-api`, e um `401` no `/api/me` também.
- [x] Logado, abrir `/` mostra a Home de quem está logado.
- [x] Na prévia local do build, com a API parada, o app reabre o último estado com a faixa. Com a API de volta, a faixa some.
- [x] Todos os itens de `07-aceite.md` estão marcados abaixo, com a prova.

## Plano de testes (TDD)
1. Front `src/pwa-config.ts`: o manifest e a regra de cache saem do `vite.config.ts` para um módulo testável. O `pwa-config.test.ts` cobre:
   - os campos do manifest e os ícones;
   - o `urlPattern`: aceita `GET /api/month?month=2026-12`, `GET /api/me` e `GET /api/categories`; recusa `POST /api/expenses`, `GET /api/health`, `GET /` e `GET /fonts/x.woff2`;
   - a estratégia, o nome do cache, o `200` e o plugin que marca `x-luna-cache: hit` na resposta lida do cache.
2. Front `src/conexao.ts`: um estado pequeno com `ouvir` e `offline`. O `apiGet` informa se a resposta veio do cache ou da rede, e os eventos `online` e `offline` do navegador também mudam o estado. Teste em `conexao.test.ts` e no `client.test.ts`.
3. Front `api/auth.ts`:
   - `me()` devolve `{ tipo: 'dentro' | 'sem-sessao' | 'offline' }`;
   - `limparCache()` chama `caches.delete('luna-api')`, e não quebra sem `caches`;
   - `logout` chama o `limparCache`.
4. Front `App.test.tsx`:
   - offline sem cache → Login com o aviso;
   - `401` → `caches.delete`;
   - a faixa aparece com uma leitura do cache e com `offline`;
   - `online` relê o mês;
   - logado, `/` → Home.
5. Front `FaixaConexao.tsx`: o texto e o `aria-live`.
6. Build: um teste que lê o `dist/` não entra na suíte. A conferência do `manifest.webmanifest` e do `sw.js` fica na verificação.

## Verificação
- **Local**: `npm run build` e `vite preview` com uma API simulada (servidor de teste na porta 8080, na pasta temporária da sessão), a 390 px:
  - abrir com a API de pé; parar a API e recarregar → o último estado com a faixa; voltar a API → a faixa some;
  - conferir o `manifest.webmanifest` e o `sw.js` (com o `luna-api`).
- **Em dev, depois do deploy**:
  - `curl` do `/manifest.webmanifest`, dos PNG (`image/png`, `200`) e do `/sw.js` (com o `luna-api`); `/api/month` sem cookie → `401`;
  - o dono instala no celular e confere o ícone e o modo avião, porque o login com a senha é dele.

## Aceite final
Os itens de `07-aceite.md`, com a prova. Esta tabela é preenchida durante a feature.

O oráculo: `backend/internal/domain/oracle_test.go` é a porta dos testes do `dominio.mjs` com o `seed.json` (hoje = 16/12/2026). Caminhos do front relativos a `frontend/src/`, do backend a `backend/internal/`.

| Item de `07-aceite.md` | Prova |
|---|---|
| **Regras** | |
| Saldo R$ 837,40; composição +1.150,00 / −350,00 / +37,40 | `domain/balance_test.go`, `ledger/ledger_test.go`, `expense/income_test.go` (`/api/month`); na tela, `componentes/PilulaSaldo.test.tsx` e `telas/gestao/Gestao.test.tsx` |
| Separar a Luz por 210,00 → 1.047,40; desfazer → 837,40 | `domain/actions_test.go`, `ledger/ledger_test.go`, `telas/gestao/Gestao.test.tsx` |
| Pagar a Internet por 115,00 deixa 5,00 de sobra; pagar mais é aceito | `domain/actions_test.go`, `domain/balance_test.go`, `telas/despesa/Pagar.test.tsx` |
| Gás: responsável UserB, separado por UserA, na home de UserA com o avatar de UserA | `domain/bills_test.go`, `domain/oracle_test.go`, `telas/home/ContasAPagar.test.tsx` |
| Atrasadas: Luz, Gás e Sofá em laranja; Gás com a meia-lua laranja | `domain/expense_test.go`, `domain/bills_test.go`, `componentes/MarcadorEstado.test.tsx` |
| Desfazer: paga → separada → pendente; pendente sem desfazer | `domain/actions_test.go`, `expense/handler_test.go`, `telas/despesa/Detalhe.test.tsx` |
| Restituir 25,00 da Farmácia; acima do que falta é recusado | `domain/withdrawal_actions_test.go`, `expense/withdrawal_test.go`, `telas/saque/Restituir.test.tsx` |
| Saque nunca atrasa e some quando falta = 0 | `domain/bills_test.go`, `domain/oracle_test.go` |
| Excluir Streaming "não finalizadas" remove dezembro e janeiro | `domain/scope_test.go`, `ledger/edit_test.go` |
| Móveis não pode ser excluída; depois de mover para Moradia, pode | `domain/category_test.go`, `httpapi/router_test.go`, `telas/ajustes/ExcluirCategoria.test.tsx` |
| Parcelada de 100,00 em 3 → 33,33 · 33,33 · 33,34 | `domain/installments_test.go`, `domain/newexpense_test.go` |
| **Home de UserA** | |
| A pagar 3.365,90 · A receber 6.500,00 (abre Receitas) · Sobra 3.134,10 · 51,8% | `domain/oracle_test.go`, `telas/home/resumo.test.ts`, `telas/home/ResumoMes.test.tsx` |
| Lista Luz, Gás, Sofá · 3/10, Streaming, Internet, Farmácia; "3 atrasadas" | `domain/bills_test.go`, `telas/home/ContasAPagar.test.tsx` |
| Rodapé 250,00 · 715,90 · 2.400,00 | `telas/home/ContasAPagar.test.tsx`, `telas/home/resumo.test.ts` |
| A pílula mostra 837,40 e abre a Gestão | `componentes/PilulaSaldo.test.tsx`, `App.test.tsx` |
| **Home de UserB (vista por UserA)** | |
| 1.764,00 · 6.000,00 · 29,4%; Água, Plano pet, Mercado, Presente da mãe | `domain/oracle_test.go`, `telas/home/resumo.test.ts`, `telas/home/Home.test.tsx` |
| A faixa "Você está vendo a home de UserB"; saque "Só leitura" | `telas/home/Home.test.tsx`, `telas/home/ContasAPagar.test.tsx`; a API recusa: `expense/withdrawal_test.go` |
| UserA separa e paga as despesas de UserB | `ledger/ledger_test.go`, `telas/despesa/Separar.test.tsx`, `telas/home/Home.test.tsx` |
| **Gestão** | |
| Receitas 12.500,00 · Despesas 5.129,90 (3.080,00 / 2.049,90) · Saques 500,00 (150,00 / 350,00) | `telas/gestao/totais.test.ts`, `telas/gestao/Gestao.test.tsx` |
| Separado por pessoa 250,00 / 900,00 | `expense/income_test.go` (`reserved_by_user`), `telas/gestao/Gestao.test.tsx` |
| 8 em aberto + "2 pagas este mês · R$ 3.080,00" | `telas/gestao/Gestao.test.tsx` |
| **Gráficos** | |
| Por categoria: Moradia 3.080,00 … Lazer 55,90 | `telas/graficos/agrupar.test.ts`, `telas/graficos/Graficos.test.tsx` |
| Saques Pendente: Presentes 300,00 · Saúde 50,00; Restituído: Saúde 150,00 | `telas/graficos/agrupar.test.ts`, `telas/graficos/Graficos.test.tsx` |
| % da renda 51,8% · 29,4% | `telas/graficos/Graficos.test.tsx` |
| **Interface** | |
| O visual bate com as capturas | Prévia local a 390 px comparada com as capturas em cada feature (04 a 14, registrado em cada spec); tokens em `styles/tokens.css` |
| Estado por forma (vazio, meia-lua, check, tracejado), não só por cor | `componentes/MarcadorEstado.test.tsx` (os SVGs do handoff); o saque com o ladrilho tracejado |
| Toques ≥ 44 px, rótulos nos ícones, contraste ≥ 4,5:1 | Revisão de acessibilidade do `code-reviewer` em cada feature; ícones sem texto com `aria-label` (testes por nome acessível em toda a suíte) |
| Calculadora `1200 + 3300` → "Usar R$ 4.500,00" | `calculadora.test.ts`, `telas/despesa/Calculadora.test.tsx`, `telas/despesa/FormDespesa.test.tsx` |
| Estrelas de fundo; sem animação com `prefers-reduced-motion` | `componentes/Estrelas.tsx` em todas as telas (`App.tsx`); `styles/movimento.test.ts` confere que toda animação do `app.css` é desligada (achou e corrigiu o diálogo do centro) |
| Instalável: manifest com a lua, "Luna", `#0B1020`; abre na Home de quem está logado | `pwa-config.test.ts`; `App.test.tsx` ("com sessão, abrir / mostra a Home de quem está logado"); conferido no build (`manifest.webmanifest`, PNG `200 image/png`) |
| Nenhuma tela ou função fora do MVP | Rotas da `Casca`: Home, Gestão, Gráficos, Ajustes (perfil e categorias) e as folhas de lançamento; nada de metas, cartão, notificações ou cadastro (revisado em cada feature) |

## Revisão (code-reviewer)
Nenhuma regra de negócio tocada. O `sw.js` gerado foi conferido: as funções serializadas não dependem de nada de fora, e escrita, `401`, `5xx` e o health nunca entram no cache. Corrigido:
- **(média)** em Ajustes (que não relê com a `versao`), a faixa ficava presa depois de a conexão voltar: o evento `online` agora zera a marca da leitura do cache (`conexao.ts`);
- **(baixa)** uma leitura a caminho na hora de sair podia recriar o `luna-api` depois do `caches.delete`: o app apaga de novo ao voltar ao Login;
- **(baixa)** precache com os ícones repetidos (`includeManifestIcons: false`); o texto da spec sobre o script de ícones;
- testes: a faixa pela leitura do cache no `App` e sair em Ajustes apagando o cache.

Fica como está (decisão da spec, os 5 s): numa rede muito lenta, logo depois de salvar, a lista pode vir do cache sem o lançamento novo. A faixa "Sem conexão" aparece nesse caso, e a próxima leitura da rede atualiza a tela.

## Perguntas em aberto
Nenhuma. As duas decisões do dono (ações offline e ícone) estão no Escopo.

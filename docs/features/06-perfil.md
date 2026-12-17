# 06 · Perfil

> Status: feita (aprovada pelo dono em 2026-12-17) · Roteiro: [`docs/roadmap.md`](../roadmap.md)

## Objetivo
Em Ajustes, cada pessoa muda o próprio nome e a própria cor. O avatar acompanha ao vivo (o nome é a seed do animal, a cor pinta o fundo) e, depois de salvar, aparece atualizado no resto do app.

## Escopo
- O cartão "Meu perfil" no topo de Ajustes, como na captura.
- `PUT /api/me` grava nome e cor de quem está logado.
- `scripts/seed-users.sh` deixa de sobrescrever um perfil já editado.

## Fora do escopo
- Trocar a senha pela interface (está em "Fora do roteiro" no roadmap).
- O seletor de home e a faixa da home da outra pessoa (12): vão usar a cor, mas não são desta feature.
- Editar o perfil da outra pessoa: não existe.

## Referências
- Regras: `CLAUDE.md`. O `user_id` é imutável; nome e cor mudam, e o nome é a seed do avatar de propósito. `docs/produto/luna.md` (Avatar; Ajustes).
- Handoff:
  - `04-telas.md` (Ajustes, "Meu perfil");
  - `05-fluxos.md` (Perfil: "Duas pessoas com a mesma cor são permitidas");
  - `03-design-system.md` (Avatares: 64 no perfil);
  - `reference/capturas/Ajustes.png` e `reference/telas/Ajustes.html`, de onde vêm as 8 cores.

## Regras
- **Só o próprio perfil**: a rota pega o usuário da sessão e não recebe id. O `user_id` nunca muda.
- **Nome**:
  - o backend tira os espaços das pontas;
  - o resultado precisa ter de 1 a 40 caracteres, senão `400 invalid_name`;
  - precisa ser **diferente do nome da outra pessoa**, sem diferenciar maiúsculas, senão `409 name_taken`. Isso evita dois animais iguais (decisão do dono, 2026-12-17).
- **Cor**: precisa estar entre as **8 do handoff**, senão `400 invalid_color`. As duas pessoas podem usar a mesma cor.

  | Hex | Nome pt-BR (leitor de tela) |
  |---|---|
  | `#8E7CFF` | Lavanda |
  | `#F28DB2` | Rosa |
  | `#5FD4C4` | Verde-água |
  | `#7FB2FF` | Azul |
  | `#F3D58A` | Amarelo |
  | `#8BE0A4` | Verde |
  | `#FF9F5A` | Laranja |
  | `#A9B2CC` | Cinza |

- A lista canônica fica em `backend/internal/auth/colors.json`. O Go a embute, e o front a importa direto, como o `category/options.json`.
- **Corrida aceita**: se os dois renomearem ao mesmo tempo para o mesmo nome, os dois podem passar. Com dois usuários isso é desprezível, então não há trava entre os itens.

## Contrato da API
| Método e rota | Entrada | Saída | Erros |
|---|---|---|---|
| `PUT /api/me` | `{name,color}` | `200 {user:{id,name,color}}` | `400 invalid_body/invalid_name/invalid_color`, `409 name_taken`, `415` fora de JSON, `401` sem sessão |

## Dados
- Item `USER` (`pk=USER`, `sk=user_id`): `UpdateItem` com `SET name = :n, color = :c` e a condição `attribute_exists(pk)`, para nunca criar usuário.
- Nada de transação, saldo ou atributo novo.
- A sessão relê o usuário a cada chamada (`auth/service.go:130`), então o nome novo já vale na chamada seguinte e na outra pessoa, no próximo `/api/me`.
- **`seed-users.sh`**:
  - passa a gravar com `attribute_not_exists(pk)` e pula, com aviso, quem já existe. Hoje ele sobrescreveria um perfil editado pela tela;
  - confere a cor contra `colors.json` e recusa se estiver fora: uma cor fora da paleta deixaria o perfil sem nenhuma cor marcada.

## Front
- **Cartão "Meu perfil"** antes de "Categorias":
  - avatar 64, o nome (17/800) e o texto "O animal vem do nome. A cor pinta o fundo.";
  - campo **Nome**, com a dica "Mudar o nome troca o animal do avatar, de propósito." (ícone `info`);
  - **Cor**: 8 círculos como rádio, com a selecionada em anel e check (o mesmo padrão da cor de categoria), e o texto "Vocês dois podem usar a mesma cor.".
- **Ao vivo**: avatar e nome do cabeçalho do cartão seguem o rascunho enquanto a pessoa digita ou toca na cor.
- **Salvar**:
  - só aparece quando o nome (sem os espaços das pontas) ou a cor diferem do salvo;
  - ao salvar, o `App` troca o `me` (o `user` e o item dele em `users`), e a Gestão mostra o avatar novo sem recarregar;
  - em seguida o botão some.
- Erros inline abaixo do campo ou do botão.

## Critérios de aceite
- [x] `PUT /api/me` grava nome e cor de quem está logado, com `attribute_exists(pk)`, e devolve o usuário.
- [x] Nome com espaços nas pontas é gravado sem eles. Nome vazio, só com espaços ou com mais de 40 caracteres → 400. Nome igual ao da outra pessoa, mesmo com outra caixa → 409. O próprio nome atual com só a cor mudada passa.
- [x] Cor fora das 8 → 400; a mesma cor da outra pessoa → 200.
- [x] Sem sessão → 401; corpo que não é JSON → 415.
- [x] Front:
  - o avatar muda ao vivo com nome e cor;
  - Salvar só aparece com mudança;
  - salvar atualiza Ajustes e a Gestão;
  - 409 e falha aparecem inline.
- [x] Um teste do front confere que as cores batem com `colors.json` e que todas têm nome pt-BR.
- [x] `seed-users.sh` não sobrescreve usuário existente e recusa cor fora da lista (conferido com `bash -n` e o `jq` da paleta; o script não foi rodado contra a tabela, porque os dois usuários de dev já existem e seriam só pulados).
- [x] `make test lint` e os testes, check, lint e build do front verdes.

## Plano de testes (TDD)
1. Go `internal/auth/store_test.go`: `UpdateUser` monta o `UpdateItem` (chave, `SET`, condição), afirmando sobre a entrada do mock. `ConditionalCheckFailed` vira erro de usuário inexistente.
2. Go `internal/auth/service_test.go`: `UpdateProfile`, table-driven (espaços nas pontas, vazio, 41 caracteres, nome da outra pessoa com outra caixa, o próprio nome, cor fora, cor repetida).
3. Go `internal/auth/handler_test.go`: códigos e corpos, inclusive o 415.
4. Go `internal/httpapi/router_test.go`: `PUT /api/me` atrás da sessão.
5. Front:
   - `api/auth.test.ts`: `salvarPerfil` (ok, 409, 400, falha de rede);
   - `perfil/cores.test.ts`: cobertura do `colors.json`;
   - `telas/ajustes/Perfil.test.tsx`;
   - `telas/Ajustes.test.tsx` e `App.test.tsx`: o `me` novo chega à Gestão.

## Verificação em dev
- Depois do push e do CI verde:
  - `curl -X PUT /api/me` sem cookie → 401;
  - `/ajustes` → 200.
- No celular, o dono confere:
  - trocar nome e cor;
  - o animal e o fundo mudarem ao vivo;
  - salvar;
  - a Gestão mostrar o avatar novo;
  - a outra pessoa ver a mudança depois de reabrir o app.
- Depois do teste, volte o nome e a cor se quiser.

**Resultado (2026-12-17, CI `80e7900` verde, test e deploy):**
- `PUT /api/me` e `GET /api/me` sem cookie dão 401, e `/ajustes` dá 200.
- O bundle no ar tem os textos do perfil.
- Os dois itens `USER` de dev (`#8E7CFF` e `#F28DB2`) estão dentro da paleta: nenhum perfil abre sem cor marcada.
- A conferência no celular (trocar nome e cor, Gestão, a outra pessoa) fica com o dono.
- A conferência visual local não rodou: abrir a tela pede o login, e a senha é do dono.

**Revisão (`code-reviewer`)**: sem achado alto ou médio. Corrigidos em `98a95d1`:
- o aviso preso depois de desfazer a mudança;
- o erro do nome longe do campo;
- o `/api/me` da retomada lido antes do salvar desfazendo o perfil;
- a mensagem do `seed-users.sh` quando a paleta não abre.

Também ficou firme o teste antigo de retomada (`App.test.tsx`), que corria contra o efeito do ouvinte e falhava de vez em quando. Ficou aceito: a mensagem do 409 usa o nome da outra pessoa em memória, que pode estar velho se ela se renomeou em outro aparelho.

## Perguntas em aberto (seguindo a recomendação; o dono pode trocar os textos)
- Textos não desenhados:
  - "Dê um nome para você." (nome vazio);
  - "Até 40 letras." (nome longo; o campo também tem `maxLength`);
  - "Esse é o nome de {nome da outra pessoa}." (409);
  - "Não deu para salvar. Tente de novo." (falha);
  - botão **Salvar** (variante principal).
- Os nomes pt-BR das cores, da tabela em Regras.

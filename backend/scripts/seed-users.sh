#!/usr/bin/env bash
# Cria os dois usuários na tabela do stage. Uso único: em dev, antes do
# seed-data.sh; em prd, uma vez antes do primeiro login.
#
#   ./scripts/seed-users.sh dev
#
# Usuário que já existe é pulado (attribute_not_exists): nome e cor mudam
# pela tela de Ajustes (feature 06), e rodar de novo não pode apagar isso.
# Recusa cor fora de internal/auth/colors.json: a API só aceita essas, e um
# perfil fora da paleta ficaria sem cor marcada na tela.
#
# As senhas NÃO ficam aqui: são SecureString no SSM (ADR 0006), uma por
# usuário, em /luna/<stage>/password/<user_id>. O script lembra o comando.
set -euo pipefail

stage="${1:-}"
if [[ "$stage" != "dev" && "$stage" != "prd" ]]; then
  echo "uso: $0 dev|prd" >&2
  exit 1
fi
table="luna-tb-main-$stage"

# Edite aqui: user_id|nome|cor (#RRGGBB).
# - O user_id nunca muda depois de criado (os lançamentos apontam para ele).
#   Em dev, mantenha userA e userB: são os responsáveis dos dados do seed.
# - O nome é a seed do avatar e aparece na interface; a cor é o fundo dele.
USERS=(
  "userA|UserA|#8E7CFF"
  "userB|UserB|#F28DB2"
)

colors="$(cd "$(dirname "$0")" && pwd)/../internal/auth/colors.json"
if ! jq -e '.colors | length > 0' "$colors" >/dev/null 2>&1; then
  echo "não deu para ler a paleta em $colors; nada foi gravado" >&2
  exit 1
fi
for entry in "${USERS[@]}"; do
  IFS='|' read -r id _ color <<<"$entry"
  if ! jq -e --arg c "$color" '.colors | index($c)' "$colors" >/dev/null; then
    echo "$id: cor $color fora da paleta (internal/auth/colors.json); nada foi gravado" >&2
    exit 1
  fi
done

for entry in "${USERS[@]}"; do
  IFS='|' read -r id name color <<<"$entry"
  item=$(jq -cn --arg id "$id" --arg name "$name" --arg color "$color" \
    '{pk: {S: "USER"}, sk: {S: $id}, name: {S: $name}, color: {S: $color}}')
  if err=$(aws dynamodb put-item --region sa-east-1 --table-name "$table" --item "$item" \
    --condition-expression 'attribute_not_exists(pk)' 2>&1); then
    echo "usuário $id ($name, $color) gravado em $table"
  elif [[ "$err" == *ConditionalCheckFailed* ]]; then
    echo "usuário $id já existe em $table: pulado (nome e cor mudam pela tela)"
  else
    echo "$err" >&2
    exit 1
  fi
done

echo
echo "Senhas (uma por usuário, diferentes entre si; a senha diz quem entra)."
echo "Leia sem eco para não ir ao histórico: read -rs senha  (e use --value \"\$senha\")"
for entry in "${USERS[@]}"; do
  IFS='|' read -r id _ _ <<<"$entry"
  echo "  aws ssm put-parameter --region sa-east-1 --type SecureString --overwrite --name /luna/$stage/password/$id --value \"\$senha\""
done

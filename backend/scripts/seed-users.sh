#!/usr/bin/env bash
# Cria (ou atualiza) os dois usuários na tabela do stage. Uso único: em dev,
# antes do seed-data.sh; em prd, uma vez antes do primeiro login.
#
#   ./scripts/seed-users.sh dev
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

for entry in "${USERS[@]}"; do
  IFS='|' read -r id name color <<<"$entry"
  item=$(jq -cn --arg id "$id" --arg name "$name" --arg color "$color" \
    '{pk: {S: "USER"}, sk: {S: $id}, name: {S: $name}, color: {S: $color}}')
  aws dynamodb put-item --region sa-east-1 --table-name "$table" --item "$item"
  echo "usuário $id ($name, $color) gravado em $table"
done

echo
echo "Senhas (uma por usuário, diferentes entre si; a senha diz quem entra)."
echo "Leia sem eco para não ir ao histórico: read -rs senha  (e use --value \"\$senha\")"
for entry in "${USERS[@]}"; do
  IFS='|' read -r id _ _ <<<"$entry"
  echo "  aws ssm put-parameter --region sa-east-1 --type SecureString --overwrite --name /luna/$stage/password/$id --value \"\$senha\""
done

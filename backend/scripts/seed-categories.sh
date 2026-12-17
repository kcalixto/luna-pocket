#!/usr/bin/env bash
# Carga única das categorias iniciais (as 10 do handoff) num stage. Vale para
# dev e prd. Edite o seed-categories.json antes, se quiser começar com outras:
# depois, tudo muda pela tela de Ajustes.
#
#   ./scripts/seed-categories.sh dev
#   ./scripts/seed-categories.sh prd
#
# O seed-categories.json é gerado pelo teste golden do store:
#   go test ./internal/store -run Golden -update
#
# Recusa cor ou ícone fora de internal/category/options.json, e recusa se o
# stage já tiver alguma categoria, para não pisar no que foi editado pela
# tela. Cada item também só entra se ainda não existir.
set -euo pipefail

stage="${1:-}"
if [[ "$stage" != "dev" && "$stage" != "prd" ]]; then
  echo "uso: $0 <dev|prd>" >&2
  exit 1
fi
table="luna-tb-main-$stage"
dir="$(cd "$(dirname "$0")" && pwd)"
file="$dir/seed-categories.json"
options="$dir/../internal/category/options.json"

# a API só aceita cores e ícones das listas: categoria fora delas não se edita
bad=$(jq -r --slurpfile o "$options" \
  '.[] | select((.color.S as $c | $o[0].colors | index($c) | not) or (.icon.S as $i | $o[0].icons | index($i) | not))
   | "\(.sk.S): cor \(.color.S), ícone \(.icon.S)"' "$file")
if [[ -n "$bad" ]]; then
  echo "fora da paleta ou da lista de ícones (internal/category/options.json):" >&2
  echo "$bad" >&2
  exit 1
fi

existing=$(aws dynamodb query --region sa-east-1 --table-name "$table" \
  --key-condition-expression 'pk = :pk' \
  --expression-attribute-values '{":pk": {"S": "CATEGORY"}}' \
  --select COUNT --query 'Count' --output text)
if [[ "$existing" != "0" ]]; then
  echo "$table já tem $existing categorias: nada foi gravado" >&2
  exit 1
fi

total=$(jq length "$file")
for ((i = 0; i < total; i++)); do
  aws dynamodb put-item --region sa-east-1 --table-name "$table" \
    --item "$(jq -c --argjson i "$i" '.[$i]' "$file")" \
    --condition-expression 'attribute_not_exists(pk)'
done
echo "$total categorias gravadas em $table"

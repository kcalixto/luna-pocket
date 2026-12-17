#!/usr/bin/env bash
# Carga única dos dados de exemplo do handoff (despesas, receitas, modelos,
# saques, transações e o saldo) na tabela de DEV. Só dev: prd nunca recebe
# dados de exemplo. Rode depois do seed-users.sh.
#
#   ./scripts/seed-data.sh dev
#
# O seed-data.json é gerado pelo teste golden do store (nunca edite à mão):
#   go test ./internal/store -run Golden -update
#
# Rodar de novo sobrescreve os mesmos itens, mas não apaga transações que o
# app gravou depois: aí o saldo materializado deixa de bater com elas.
set -euo pipefail

stage="${1:-}"
if [[ "$stage" != "dev" ]]; then
  echo "uso: $0 dev  (dados de exemplo só vão para dev)" >&2
  exit 1
fi
table="luna-tb-main-$stage"
file="$(cd "$(dirname "$0")" && pwd)/seed-data.json"
total=$(jq length "$file")

for ((i = 0; i < total; i += 25)); do
  request=$(jq -c --arg t "$table" --argjson i "$i" \
    '{($t): [.[$i:$i + 25][] | {PutRequest: {Item: .}}]}' "$file")
  for attempt in 1 2 3 4 5; do
    left=$(aws dynamodb batch-write-item --region sa-east-1 --request-items "$request" \
      --query 'UnprocessedItems' --output json)
    if [[ -z "$left" || "$left" == "{}" || "$left" == "null" ]]; then
      break
    fi
    if [[ "$attempt" == 5 ]]; then
      echo "itens não gravados depois de 5 tentativas" >&2
      exit 1
    fi
    request="$left"
    sleep "$attempt"
  done
done

balance=$(aws dynamodb get-item --region sa-east-1 --table-name "$table" \
  --key '{"pk": {"S": "BALANCE"}, "sk": {"S": "current"}}' --query 'Item.amount.N' --output text)
echo "$total itens gravados em $table; saldo $balance (esperado 83740)"

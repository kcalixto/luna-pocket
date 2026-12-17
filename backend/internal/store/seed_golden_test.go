package store

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"testing"

	"github.com/aws/aws-sdk-go-v2/feature/dynamodb/attributevalue"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/seed"
)

var update = flag.Bool("update", false, "regrava os scripts/seed-*.json")

// O scripts/seed-data.json (carga de dev, usada uma vez pelo
// scripts/seed-data.sh) é gerado daqui: o seed.json do handoff passa pelo
// mesmo codec do store. Nunca edite o JSON à mão; regrave com
//
//	go test ./internal/store -run Golden -update
func TestSeedDataGolden(t *testing.T) {
	data, err := seed.LoadFile("../../../docs/handoff/mock/seed.json")
	require.NoError(t, err)

	var items []any
	for _, e := range data.Expenses {
		items = append(items, entryFrom(KindExpense, e, 1))
	}
	for _, e := range data.Incomes {
		items = append(items, entryFrom(KindIncome, e, 1))
	}
	for _, r := range data.ExpenseRecurring {
		items = append(items, recurringFrom(KindExpense, r, 1))
	}
	for _, r := range data.IncomeRecurring {
		items = append(items, recurringFrom(KindIncome, r, 1))
	}
	for _, w := range data.Withdrawals {
		items = append(items, withdrawalFrom(w, 1))
	}
	for _, tx := range data.Transactions {
		items = append(items, txFrom(tx))
	}
	balance := domain.Balance(domain.NewLedger(data.Transactions))
	items = append(items, balanceItem{PK: pkBalance, SK: skBalance, Amount: balance})

	assert.Len(t, items, 33)
	assert.Equal(t, int64(83740), balance)
	golden(t, "../../scripts/seed-data.json", items)
}

// O scripts/seed-categories.json (as 10 categorias do handoff, carga única de
// dev e prd pelo scripts/seed-categories.sh) sai do mesmo codec.
func TestSeedCategoriesGolden(t *testing.T) {
	data, err := seed.LoadFile("../../../docs/handoff/mock/seed.json")
	require.NoError(t, err)
	var items []any
	for _, c := range data.Categories {
		items = append(items, categoryFrom(c, 1))
	}
	assert.Len(t, items, 10)
	golden(t, "../../scripts/seed-categories.json", items)
}

// golden compara (ou regrava, com -update) o arquivo com os itens no formato
// do `aws dynamodb`.
func golden(t *testing.T, path string, items []any) {
	t.Helper()
	out := make([]map[string]map[string]any, 0, len(items))
	for _, it := range items {
		av, err := attributevalue.MarshalMap(it)
		require.NoError(t, err)
		out = append(out, dynamoJSON(t, av))
	}
	got, err := json.MarshalIndent(out, "", "  ")
	require.NoError(t, err)
	got = append(got, '\n')
	if *update {
		require.NoError(t, os.WriteFile(path, got, 0o600))
	}
	want, err := os.ReadFile(filepath.Clean(path))
	require.NoError(t, err, "gere com: go test ./internal/store -run Golden -update")
	assert.Equal(t, string(want), string(got), path+" desatualizado: regrave com -update")
}

// dynamoJSON escreve o item no formato que o `aws dynamodb` aceita
// ({"atributo": {"S": "..."}}).
func dynamoJSON(t *testing.T, item map[string]types.AttributeValue) map[string]map[string]any {
	t.Helper()
	out := make(map[string]map[string]any, len(item))
	for k, v := range item {
		switch v := v.(type) {
		case *types.AttributeValueMemberS:
			out[k] = map[string]any{"S": v.Value}
		case *types.AttributeValueMemberN:
			out[k] = map[string]any{"N": v.Value}
		case *types.AttributeValueMemberBOOL:
			out[k] = map[string]any{"BOOL": v.Value}
		default:
			t.Fatalf("tipo de atributo sem suporte no seed: %s %s", k, fmt.Sprintf("%T", v))
		}
	}
	return out
}

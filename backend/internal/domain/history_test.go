package domain_test

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

// responsável de cada despesa do seed (para o pagamento sem separação antes)
func seedResponsible(t *testing.T) func(string) string {
	t.Helper()
	resp := map[string]string{}
	for _, e := range loadSeed(t).Expenses {
		resp[e.ID] = e.ResponsibleUserID
	}
	return func(id string) string { return resp[id] }
}

func ids(items []domain.HistoryItem) []string {
	out := make([]string, 0, len(items))
	for _, it := range items {
		out = append(out, it.ID)
	}
	return out
}

func TestHistorySeed(t *testing.T) {
	data := loadSeed(t)
	items := domain.History(data.Transactions, seedResponsible(t))

	// mais recente primeiro; em 02/12 (sem hora) a separação fica acima do saque
	assert.Equal(t, []string{
		"tx-gas-reservation",
		"tx-internet-reservation",
		"tx-mercado-reservation",
		"tx-farmacia-repayment-1",
		"tx-condominio-payment",
		"tx-presente-withdrawal",
		"tx-aluguel-payment",
		"tx-condominio-reservation",
		"tx-farmacia-withdrawal",
		"tx-aluguel-reservation",
		"tx-luz-nov-payment",
		"tx-luz-nov-reservation",
	}, ids(items))

	person := map[string]string{}
	for _, it := range items {
		person[it.ID] = it.PersonID
		assert.False(t, it.Reversed, it.ID)
		assert.Empty(t, it.ReversesKind, it.ID)
	}
	// Gás: o responsável é UserB, mas quem separou foi UserA (07-aceite)
	assert.Equal(t, "userA", person["tx-gas-reservation"])
	// o pagamento é da pessoa que separou (o pagamento não guarda quem pagou)
	assert.Equal(t, "userA", person["tx-aluguel-payment"])
	assert.Equal(t, "userB", person["tx-condominio-payment"])
	// saque e restituição: o responsável
	assert.Equal(t, "userA", person["tx-farmacia-repayment-1"])
	assert.Equal(t, "userB", person["tx-presente-withdrawal"])
}

func TestHistoryOrder(t *testing.T) {
	d := domain.MustDate("2026-12-16")
	cedo := time.Date(2026, 12, 16, 12, 0, 0, 0, time.UTC)
	tarde := cedo.Add(time.Hour)
	tx := func(id string, k domain.TxKind, date domain.Date, at time.Time) domain.Transaction {
		return domain.Transaction{ID: id, Kind: k, Date: date, CreatedAt: at, ExpenseID: "e", UserID: "userA"}
	}
	tests := []struct {
		name string
		txs  []domain.Transaction
		want []string
	}{
		{
			name: "data mais recente primeiro",
			txs:  []domain.Transaction{tx("a", domain.KindReservation, d.AddDays(-1), time.Time{}), tx("b", domain.KindReservation, d, time.Time{})},
			want: []string{"b", "a"},
		},
		{
			name: "no mesmo dia, a hora mais recente primeiro",
			txs:  []domain.Transaction{tx("a", domain.KindPayment, d, cedo), tx("b", domain.KindReservation, d, tarde)},
			want: []string{"b", "a"},
		},
		{
			name: "no mesmo dia, a que tem hora fica acima da antiga sem hora",
			txs:  []domain.Transaction{tx("antiga", domain.KindReversal, d, time.Time{}), tx("nova", domain.KindWithdrawal, d, cedo)},
			want: []string{"nova", "antiga"},
		},
		{
			name: "sem hora: estorno, restituição, pagamento, separação, saque",
			txs: []domain.Transaction{
				tx("s", domain.KindWithdrawal, d, time.Time{}),
				tx("r", domain.KindReservation, d, time.Time{}),
				tx("p", domain.KindPayment, d, time.Time{}),
				tx("x", domain.KindReversal, d, time.Time{}),
				tx("t", domain.KindRepayment, d, time.Time{}),
			},
			want: []string{"x", "t", "p", "r", "s"},
		},
		{
			name: "mesma escrita (mesma hora): a ordem natural decide",
			txs:  []domain.Transaction{tx("r", domain.KindReservation, d, cedo), tx("x", domain.KindReversal, d, cedo)},
			want: []string{"x", "r"},
		},
		{
			name: "empate total: o id decide (estável entre leituras)",
			txs:  []domain.Transaction{tx("b", domain.KindReservation, d, cedo), tx("a", domain.KindReservation, d, cedo)},
			want: []string{"a", "b"},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			assert.Equal(t, tt.want, ids(domain.History(tt.txs, func(string) string { return "" })))
		})
	}
}

func TestHistoryReversals(t *testing.T) {
	data := loadSeed(t)
	d := domain.MustDate("2026-12-16")
	at := time.Date(2026, 12, 16, 15, 0, 0, 0, time.UTC)
	// desfazer o pagamento do Condomínio e excluir o saque do Presente
	txs := append(append([]domain.Transaction{}, data.Transactions...),
		domain.Transaction{ID: "rev-pay", Kind: domain.KindReversal, Delta: 68000, Date: d, CreatedAt: at, ExpenseID: "condominio", ReversesID: "tx-condominio-payment"},
		domain.Transaction{ID: "rev-wd", Kind: domain.KindReversal, Delta: 30000, Date: d, CreatedAt: at.Add(time.Minute), WithdrawalID: "presente", ReversesID: "tx-presente-withdrawal"},
	)
	items := domain.History(txs, seedResponsible(t))
	byID := map[string]domain.HistoryItem{}
	for _, it := range items {
		byID[it.ID] = it
	}
	require.Equal(t, []string{"rev-wd", "rev-pay"}, ids(items)[:2])

	assert.Equal(t, domain.KindPayment, byID["rev-pay"].ReversesKind)
	assert.Equal(t, "userB", byID["rev-pay"].PersonID, "o estorno herda a pessoa da original")
	assert.True(t, byID["tx-condominio-payment"].Reversed)
	assert.Equal(t, domain.KindWithdrawal, byID["rev-wd"].ReversesKind)
	assert.Equal(t, "userB", byID["rev-wd"].PersonID)
	assert.True(t, byID["tx-presente-withdrawal"].Reversed)
	assert.False(t, byID["tx-condominio-reservation"].Reversed)
	assert.False(t, byID["rev-pay"].Reversed)
}

func TestHistoryPaymentWithoutReservation(t *testing.T) {
	// pagamento sem separação registrada antes dele: a pessoa é o responsável
	txs := []domain.Transaction{{ID: "p", Kind: domain.KindPayment, Delta: -100, Date: domain.MustDate("2026-12-01"), ExpenseID: "gas"}}
	items := domain.History(txs, seedResponsible(t))
	assert.Equal(t, "userB", items[0].PersonID)
}

func TestHistoryPaymentUsesReservationBeforeIt(t *testing.T) {
	// separou UserA, desfez, separou UserB e pagou: o pagamento é de UserB
	d := domain.MustDate("2026-12-10")
	txs := []domain.Transaction{
		{ID: "r1", Kind: domain.KindReservation, Delta: 100, Date: d, UserID: "userA", ExpenseID: "gas"},
		{ID: "x1", Kind: domain.KindReversal, Delta: -100, Date: d, ExpenseID: "gas", ReversesID: "r1"},
		{ID: "r2", Kind: domain.KindReservation, Delta: 100, Date: d.AddDays(1), UserID: "userB", ExpenseID: "gas"},
		{ID: "p", Kind: domain.KindPayment, Delta: -100, Date: d.AddDays(2), ExpenseID: "gas"},
	}
	items := domain.History(txs, seedResponsible(t))
	require.Equal(t, "p", items[0].ID)
	assert.Equal(t, "userB", items[0].PersonID)
	assert.Equal(t, "userA", items[len(items)-1].PersonID)
}

func TestHistoryPaymentSkipsReservationReversedBeforeIt(t *testing.T) {
	// transações antigas (sem hora), tudo no mesmo dia: A separou, desfez, B
	// separou e pagou. O id da separação de A vem antes, mas ela foi estornada
	// antes do pagamento: o pagamento é de B.
	d := domain.MustDate("2026-12-10")
	txs := []domain.Transaction{
		{ID: "a-r1", Kind: domain.KindReservation, Delta: 100, Date: d, UserID: "userA", ExpenseID: "gas"},
		{ID: "x1", Kind: domain.KindReversal, Delta: -100, Date: d, ExpenseID: "gas", ReversesID: "a-r1"},
		{ID: "b-r2", Kind: domain.KindReservation, Delta: 100, Date: d, UserID: "userB", ExpenseID: "gas"},
		{ID: "p", Kind: domain.KindPayment, Delta: -100, Date: d, ExpenseID: "gas"},
	}
	items := domain.History(txs, seedResponsible(t))
	require.Equal(t, "p", items[1].ID)
	assert.Equal(t, "userB", items[1].PersonID)
}

func TestHistoryReversalsOfOneWriteFollowTheOriginals(t *testing.T) {
	// excluir uma despesa paga grava os dois estornos juntos (mesma hora, ids
	// aleatórios): o do pagamento fica acima do da separação, como as originais.
	// No saque, os das restituições ficam acima do do saque.
	d := domain.MustDate("2026-12-16")
	at := time.Date(2026, 12, 16, 15, 0, 0, 0, time.UTC)
	tests := []struct {
		name string
		txs  []domain.Transaction
		want []string
	}{
		{
			name: "despesa paga excluída",
			txs: []domain.Transaction{
				{ID: "r", Kind: domain.KindReservation, Date: d.AddDays(-2), ExpenseID: "e"},
				{ID: "p", Kind: domain.KindPayment, Date: d.AddDays(-1), ExpenseID: "e"},
				{ID: "a", Kind: domain.KindReversal, Date: d, CreatedAt: at, ExpenseID: "e", ReversesID: "r"},
				{ID: "z", Kind: domain.KindReversal, Date: d, CreatedAt: at, ExpenseID: "e", ReversesID: "p"},
			},
			want: []string{"z", "a", "p", "r"},
		},
		{
			name: "saque com restituição excluído",
			txs: []domain.Transaction{
				{ID: "w", Kind: domain.KindWithdrawal, Date: d.AddDays(-2), WithdrawalID: "s"},
				{ID: "t", Kind: domain.KindRepayment, Date: d.AddDays(-1), WithdrawalID: "s"},
				{ID: "a", Kind: domain.KindReversal, Date: d, CreatedAt: at, WithdrawalID: "s", ReversesID: "w"},
				{ID: "z", Kind: domain.KindReversal, Date: d, CreatedAt: at, WithdrawalID: "s", ReversesID: "t"},
			},
			want: []string{"z", "a", "t", "w"},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			assert.Equal(t, tt.want, ids(domain.History(tt.txs, func(string) string { return "" })))
		})
	}
}

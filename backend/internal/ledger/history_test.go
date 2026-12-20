package ledger_test

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/ledger"
)

// o relógio do setup: 16/12 às 23h em São Paulo
var agora = time.Date(2026, 12, 17, 2, 0, 0, 0, time.UTC)

// Toda escrita de dinheiro carimba created_at (feature 18), o mesmo instante
// em todas as transações de uma escrita.
func TestEveryWriteStampsCreatedAt(t *testing.T) {
	svc, f := setup(t)
	ctx := context.Background()
	_, err := svc.Reserve(ctx, "luz", "userA", 21000)
	require.NoError(t, err)
	_, err = svc.Pay(ctx, "luz", 21000)
	require.NoError(t, err)
	_, err = svc.Undo(ctx, "luz")
	require.NoError(t, err)
	require.NoError(t, svc.DeleteExpense(ctx, "gas", ""))
	_, err = svc.CreateWithdrawal(ctx, domain.NewWithdrawal{Date: domain.MustDate("2026-12-15"), Name: "Cinema", CategoryID: "lazer", Amount: 4000, ResponsibleUserID: "userA"})
	require.NoError(t, err)
	_, err = svc.Repay(ctx, "userA", "farmacia", 1000)
	require.NoError(t, err)
	_, err = svc.UndoRepayment(ctx, "userA", "farmacia")
	require.NoError(t, err)
	_, err = svc.EditWithdrawal(ctx, "userA", "farmacia", domain.WithdrawalEdit{Date: domain.MustDate("2026-12-02"), Name: "Farmácia", CategoryID: "saude", Amount: 25000})
	require.NoError(t, err)
	require.NoError(t, svc.DeleteWithdrawal(ctx, "userB", "presente"))

	n := 0
	for _, c := range f.commits {
		for _, tx := range c.Transactions {
			n++
			assert.True(t, agora.Equal(tx.CreatedAt), "%s %s sem o carimbo", tx.Kind, tx.ID)
		}
	}
	assert.GreaterOrEqual(t, n, 9)
}

func historyIDs(p ledger.HistoryPage) []string {
	out := make([]string, 0, len(p.Items))
	for _, it := range p.Items {
		out = append(out, it.ID)
	}
	return out
}

var seedOrder = []string{
	"tx-gas-reservation", "tx-internet-reservation", "tx-mercado-reservation", "tx-farmacia-repayment-1",
	"tx-condominio-payment", "tx-presente-withdrawal", "tx-aluguel-payment", "tx-condominio-reservation",
	"tx-farmacia-withdrawal", "tx-aluguel-reservation", "tx-luz-nov-payment", "tx-luz-nov-reservation",
}

func TestHistorySeedPage(t *testing.T) {
	svc, _ := setup(t)
	p, err := svc.History(context.Background(), ledger.HistoryFilter{}, "", 50)
	require.NoError(t, err)

	assert.Equal(t, seedOrder, historyIDs(p))
	assert.Empty(t, p.NextCursor)

	gas := p.Items[0]
	assert.Equal(t, "Gás", gas.Name)
	assert.Equal(t, "contas", gas.CategoryID)
	assert.Equal(t, "userA", gas.PersonID)
	assert.False(t, gas.Deleted)
	farmacia := p.Items[3]
	assert.Equal(t, "Farmácia", farmacia.Name)
	assert.Equal(t, "saude", farmacia.CategoryID)

	// as vistas atuais dos lançamentos da página, para abrir sem outra leitura
	assert.Len(t, p.Expenses, 6) // gás, internet, mercado, condomínio, aluguel, luz de novembro
	assert.Equal(t, domain.StatusReserved, p.Expenses["gas"].Status)
	assert.Equal(t, domain.StatusPaid, p.Expenses["aluguel"].Status)
	assert.Len(t, p.Withdrawals, 2)
	assert.Equal(t, int64(15000), p.Withdrawals["farmacia"].Repaid)
}

func TestHistoryPagination(t *testing.T) {
	svc, _ := setup(t)
	ctx := context.Background()
	p1, err := svc.History(ctx, ledger.HistoryFilter{}, "", 5)
	require.NoError(t, err)
	assert.Equal(t, seedOrder[:5], historyIDs(p1))
	assert.Equal(t, seedOrder[4], p1.NextCursor)
	// só os lançamentos da página vêm nos mapas
	assert.NotContains(t, p1.Expenses, "aluguel")
	assert.Contains(t, p1.Withdrawals, "farmacia")
	assert.NotContains(t, p1.Withdrawals, "presente")

	// uma transação nova no topo entre as leituras não repete nem pula
	_, err = svc.Reserve(ctx, "luz", "userA", 21000)
	require.NoError(t, err)

	p2, err := svc.History(ctx, ledger.HistoryFilter{}, p1.NextCursor, 5)
	require.NoError(t, err)
	assert.Equal(t, seedOrder[5:10], historyIDs(p2))
	p3, err := svc.History(ctx, ledger.HistoryFilter{}, p2.NextCursor, 5)
	require.NoError(t, err)
	assert.Equal(t, seedOrder[10:], historyIDs(p3))
	assert.Empty(t, p3.NextCursor)

	// e a nova está no topo de uma leitura do começo, com a hora
	top, err := svc.History(ctx, ledger.HistoryFilter{}, "", 1)
	require.NoError(t, err)
	assert.Equal(t, "Luz", top.Items[0].Name)
	assert.True(t, agora.Equal(top.Items[0].CreatedAt))
}

func TestHistoryExactLastPageHasNoCursor(t *testing.T) {
	svc, _ := setup(t)
	p, err := svc.History(context.Background(), ledger.HistoryFilter{}, seedOrder[5], 6)
	require.NoError(t, err)
	assert.Equal(t, seedOrder[6:], historyIDs(p))
	assert.Empty(t, p.NextCursor)
}

func TestHistoryFilters(t *testing.T) {
	svc, _ := setup(t)
	ctx := context.Background()
	_, err := svc.Undo(ctx, "condominio") // estorna o pagamento
	require.NoError(t, err)

	p, err := svc.History(ctx, ledger.HistoryFilter{Kind: domain.KindReversal}, "", 50)
	require.NoError(t, err)
	require.Len(t, p.Items, 1)
	assert.Equal(t, domain.KindPayment, p.Items[0].ReversesKind)
	assert.Equal(t, "userB", p.Items[0].PersonID)
	assert.Equal(t, "Condomínio", p.Items[0].Name)

	p, err = svc.History(ctx, ledger.HistoryFilter{UserID: "userB"}, "", 50)
	require.NoError(t, err)
	assert.Equal(t, []string{"rev#tx-condominio-payment", "tx-mercado-reservation", "tx-condominio-payment", "tx-presente-withdrawal", "tx-condominio-reservation"}, historyIDs(p))
	assert.True(t, p.Items[2].Reversed, "o pagamento estornado vem marcado")

	p, err = svc.History(ctx, ledger.HistoryFilter{Kind: domain.KindReservation, UserID: "userA"}, "", 50)
	require.NoError(t, err)
	assert.Equal(t, []string{"tx-gas-reservation", "tx-internet-reservation", "tx-aluguel-reservation", "tx-luz-nov-reservation"}, historyIDs(p))
}

func TestHistoryDeletedEntries(t *testing.T) {
	svc, _ := setup(t)
	ctx := context.Background()
	require.NoError(t, svc.DeleteExpense(ctx, "gas", ""))
	require.NoError(t, svc.DeleteWithdrawal(ctx, "userB", "presente"))

	p, err := svc.History(ctx, ledger.HistoryFilter{}, "", 50)
	require.NoError(t, err)
	byID := map[string]ledger.HistoryLine{}
	for _, it := range p.Items {
		byID[it.ID] = it
		if it.ExpenseID == "gas" || it.WithdrawalID == "presente" {
			assert.True(t, it.Deleted, it.ID)
		} else {
			assert.False(t, it.Deleted, it.ID)
		}
	}
	assert.Equal(t, "Gás", byID["tx-gas-reservation"].Name, "o nome continua (nada é apagado)")
	assert.True(t, byID["tx-gas-reservation"].Reversed)
	assert.NotContains(t, p.Expenses, "gas")
	assert.NotContains(t, p.Withdrawals, "presente")
	assert.Contains(t, p.Withdrawals, "farmacia")
}

func TestHistoryInstallment(t *testing.T) {
	svc, _ := setup(t)
	ctx := context.Background()
	_, err := svc.Reserve(ctx, "sofa-4", "userA", 45000)
	require.NoError(t, err)
	p, err := svc.History(ctx, ledger.HistoryFilter{}, "", 1)
	require.NoError(t, err)
	require.NotNil(t, p.Items[0].Installment)
	assert.Equal(t, domain.Installment{N: 4, Of: 10}, *p.Items[0].Installment)
}

func TestHistoryErrors(t *testing.T) {
	svc, _ := setup(t)
	ctx := context.Background()
	_, err := svc.History(ctx, ledger.HistoryFilter{}, "nao-existe", 50)
	assert.ErrorIs(t, err, ledger.ErrInvalidCursor)
	_, err = svc.History(ctx, ledger.HistoryFilter{UserID: "userC"}, "", 50)
	assert.ErrorIs(t, err, ledger.ErrInvalidUser)
	// o cursor é do histórico inteiro: um id fora do filtro também não serve
	_, err = svc.History(ctx, ledger.HistoryFilter{Kind: domain.KindPayment}, "tx-gas-reservation", 50)
	assert.ErrorIs(t, err, ledger.ErrInvalidCursor)
}

package ledger

import (
	"context"
	"errors"
	"fmt"
	"slices"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

// ErrInvalidCursor diz que o cursor não é o id de uma transação do histórico pedido.
var ErrInvalidCursor = errors.New("cursor do histórico desconhecido")

// HistoryFilter recorta o histórico; o valor zero não filtra.
type HistoryFilter struct {
	Kind   domain.TxKind
	UserID string // a pessoa da transação (domain.HistoryItem.PersonID)
}

// HistoryLine é uma linha do histórico com o lançamento a que ela pertence.
type HistoryLine struct {
	domain.HistoryItem
	Name        string
	Installment *domain.Installment
	CategoryID  string
	Deleted     bool // o lançamento foi excluído
	// FromLeftovers: a transação é de um saque sem devolução (feature 20),
	// mesmo excluído
	FromLeftovers bool
}

// HistoryPage é uma página do histórico (feature 18), com a vista atual dos
// lançamentos não excluídos da página, para a tela abrir o Detalhe ou o
// Editar saque sem outra leitura.
type HistoryPage struct {
	Items       []HistoryLine
	Expenses    map[string]domain.ExpenseView
	Withdrawals map[string]domain.WithdrawalView
	NextCursor  string // id do último item; "" quando não há mais
}

// History devolve a página depois do cursor (o id do último item da página
// anterior; "" é o começo). O cursor é um id, não uma posição: transação nova
// no topo não repete nem pula linha na página seguinte.
func (s *Service) History(ctx context.Context, f HistoryFilter, cursor string, limit int) (HistoryPage, error) {
	if f.UserID != "" && !slices.Contains(s.opt.Users, f.UserID) {
		return HistoryPage{}, fmt.Errorf("histórico de %s: %w", f.UserID, ErrInvalidUser)
	}
	st, err := s.load(ctx)
	if err != nil {
		return HistoryPage{}, err
	}
	expenses := make(map[string]domain.Entry, len(st.expenses))
	for _, e := range st.expenses {
		expenses[e.ID] = e
	}
	withdrawals := make(map[string]domain.Withdrawal, len(st.withdrawals))
	for _, w := range st.withdrawals {
		withdrawals[w.ID] = w
	}

	var all []domain.HistoryItem
	for _, it := range domain.History(st.txs, func(id string) string { return expenses[id].ResponsibleUserID }) {
		if (f.Kind == "" || it.Kind == f.Kind) && (f.UserID == "" || it.PersonID == f.UserID) {
			all = append(all, it)
		}
	}
	start := 0
	if cursor != "" {
		i := slices.IndexFunc(all, func(it domain.HistoryItem) bool { return it.ID == cursor })
		if i < 0 {
			return HistoryPage{}, ErrInvalidCursor
		}
		start = i + 1
	}
	end := min(start+limit, len(all))

	page := HistoryPage{Items: []HistoryLine{}, Expenses: map[string]domain.ExpenseView{}, Withdrawals: map[string]domain.WithdrawalView{}}
	for _, it := range all[start:end] {
		line := HistoryLine{HistoryItem: it}
		switch {
		case it.ExpenseID != "":
			e, ok := expenses[it.ExpenseID]
			line.Name, line.Installment, line.CategoryID, line.Deleted = e.Name, e.Installment, e.CategoryID, !ok || e.Deleted
			if !line.Deleted {
				page.Expenses[e.ID] = domain.ViewExpense(e, st.ledger, st.today)
			}
		case it.WithdrawalID != "":
			w, ok := withdrawals[it.WithdrawalID]
			line.Name, line.CategoryID, line.Deleted, line.FromLeftovers = w.Name, w.CategoryID, !ok || w.Deleted, w.FromLeftovers
			if !line.Deleted {
				page.Withdrawals[w.ID] = domain.ViewWithdrawal(w, st.ledger)
			}
		}
		page.Items = append(page.Items, line)
	}
	if end < len(all) {
		page.NextCursor = all[end-1].ID
	}
	return page, nil
}

// commit carimba a hora da escrita em todas as transações (a mesma para a
// escrita inteira: feature 18) e grava. Toda escrita do ledger passa aqui.
func (s *Service) commit(ctx context.Context, c store.Change) error {
	now := s.opt.Now().UTC()
	for i := range c.Transactions {
		c.Transactions[i].CreatedAt = now
	}
	return s.store.Commit(ctx, c)
}

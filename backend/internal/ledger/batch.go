package ledger

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

// MaxBatch é o máximo de contas num lote (feature 25). A TransactWriteItems
// aceita 100 itens, e uma conta usa até 3: a ocorrência gravada, a transação
// e o modelo travado da fixa; mais o saldo (ADR 0008).
const MaxBatch = 30

// ErrInvalidBatch indica um lote vazio, acima de MaxBatch ou com a mesma conta
// duas vezes.
var ErrInvalidBatch = errors.New("lote vazio, grande demais ou com conta repetida")

// BatchItem é uma conta do lote, com o valor que a pessoa confirmou.
type BatchItem struct {
	ID     string
	Amount int64
}

func checkBatch(items []BatchItem) error {
	if len(items) == 0 || len(items) > MaxBatch {
		return fmt.Errorf("%w: %d contas", ErrInvalidBatch, len(items))
	}
	return nil
}

func idsOf(items []BatchItem) string {
	ids := make([]string, len(items))
	for i, it := range items {
		ids[i] = it.ID
	}
	return strings.Join(ids, ", ")
}

// ReserveMany separa várias despesas de uma vez, todas por quem separou, numa
// escrita só: uma recusada recusa o lote (ADR 0008). Devolve quantas foram.
func (s *Service) ReserveMany(ctx context.Context, userID string, items []BatchItem) (int, error) {
	if !slices.Contains(s.opt.Users, userID) {
		return 0, fmt.Errorf("separar em lote: %w", ErrInvalidUser)
	}
	if err := checkBatch(items); err != nil {
		return 0, fmt.Errorf("separar em lote: %w", err)
	}
	views, err := s.actMany(ctx, items, func(v domain.ExpenseView, amount int64, today domain.Date) (domain.Transaction, error) {
		return domain.Reserve(v, userID, amount, today, s.opt.NewID)
	})
	return len(views), err
}

// PayMany paga várias despesas separadas numa escrita só, tudo ou nada.
func (s *Service) PayMany(ctx context.Context, items []BatchItem) (int, error) {
	if err := checkBatch(items); err != nil {
		return 0, fmt.Errorf("pagar em lote: %w", err)
	}
	views, err := s.actMany(ctx, items, func(v domain.ExpenseView, amount int64, today domain.Date) (domain.Transaction, error) {
		return domain.Pay(v, amount, today, s.opt.NewID)
	})
	return len(views), err
}

// RepayMany restitui vários saques numa escrita só, tudo ou nada. Só os de
// quem está logado: um da outra pessoa recusa o lote.
func (s *Service) RepayMany(ctx context.Context, userID string, items []BatchItem) (int, error) {
	if err := checkBatch(items); err != nil {
		return 0, fmt.Errorf("restituir em lote: %w", err)
	}
	st, err := s.load(ctx)
	if err != nil {
		return 0, fmt.Errorf("restituir em lote: %w", err)
	}
	var c store.Change
	seen := map[string]bool{}
	for _, it := range items {
		if seen[it.ID] {
			return 0, fmt.Errorf("saque %s: %w", it.ID, ErrInvalidBatch)
		}
		seen[it.ID] = true
		v, err := st.withdrawal(userID, it.ID)
		if err != nil {
			return 0, fmt.Errorf("saque %s: %w", it.ID, err)
		}
		tx, err := domain.Repay(v, it.Amount, st.today)
		if err != nil {
			return 0, fmt.Errorf("saque %s: %w", it.ID, err)
		}
		c.Withdrawals = append(c.Withdrawals, store.WithdrawalWrite{Withdrawal: v.Withdrawal, Version: st.wdVersions[it.ID]})
		c.Transactions = append(c.Transactions, tx)
	}
	if err := s.commit(ctx, c); err != nil {
		return 0, fmt.Errorf("saques %s: %w", idsOf(items), err)
	}
	return len(items), nil
}

// actMany acha cada despesa, aplica a ação do domínio e grava tudo num Commit
// só: as despesas (com a versão lida, ou criadas se forem a materialização),
// os modelos das fantasmas travados, as transações e o saldo. Qualquer recusa
// volta antes de gravar. A ação de uma conta só é o lote de uma (act).
func (s *Service) actMany(ctx context.Context, items []BatchItem, do func(domain.ExpenseView, int64, domain.Date) (domain.Transaction, error)) ([]domain.ExpenseView, error) {
	st, err := s.load(ctx)
	if err != nil {
		return nil, fmt.Errorf("despesa %s: %w", idsOf(items), err)
	}
	var c store.Change
	seen := map[string]bool{}
	for _, it := range items {
		entry, version, err := st.find(store.KindExpense, it.ID)
		if err != nil {
			return nil, fmt.Errorf("despesa %s: %w", it.ID, err)
		}
		st.lockTemplate(store.KindExpense, &c, entry)
		if entry.IsGhost() {
			entry = domain.Materialize(entry)
		}
		// pelo ID achado: a fantasma e a ocorrência já gravada são a mesma conta
		if seen[entry.ID] {
			return nil, fmt.Errorf("despesa %s: %w", it.ID, ErrInvalidBatch)
		}
		seen[entry.ID] = true
		tx, err := do(domain.ViewExpense(entry, st.ledger, st.today), it.Amount, st.today)
		if err != nil {
			return nil, fmt.Errorf("despesa %s: %w", it.ID, err)
		}
		c.Entries = append(c.Entries, store.EntryWrite{Kind: store.KindExpense, Entry: entry, Version: version})
		c.Transactions = append(c.Transactions, tx)
	}
	if err := s.commit(ctx, c); err != nil {
		return nil, fmt.Errorf("despesa %s: %w", idsOf(items), err)
	}
	after := domain.NewLedger(slices.Concat(st.txs, c.Transactions))
	views := make([]domain.ExpenseView, 0, len(c.Entries))
	for _, w := range c.Entries {
		views = append(views, domain.ViewExpense(w.Entry, after, st.today))
	}
	return views, nil
}

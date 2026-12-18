package ledger

import (
	"context"
	"errors"
	"fmt"
	"slices"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

// ErrNotResponsible diz que só o responsável restitui, edita, exclui e desfaz um
// saque. O da outra pessoa é só leitura, e a API recusa.
var ErrNotResponsible = errors.New("só o responsável mexe no saque")

// CreateWithdrawal lança um saque: o saque, a transação dele (−valor) e o
// saldo num Commit só, com a categoria travada como nos outros lançamentos.
func (s *Service) CreateWithdrawal(ctx context.Context, in domain.NewWithdrawal) (domain.WithdrawalView, error) {
	w, tx, err := domain.PlanWithdrawal(in, s.opt.NewID)
	if err != nil {
		return domain.WithdrawalView{}, fmt.Errorf("novo saque: %w", err)
	}
	if !slices.Contains(s.opt.Users, in.ResponsibleUserID) {
		return domain.WithdrawalView{}, fmt.Errorf("novo saque: %w", ErrInvalidResponsible)
	}
	cat, err := s.liveCategory(ctx, in.CategoryID)
	if err != nil {
		return domain.WithdrawalView{}, fmt.Errorf("novo saque: %w", err)
	}
	c := store.Change{
		Categories:   []store.CategoryWrite{{Category: cat.Value, Version: cat.Version}},
		Withdrawals:  []store.WithdrawalWrite{{Withdrawal: w}},
		Transactions: []domain.Transaction{tx},
	}
	if err := s.store.Commit(ctx, c); err != nil {
		return domain.WithdrawalView{}, fmt.Errorf("novo saque: %w", err)
	}
	return domain.ViewWithdrawal(w, domain.NewLedger([]domain.Transaction{tx})), nil
}

// Repay restitui parte ou todo o saque. O ID da restituição é determinístico
// (rep#<saque>#<n>): duas restituições simultâneas conflitam.
func (s *Service) Repay(ctx context.Context, userID, id string, amount int64) (domain.WithdrawalView, error) {
	return s.withdrawalAct(ctx, userID, id, func(v domain.WithdrawalView, today domain.Date) (withdrawalPlan, error) {
		tx, err := domain.Repay(v, amount, today)
		return withdrawalPlan{w: v.Withdrawal, txs: []domain.Transaction{tx}}, err
	})
}

// UndoRepayment estorna a restituição ativa mais recente.
func (s *Service) UndoRepayment(ctx context.Context, userID, id string) (domain.WithdrawalView, error) {
	return s.withdrawalAct(ctx, userID, id, func(v domain.WithdrawalView, today domain.Date) (withdrawalPlan, error) {
		tx, err := domain.UndoRepayment(v, today)
		return withdrawalPlan{w: v.Withdrawal, txs: []domain.Transaction{tx}}, err
	})
}

// EditWithdrawal edita o saque (o responsável não muda). Mudar o valor
// estorna a transação do saque e lança outra: o saldo anda a diferença. A
// categoria vai travada, como ao lançar.
func (s *Service) EditWithdrawal(ctx context.Context, userID, id string, in domain.WithdrawalEdit) (domain.WithdrawalView, error) {
	return s.withdrawalAct(ctx, userID, id, func(v domain.WithdrawalView, today domain.Date) (withdrawalPlan, error) {
		w, txs, err := domain.PlanEditWithdrawal(v, in, today, s.opt.NewID)
		if err != nil {
			return withdrawalPlan{}, err
		}
		cat, err := s.liveCategory(ctx, in.CategoryID)
		if err != nil {
			return withdrawalPlan{}, err
		}
		return withdrawalPlan{w: w, txs: txs, cat: &store.CategoryWrite{Category: cat.Value, Version: cat.Version}}, nil
	})
}

// DeleteWithdrawal marca o saque excluído e estorna a transação dele e as
// restituições ativas: o saldo sobe o que faltava.
func (s *Service) DeleteWithdrawal(ctx context.Context, userID, id string) error {
	_, err := s.withdrawalAct(ctx, userID, id, func(v domain.WithdrawalView, today domain.Date) (withdrawalPlan, error) {
		w, txs := domain.PlanDeleteWithdrawal(v, today)
		return withdrawalPlan{w: w, txs: txs}, nil
	})
	return err
}

// withdrawalPlan é o que uma ação grava: o saque, as transações e, ao editar,
// a categoria travada.
type withdrawalPlan struct {
	w   domain.Withdrawal
	txs []domain.Transaction
	cat *store.CategoryWrite
}

// withdrawalAct acha o saque (não excluído), confere o responsável, aplica a
// ação e grava o saque com a versão lida junto com as transações e o saldo.
func (s *Service) withdrawalAct(ctx context.Context, userID, id string, do func(domain.WithdrawalView, domain.Date) (withdrawalPlan, error)) (domain.WithdrawalView, error) {
	st, err := s.load(ctx)
	if err != nil {
		return domain.WithdrawalView{}, fmt.Errorf("saque %s: %w", id, err)
	}
	i := slices.IndexFunc(st.withdrawals, func(w domain.Withdrawal) bool { return w.ID == id && !w.Deleted })
	if i < 0 {
		return domain.WithdrawalView{}, fmt.Errorf("saque %s: %w", id, ErrNotFound)
	}
	v := domain.ViewWithdrawal(st.withdrawals[i], st.ledger)
	if v.ResponsibleUserID != userID {
		return domain.WithdrawalView{}, fmt.Errorf("saque %s: %w", id, ErrNotResponsible)
	}
	p, err := do(v, st.today)
	if err != nil {
		return domain.WithdrawalView{}, fmt.Errorf("saque %s: %w", id, err)
	}
	c := store.Change{
		Withdrawals:  []store.WithdrawalWrite{{Withdrawal: p.w, Version: st.wdVersions[id]}},
		Transactions: p.txs,
	}
	if p.cat != nil {
		c.Categories = []store.CategoryWrite{*p.cat}
	}
	if err := s.store.Commit(ctx, c); err != nil {
		return domain.WithdrawalView{}, fmt.Errorf("saque %s: %w", id, err)
	}
	return domain.ViewWithdrawal(p.w, domain.NewLedger(append(st.txs, p.txs...))), nil
}

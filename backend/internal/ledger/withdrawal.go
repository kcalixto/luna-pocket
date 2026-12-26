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
	// o sem devolução (feature 20) vai até as sobras: lê o saldo ANTES de
	// carregar, calcula o limite e só grava se o saldo ainda for o lido
	// (ADR 0007). O normal não lê nada a mais.
	var available int64
	var expect *int64
	if in.FromLeftovers {
		b, st, err := s.balanceThenLoad(ctx)
		if err != nil {
			return domain.WithdrawalView{}, fmt.Errorf("novo saque: %w", err)
		}
		available, expect = st.leftovers(), &b
	}
	w, tx, err := domain.PlanWithdrawal(in, available, s.opt.NewID)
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
		Categories:    []store.CategoryWrite{{Category: cat.Value, Version: cat.Version}},
		Withdrawals:   []store.WithdrawalWrite{{Withdrawal: w}},
		Transactions:  []domain.Transaction{tx},
		ExpectBalance: expect,
	}
	if err := s.commit(ctx, c); err != nil {
		return domain.WithdrawalView{}, fmt.Errorf("novo saque: %w", err)
	}
	return domain.ViewWithdrawal(w, domain.NewLedger([]domain.Transaction{tx})), nil
}

// Repay restitui parte ou todo o saque. O ID da restituição é determinístico
// (rep#<saque>#<n>): duas restituições simultâneas conflitam.
func (s *Service) Repay(ctx context.Context, userID, id string, amount int64) (domain.WithdrawalView, error) {
	return s.withdrawalAct(ctx, userID, id, func(v domain.WithdrawalView, today domain.Date, _ int64) (withdrawalPlan, error) {
		tx, err := domain.Repay(v, amount, today)
		return withdrawalPlan{w: v.Withdrawal, txs: []domain.Transaction{tx}}, err
	})
}

// UndoRepayment estorna a restituição ativa mais recente.
func (s *Service) UndoRepayment(ctx context.Context, userID, id string) (domain.WithdrawalView, error) {
	return s.withdrawalAct(ctx, userID, id, func(v domain.WithdrawalView, today domain.Date, _ int64) (withdrawalPlan, error) {
		tx, err := domain.UndoRepayment(v, today)
		return withdrawalPlan{w: v.Withdrawal, txs: []domain.Transaction{tx}}, err
	})
}

// EditWithdrawal edita o saque (o responsável não muda). Mudar o valor
// estorna a transação do saque e lança outra: o saldo anda a diferença. A
// categoria vai travada, como ao lançar.
func (s *Service) EditWithdrawal(ctx context.Context, userID, id string, in domain.WithdrawalEdit) (domain.WithdrawalView, error) {
	return s.withdrawalAct(ctx, userID, id, func(v domain.WithdrawalView, today domain.Date, available int64) (withdrawalPlan, error) {
		w, txs, err := domain.PlanEditWithdrawal(v, in, available, today, s.opt.NewID)
		if err != nil {
			return withdrawalPlan{}, err
		}
		cat, err := s.liveCategory(ctx, in.CategoryID)
		if err != nil {
			return withdrawalPlan{}, err
		}
		// mudar o valor do sem devolução mexe nas sobras: grava só se o saldo
		// ainda for o lido (ADR 0007)
		// só aumentar tira das sobras; diminuir devolve e não precisa da condição
		guard := v.FromLeftovers && w.Amount > v.Amount
		return withdrawalPlan{w: w, txs: txs, cat: &store.CategoryWrite{Category: cat.Value, Version: cat.Version}, guard: guard}, nil
	})
}

// DeleteWithdrawal marca o saque excluído e estorna a transação dele e as
// restituições ativas: o saldo sobe o que faltava.
func (s *Service) DeleteWithdrawal(ctx context.Context, userID, id string) error {
	_, err := s.withdrawalAct(ctx, userID, id, func(v domain.WithdrawalView, today domain.Date, _ int64) (withdrawalPlan, error) {
		w, txs := domain.PlanDeleteWithdrawal(v, today)
		return withdrawalPlan{w: w, txs: txs}, nil
	})
	return err
}

// withdrawalPlan é o que uma ação grava: o saque, as transações e, ao editar,
// a categoria travada. guard põe o saldo lido na condição (feature 20).
type withdrawalPlan struct {
	w     domain.Withdrawal
	txs   []domain.Transaction
	cat   *store.CategoryWrite
	guard bool
}

// withdrawalAct acha o saque (não excluído), confere o responsável, aplica a
// ação e grava o saque com a versão lida junto com as transações e o saldo.
// A ação recebe as sobras disponíveis (o limite de editar um sem devolução);
// o saldo é lido antes de carregar, para a condição.
func (s *Service) withdrawalAct(ctx context.Context, userID, id string, do func(domain.WithdrawalView, domain.Date, int64) (withdrawalPlan, error)) (domain.WithdrawalView, error) {
	balance, st, err := s.balanceThenLoad(ctx)
	if err != nil {
		return domain.WithdrawalView{}, fmt.Errorf("saque %s: %w", id, err)
	}
	v, err := st.withdrawal(userID, id)
	if err != nil {
		return domain.WithdrawalView{}, fmt.Errorf("saque %s: %w", id, err)
	}
	p, err := do(v, st.today, st.leftovers())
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
	if p.guard {
		c.ExpectBalance = &balance
	}
	if err := s.commit(ctx, c); err != nil {
		return domain.WithdrawalView{}, fmt.Errorf("saque %s: %w", id, err)
	}
	return domain.ViewWithdrawal(p.w, domain.NewLedger(append(st.txs, p.txs...))), nil
}

// withdrawal acha o saque (não excluído) e confere que é de quem está logado.
func (st *state) withdrawal(userID, id string) (domain.WithdrawalView, error) {
	i := slices.IndexFunc(st.withdrawals, func(w domain.Withdrawal) bool { return w.ID == id && !w.Deleted })
	if i < 0 {
		return domain.WithdrawalView{}, ErrNotFound
	}
	v := domain.ViewWithdrawal(st.withdrawals[i], st.ledger)
	if v.ResponsibleUserID != userID {
		return domain.WithdrawalView{}, ErrNotResponsible
	}
	return v, nil
}

// balanceThenLoad lê o saldo materializado e depois carrega tudo. Nessa
// ordem: se nenhum movimento de dinheiro acontecer até a gravação, o saldo
// continua o lido e o que foi carregado está completo; se acontecer, a
// condição do saldo (ExpectBalance) derruba a gravação (ADR 0007).
func (s *Service) balanceThenLoad(ctx context.Context) (int64, *state, error) {
	b, err := s.store.Balance(ctx)
	if err != nil {
		return 0, nil, err
	}
	st, err := s.load(ctx)
	if err != nil {
		return 0, nil, err
	}
	return b, st, nil
}

// Leftovers são as sobras disponíveis para um saque sem devolução: a linha
// "Sobras de contas pagas" da Gestão (feature 20). Pode ser ≤ 0.
func (s *Service) Leftovers(ctx context.Context) (int64, error) {
	st, err := s.load(ctx)
	if err != nil {
		return 0, fmt.Errorf("sobras: %w", err)
	}
	return st.leftovers(), nil
}

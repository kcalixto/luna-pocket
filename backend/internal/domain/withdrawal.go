package domain

// WithdrawalView é o saque com o que já voltou e o que falta.
type WithdrawalView struct {
	Withdrawal
	Repaid    int64
	Remaining int64
	Pending   bool // falta > 0. Saque nunca atrasa.
}

// ViewWithdrawal soma as restituições ativas do saque.
func ViewWithdrawal(w Withdrawal, l Ledger) WithdrawalView {
	v := WithdrawalView{Withdrawal: w}
	for _, tx := range l.activeWhere(func(tx Transaction) bool { return tx.WithdrawalID == w.ID }) {
		if tx.Kind == KindRepayment {
			v.Repaid += tx.Delta
		}
	}
	v.Remaining = w.Amount - v.Repaid
	v.Pending = v.Remaining > 0
	return v
}

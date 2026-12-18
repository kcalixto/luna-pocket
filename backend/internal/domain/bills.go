package domain

import "sort"

// Bill é uma linha da lista "Contas a pagar" da Home: uma despesa ou um saque.
type Bill struct {
	Expense    *ExpenseView
	Withdrawal *WithdrawalView
	Overdue    bool
}

// AllUsers no lugar do id de uma pessoa: as contas dos dois (a Gestão, 13).
const AllUsers = "all"

// BillsToPay monta a lista "Contas a pagar" da pessoa no mês:
//   - despesas não pagas em que ela é a pessoa efetiva, atrasadas primeiro e
//     depois por vencimento;
//   - em seguida, os saques pendentes dela, por data.
//
// No mês atual também entram as despesas atrasadas e os saques pendentes de
// meses anteriores (decisão D3). Quem chama passa as despesas de todos os
// meses que podem ter atrasadas, não só as do mês. Com AllUsers, a mesma
// regra sem o filtro de pessoa (as despesas dos dois numa ordem só).
func BillsToPay(userID string, month Month, today Date, expenses []ExpenseView, withdrawals []WithdrawalView) []Bill {
	current := month.Equal(today.Month())

	var exp []Bill
	for i := range expenses {
		v := expenses[i]
		if v.Status == StatusPaid || (userID != AllUsers && v.EffectiveUserID != userID) {
			continue
		}
		m := v.Date.Month()
		if m.Equal(month) || (current && m.Before(month)) {
			exp = append(exp, Bill{Expense: &v, Overdue: v.Overdue})
		}
	}
	sort.SliceStable(exp, func(i, j int) bool {
		if exp[i].Overdue != exp[j].Overdue {
			return exp[i].Overdue
		}
		return exp[i].Expense.Date.Before(exp[j].Expense.Date)
	})

	var wd []Bill
	for i := range withdrawals {
		w := withdrawals[i]
		if (userID != AllUsers && w.ResponsibleUserID != userID) || !w.Pending {
			continue
		}
		m := w.Date.Month()
		if m.Equal(month) || (current && m.Before(month)) {
			wd = append(wd, Bill{Withdrawal: &w})
		}
	}
	sort.SliceStable(wd, func(i, j int) bool { return wd[i].Withdrawal.Date.Before(wd[j].Withdrawal.Date) })

	return append(exp, wd...)
}

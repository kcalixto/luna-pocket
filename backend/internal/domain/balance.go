package domain

// Balance é o dinheiro RESERVADO na conta conjunta, acumulado desde o início:
// Σ separações − Σ pagamentos − Σ saques + Σ restituições. Receitas não entram.
// Estornos anulam a original. Pode ficar negativo.
func Balance(l Ledger) int64 {
	var total int64
	for _, tx := range l.txs {
		total += tx.Delta
	}
	return total
}

// BalanceAt é o saldo até a data (inclusiva). Serve para ver o saldo no fim
// de um mês passado (alternativa da decisão D1).
func BalanceAt(l Ledger, cutoff Date) int64 {
	var total int64
	for _, tx := range l.txs {
		if !tx.Date.After(cutoff) {
			total += tx.Delta
		}
	}
	return total
}

// BalanceComposition são as três parcelas mostradas sob o saldo na Gestão.
type BalanceComposition struct {
	ReservedAwaiting   int64 // separado aguardando pagamento
	WithdrawalsToRepay int64 // saques a restituir
	PaidLeftovers      int64 // sobras de contas pagas: Σ (separado − pago)
}

// Total soma as parcelas: é igual ao Balance.
func (c BalanceComposition) Total() int64 {
	return c.ReservedAwaiting - c.WithdrawalsToRepay + c.PaidLeftovers
}

// Composition calcula as parcelas a partir de TODAS as despesas registradas e
// saques (não só as do mês). Despesas excluídas não devem entrar.
func Composition(expenses []ExpenseView, withdrawals []WithdrawalView) BalanceComposition {
	var c BalanceComposition
	for _, v := range expenses {
		switch v.Status {
		case StatusReserved:
			c.ReservedAwaiting += v.Reservation.Amount
		case StatusPaid:
			if v.Reservation != nil {
				c.PaidLeftovers += v.Reservation.Amount - v.Payment.Amount
			}
		}
	}
	for _, w := range withdrawals {
		c.WithdrawalsToRepay += w.Remaining
	}
	return c
}

// ReservedByUser é o separado aguardando pagamento por pessoa efetiva.
func ReservedByUser(userIDs []string, expenses []ExpenseView) map[string]int64 {
	out := make(map[string]int64, len(userIDs))
	for _, id := range userIDs {
		out[id] = 0
	}
	for _, v := range expenses {
		if v.Status == StatusReserved {
			out[v.EffectiveUserID] += v.Reservation.Amount
		}
	}
	return out
}

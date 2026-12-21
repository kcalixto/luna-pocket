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
	WithdrawalsToRepay int64 // saques a restituir (o sem devolução não tem)
	// PaidLeftovers são as sobras de contas pagas, Σ (separado − pago), menos
	// os saques sem devolução ativos (feature 20): é o limite do próximo.
	PaidLeftovers int64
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
		if w.FromLeftovers {
			c.PaidLeftovers -= w.TxAmount // a transação ativa: 0 se excluído
			continue
		}
		c.WithdrawalsToRepay += w.Remaining
	}
	return c
}

// AvailableLeftovers são as sobras que um saque sem devolução pode levar:
// a linha "Sobras de contas pagas". Pode ser ≤ 0.
func AvailableLeftovers(expenses []ExpenseView, withdrawals []WithdrawalView) int64 {
	return Composition(expenses, withdrawals).PaidLeftovers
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

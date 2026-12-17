package domain

// IDFunc gera o ID de uma transação nova. É injetado (uuid em produção,
// sequência nos testes).
type IDFunc func() string

// As ações validam a regra e DEVOLVEM transações novas. Não alteram nada:
// quem chama grava a transação e atualiza o saldo na mesma TransactWriteItems.

// Reserve separa o dinheiro de uma despesa pendente. O valor sugerido é o da
// despesa, mas é editável. A despesa passa a contar para quem separou.
func Reserve(v ExpenseView, userID string, amount int64, date Date, newID IDFunc) (Transaction, error) {
	if v.IsGhost() {
		return Transaction{}, ErrGhostNotMaterialized
	}
	if v.Status != StatusPending {
		return Transaction{}, ErrNotPending
	}
	if amount <= 0 || amount > MaxAmount {
		return Transaction{}, ErrInvalidAmount
	}
	return Transaction{ID: newID(), Kind: KindReservation, Delta: amount, Date: date, UserID: userID, ExpenseID: v.ID}, nil
}

// Pay paga uma despesa separada. Pode ser mais que o separado: o saldo fica
// com o resíduo (negativo, se for o caso). Não guarda quem pagou.
func Pay(v ExpenseView, amount int64, date Date, newID IDFunc) (Transaction, error) {
	if v.Status != StatusReserved {
		return Transaction{}, ErrNotReserved
	}
	if amount <= 0 || amount > MaxAmount {
		return Transaction{}, ErrInvalidAmount
	}
	return Transaction{ID: newID(), Kind: KindPayment, Delta: -amount, Date: date, ExpenseID: v.ID}, nil
}

// Undo volta um passo: paga → separada → pendente, por estorno.
func Undo(v ExpenseView, date Date, newID IDFunc) (Transaction, error) {
	switch v.Status {
	case StatusPaid:
		return reversal(v.ID, v.Payment.TxID, v.Payment.Amount, date, newID), nil
	case StatusReserved:
		return reversal(v.ID, v.Reservation.TxID, -v.Reservation.Amount, date, newID), nil
	default:
		return Transaction{}, ErrNothingToUndo
	}
}

// DeleteExpense estorna tudo o que a despesa movimentou. Excluir separada ou
// paga é permitido (desistir de uma compra): o saldo se ajusta.
func DeleteExpense(v ExpenseView, date Date, newID IDFunc) []Transaction {
	var out []Transaction
	if v.Payment != nil {
		out = append(out, reversal(v.ID, v.Payment.TxID, v.Payment.Amount, date, newID))
	}
	if v.Reservation != nil {
		out = append(out, reversal(v.ID, v.Reservation.TxID, -v.Reservation.Amount, date, newID))
	}
	return out
}

// Withdraw registra o movimento de um saque novo.
func Withdraw(w Withdrawal, newID IDFunc) (Transaction, error) {
	if w.Amount <= 0 {
		return Transaction{}, ErrInvalidAmount
	}
	return Transaction{
		ID: newID(), Kind: KindWithdrawal, Delta: -w.Amount, Date: w.Date, UserID: w.ResponsibleUserID, WithdrawalID: w.ID,
	}, nil
}

// Repay restitui parte ou todo o saque. Nunca acima do que falta. Quem pode
// restituir (só o responsável) é conferido na API, que conhece a sessão.
func Repay(w WithdrawalView, amount int64, date Date, newID IDFunc) (Transaction, error) {
	if amount <= 0 {
		return Transaction{}, ErrInvalidAmount
	}
	if amount > w.Remaining {
		return Transaction{}, ErrExceedsRemaining
	}
	return Transaction{
		ID: newID(), Kind: KindRepayment, Delta: amount, Date: date, UserID: w.ResponsibleUserID, WithdrawalID: w.ID,
	}, nil
}

// reversal anula a transação original somando o oposto (delta já com o sinal
// do estorno).
func reversal(expenseID, originalID string, delta int64, date Date, newID IDFunc) Transaction {
	return Transaction{ID: newID(), Kind: KindReversal, Delta: delta, Date: date, ExpenseID: expenseID, ReversesID: originalID}
}

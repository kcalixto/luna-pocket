package domain

// Status é o estado derivado de uma despesa. Nunca é gravado.
type Status string

// Estados, do menos ao mais avançado. "Atrasada" NÃO é estado: é aviso.
const (
	StatusPending  Status = "pending"  // "Pendente": ninguém separou
	StatusReserved Status = "reserved" // "Pagamento pendente": separada
	StatusPaid     Status = "paid"     // "Paga"
)

// Movement é uma separação ou um pagamento ativo da despesa.
type Movement struct {
	TxID   string
	UserID string // só na separação: quem separou
	Amount int64  // positivo
	Date   Date
}

// ExpenseView é a despesa como a API entrega: cada uma aparece uma vez, com o
// estado mais avançado e os valores certos (a "função de listagem" do luna.md).
type ExpenseView struct {
	Entry
	Status          Status
	Overdue         bool   // não paga com vencimento antes de hoje
	EffectiveUserID string // quem separou; senão o responsável
	EffectiveAmount int64  // pago, senão separado, senão o previsto
	Reservation     *Movement
	Payment         *Movement
}

// ViewExpense reduz as transações ativas da despesa ao estado mais avançado.
func ViewExpense(e Entry, l Ledger, today Date) ExpenseView {
	v := ExpenseView{Entry: e, Status: StatusPending, EffectiveUserID: e.ResponsibleUserID, EffectiveAmount: e.Amount}

	for _, tx := range l.activeWhere(func(tx Transaction) bool { return tx.ExpenseID == e.ID }) {
		switch tx.Kind {
		case KindReservation:
			v.Reservation = &Movement{TxID: tx.ID, UserID: tx.UserID, Amount: tx.Delta, Date: tx.Date}
		case KindPayment:
			v.Payment = &Movement{TxID: tx.ID, Amount: -tx.Delta, Date: tx.Date}
		}
	}

	if v.Reservation != nil {
		v.Status = StatusReserved
		v.EffectiveUserID = v.Reservation.UserID
		v.EffectiveAmount = v.Reservation.Amount
	}
	if v.Payment != nil {
		v.Status = StatusPaid
		v.EffectiveAmount = v.Payment.Amount
	}
	v.Overdue = v.Status != StatusPaid && e.Date.Before(today)
	return v
}

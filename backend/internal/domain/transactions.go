package domain

// TxKind é o tipo de movimento de dinheiro.
type TxKind string

// Tipos de transação. Cada uma é imutável: desfazer e excluir lançam um
// estorno (KindReversal) que aponta para a original.
const (
	KindReservation TxKind = "reservation" // separar: +
	KindPayment     TxKind = "payment"     // pagar: −
	KindWithdrawal  TxKind = "withdrawal"  // sacar: −
	KindRepayment   TxKind = "repayment"   // restituir: +
	KindReversal    TxKind = "reversal"    // estorno: −(original)
)

// Transaction é um movimento de dinheiro. Delta já carrega o sinal: o saldo é
// a soma dos Delta, e um estorno anula a original somando o oposto.
type Transaction struct {
	ID           string
	Kind         TxKind
	Delta        int64
	Date         Date
	UserID       string // separação: quem separou; saque e restituição: o responsável
	ExpenseID    string
	WithdrawalID string
	ReversesID   string // só no estorno
}

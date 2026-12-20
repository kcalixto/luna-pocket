package domain

import "time"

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
	// CreatedAt é o instante da escrita (feature 18), o mesmo para todas as
	// transações de uma escrita; carimbado pelo ledger, que tem o relógio.
	// Zero nas transações anteriores à feature e nas do seed.
	CreatedAt time.Time
}

// Ledger indexa as transações para responder o que está ativo.
type Ledger struct {
	txs      []Transaction
	reversed map[string]bool
}

// NewLedger monta o índice. A ordem das transações é preservada.
func NewLedger(txs []Transaction) Ledger {
	reversed := make(map[string]bool)
	for _, tx := range txs {
		if tx.Kind == KindReversal {
			reversed[tx.ReversesID] = true
		}
	}
	return Ledger{txs: txs, reversed: reversed}
}

// Active diz se a transação conta: não é estorno e não foi estornada.
func (l Ledger) Active(tx Transaction) bool {
	return tx.Kind != KindReversal && !l.reversed[tx.ID]
}

func (l Ledger) activeWhere(match func(Transaction) bool) []Transaction {
	var out []Transaction
	for _, tx := range l.txs {
		if match(tx) && l.Active(tx) {
			out = append(out, tx)
		}
	}
	return out
}

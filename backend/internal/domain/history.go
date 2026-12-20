package domain

import "slices"

// HistoryItem é uma linha do histórico (feature 18): a transação com o que
// só se sabe olhando as outras.
type HistoryItem struct {
	Transaction
	// PersonID é a pessoa da transação: na separação, quem separou; no
	// pagamento, quem tinha separado (o pagamento não guarda quem pagou); no
	// saque e na restituição, o responsável; no estorno, a pessoa da original.
	PersonID string
	// ReversesKind é o tipo da transação estornada (só no estorno).
	ReversesKind TxKind
	// Reversed diz que a transação foi estornada.
	Reversed bool
}

// rank é a ordem natural dentro do mesmo instante (ou do mesmo dia nas
// transações sem hora): a que vem depois numa sequência real fica acima.
var rank = map[TxKind]int{KindWithdrawal: 0, KindReservation: 1, KindPayment: 2, KindRepayment: 3, KindReversal: 4}

// Newer diz se a vem antes de b no histórico (mais recente primeiro): data,
// depois a hora da escrita (a sem hora é anterior à feature, então é mais
// antiga), depois a ordem natural e, no empate, o id (a ordem não muda entre
// leituras).
func Newer(a, b Transaction) bool {
	if c := a.Date.Compare(b.Date); c != 0 {
		return c > 0
	}
	if !a.CreatedAt.Equal(b.CreatedAt) {
		return a.CreatedAt.After(b.CreatedAt)
	}
	if ra, rb := rank[a.Kind], rank[b.Kind]; ra != rb {
		return ra > rb
	}
	return a.ID < b.ID
}

// History ordena todas as transações para o histórico e resolve a pessoa e
// os estornos. responsible dá o responsável da despesa, para o pagamento sem
// separação antes dele.
func History(txs []Transaction, responsible func(expenseID string) string) []HistoryItem {
	sorted := slices.Clone(txs)
	slices.SortFunc(sorted, func(a, b Transaction) int {
		switch {
		case Newer(a, b):
			return -1
		case Newer(b, a):
			return 1
		}
		return 0
	})
	byID := make(map[string]int, len(sorted))
	reversed := map[string]bool{}
	for i, tx := range sorted {
		byID[tx.ID] = i
		if tx.Kind == KindReversal {
			reversed[tx.ReversesID] = true
		}
	}

	persons := make([]string, len(sorted))
	var person func(i int) string
	person = func(i int) string {
		if persons[i] != "" {
			return persons[i]
		}
		tx := sorted[i]
		p := tx.UserID
		switch tx.Kind {
		case KindPayment:
			// a separação mais recente da despesa antes do pagamento
			p = responsible(tx.ExpenseID)
			for _, older := range sorted[i+1:] {
				if older.Kind == KindReservation && older.ExpenseID == tx.ExpenseID {
					p = older.UserID
					break
				}
			}
		case KindReversal:
			if j, ok := byID[tx.ReversesID]; ok {
				p = person(j)
			}
		}
		persons[i] = p
		return p
	}

	out := make([]HistoryItem, len(sorted))
	for i, tx := range sorted {
		it := HistoryItem{Transaction: tx, PersonID: person(i), Reversed: reversed[tx.ID]}
		if j, ok := byID[tx.ReversesID]; ok && tx.Kind == KindReversal {
			it.ReversesKind = sorted[j].Kind
		}
		out[i] = it
	}
	return out
}

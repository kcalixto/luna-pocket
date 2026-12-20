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
// transações sem hora): a que vem depois numa sequência real fica acima. O
// estorno fica acima de tudo e, entre estornos da mesma escrita (excluir uma
// despesa paga, ou um saque com restituições), segue a ordem das originais.
var rank = map[TxKind]int{KindWithdrawal: 0, KindReservation: 1, KindPayment: 2, KindRepayment: 3}

const rankReversal = 5

// newer diz se a vem antes de b no histórico (mais recente primeiro): data,
// depois a hora da escrita (a sem hora é anterior à feature, então é mais
// antiga), depois a ordem natural e, no empate, o id (a ordem não muda entre
// leituras). kindOf dá o tipo da original de um estorno.
func newer(a, b Transaction, kindOf func(id string) TxKind) bool {
	if c := a.Date.Compare(b.Date); c != 0 {
		return c > 0
	}
	if !a.CreatedAt.Equal(b.CreatedAt) {
		return a.CreatedAt.After(b.CreatedAt)
	}
	if ra, rb := naturalRank(a, kindOf), naturalRank(b, kindOf); ra != rb {
		return ra > rb
	}
	return a.ID < b.ID
}

func naturalRank(tx Transaction, kindOf func(id string) TxKind) int {
	if tx.Kind == KindReversal {
		return rankReversal + rank[kindOf(tx.ReversesID)]
	}
	return rank[tx.Kind]
}

// History ordena todas as transações para o histórico e resolve a pessoa e
// os estornos. responsible dá o responsável da despesa, para o pagamento sem
// separação antes dele.
func History(txs []Transaction, responsible func(expenseID string) string) []HistoryItem {
	kinds := make(map[string]TxKind, len(txs))
	for _, tx := range txs {
		kinds[tx.ID] = tx.Kind
	}
	kindOf := func(id string) TxKind { return kinds[id] }
	sorted := slices.Clone(txs)
	slices.SortFunc(sorted, func(a, b Transaction) int {
		switch {
		case newer(a, b, kindOf):
			return -1
		case newer(b, a, kindOf):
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
			p = payer(sorted[i+1:], tx.ExpenseID, reversed, responsible)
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

// payer é a pessoa do pagamento: a separação mais recente da despesa entre as
// transações mais antigas que ele, preferindo a que não foi estornada (nas
// antigas, sem hora, uma separação desfeita no mesmo dia empata com a que a
// substituiu). Sem separação antes dele, o responsável.
func payer(older []Transaction, expenseID string, reversed map[string]bool, responsible func(string) string) string {
	first := ""
	for _, tx := range older {
		if tx.Kind != KindReservation || tx.ExpenseID != expenseID {
			continue
		}
		if !reversed[tx.ID] {
			return tx.UserID
		}
		if first == "" {
			first = tx.UserID
		}
	}
	if first != "" {
		return first
	}
	return responsible(expenseID)
}

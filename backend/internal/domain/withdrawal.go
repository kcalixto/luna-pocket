package domain

import (
	"cmp"
	"fmt"
	"slices"
	"strconv"
	"strings"
)

// Repayment é uma restituição ativa de um saque.
type Repayment struct {
	TxID   string
	Amount int64
	Date   Date
}

// WithdrawalView é o saque com o que já voltou e o que falta.
type WithdrawalView struct {
	Withdrawal
	Repaid    int64
	Remaining int64
	Pending   bool // falta > 0. Saque nunca atrasa.

	// TxID e TxAmount: a transação ativa do saque (o valor, positivo).
	TxID     string
	TxAmount int64
	// Repayments: as restituições ativas, da mais antiga para a mais recente.
	Repayments []Repayment
	// NextRepayment é o n do próximo ID rep#<saque>#<n>: conta todas as
	// restituições já lançadas, inclusive as desfeitas, para o ID nunca se
	// repetir.
	NextRepayment int
}

// ViewWithdrawal soma as restituições ativas do saque.
func ViewWithdrawal(w Withdrawal, l Ledger) WithdrawalView {
	v := WithdrawalView{Withdrawal: w}
	count, top := 0, 0
	for _, tx := range l.txs {
		if tx.WithdrawalID == w.ID && tx.Kind == KindRepayment {
			count++
			top = max(top, repaymentSeq(tx.ID))
		}
	}
	v.NextRepayment = max(count, top) + 1
	for _, tx := range l.activeWhere(func(tx Transaction) bool { return tx.WithdrawalID == w.ID }) {
		switch tx.Kind {
		case KindRepayment:
			v.Repaid += tx.Delta
			v.Repayments = append(v.Repayments, Repayment{TxID: tx.ID, Amount: tx.Delta, Date: tx.Date})
		case KindWithdrawal:
			v.TxID, v.TxAmount = tx.ID, -tx.Delta
		}
	}
	slices.SortStableFunc(v.Repayments, func(a, b Repayment) int {
		if c := a.Date.Compare(b.Date); c != 0 {
			return c
		}
		return cmp.Compare(repaymentSeq(a.TxID), repaymentSeq(b.TxID))
	})
	v.Remaining = w.Amount - v.Repaid
	if w.FromLeftovers {
		v.Remaining = 0 // sem devolução: nada a restituir, nunca pendente
	}
	v.Pending = v.Remaining > 0
	return v
}

// RepaymentID é o ID determinístico da n-ésima restituição: duas
// restituições simultâneas geram o mesmo ID e uma delas conflita.
func RepaymentID(withdrawalID string, n int) string {
	return fmt.Sprintf("rep#%s#%d", withdrawalID, n)
}

// repaymentSeq lê o n de rep#<saque>#<n>; 0 nos IDs de outro formato (seed).
func repaymentSeq(id string) int {
	i := strings.LastIndexByte(id, '#')
	if !strings.HasPrefix(id, "rep#") || i < 0 {
		return 0
	}
	n, err := strconv.Atoi(id[i+1:])
	if err != nil {
		return 0
	}
	return n
}

// NewWithdrawal é o que o formulário "Novo saque" manda.
type NewWithdrawal struct {
	Date              Date
	Name              string
	Description       string
	CategoryID        string
	Amount            int64
	ResponsibleUserID string
	FromLeftovers     bool // sem devolução (feature 20)
}

// WithdrawalEdit é o que o "Editar saque" manda. O responsável não muda.
type WithdrawalEdit struct {
	Date        Date
	Name        string
	Description string
	CategoryID  string
	Amount      int64
}

// PlanWithdrawal valida o saque novo e devolve o saque e a transação dele
// (−valor). Categoria e responsável são conferidos no ledger. available são
// as sobras disponíveis (AvailableLeftovers): o saque sem devolução vai até
// elas; o normal não olha.
func PlanWithdrawal(in NewWithdrawal, available int64, newID IDFunc) (Withdrawal, Transaction, error) {
	// as mesmas regras de nome e descrição da despesa
	name, desc, err := validateFields(in.Amount, in.Date, in.Name, in.Description)
	if err != nil {
		return Withdrawal{}, Transaction{}, err
	}
	if in.FromLeftovers && in.Amount > available {
		return Withdrawal{}, Transaction{}, ErrExceedsLeftovers
	}
	w := Withdrawal{
		ID: newID(), Date: in.Date, Name: name, Description: desc, CategoryID: in.CategoryID,
		Amount: in.Amount, ResponsibleUserID: in.ResponsibleUserID, FromLeftovers: in.FromLeftovers,
	}
	tx := Transaction{ID: newID(), Kind: KindWithdrawal, Delta: -w.Amount, Date: w.Date, UserID: w.ResponsibleUserID, WithdrawalID: w.ID}
	return w, tx, nil
}

// Repay restitui parte ou todo o saque. Nunca acima do que falta. Quem pode
// restituir (só o responsável) é conferido no ledger, que conhece a sessão.
func Repay(w WithdrawalView, amount int64, date Date) (Transaction, error) {
	if w.FromLeftovers {
		return Transaction{}, ErrNotRepayable
	}
	if amount <= 0 {
		return Transaction{}, ErrInvalidAmount
	}
	if amount > w.Remaining {
		return Transaction{}, ErrExceedsRemaining
	}
	return Transaction{
		ID: RepaymentID(w.ID, w.NextRepayment), Kind: KindRepayment, Delta: amount, Date: date,
		UserID: w.ResponsibleUserID, WithdrawalID: w.ID,
	}, nil
}

// UndoRepayment estorna a restituição ativa mais recente.
func UndoRepayment(w WithdrawalView, date Date) (Transaction, error) {
	if len(w.Repayments) == 0 {
		return Transaction{}, ErrNothingToUndo
	}
	last := w.Repayments[len(w.Repayments)-1]
	return withdrawalReversal(w.ID, last.TxID, -last.Amount, date), nil
}

// PlanEditWithdrawal aplica a edição. O valor nunca fica abaixo do já
// devolvido. Mudou o valor: estorna a transação do saque e lança outra com o
// valor novo, e o saldo anda só a diferença. Sem mudar o valor, nenhuma
// transação. No sem devolução, aumentar o valor respeita as sobras: o limite é
// available (AvailableLeftovers) mais o valor atual do próprio saque. A
// marca FromLeftovers não muda.
func PlanEditWithdrawal(v WithdrawalView, in WithdrawalEdit, available int64, date Date, newID IDFunc) (Withdrawal, []Transaction, error) {
	name, desc, err := validateFields(in.Amount, in.Date, in.Name, in.Description)
	if err != nil {
		return Withdrawal{}, nil, err
	}
	if in.Amount < v.Repaid {
		return Withdrawal{}, nil, ErrBelowRepaid
	}
	if v.FromLeftovers && in.Amount > v.Amount && in.Amount > available+v.TxAmount {
		return Withdrawal{}, nil, ErrExceedsLeftovers
	}
	w := v.Withdrawal
	w.Date, w.Name, w.Description, w.CategoryID, w.Amount = in.Date, name, desc, in.CategoryID, in.Amount
	if in.Amount == v.Amount {
		return w, nil, nil
	}
	var txs []Transaction
	if v.TxID != "" {
		txs = append(txs, withdrawalReversal(w.ID, v.TxID, v.TxAmount, date))
	}
	txs = append(txs, Transaction{ID: newID(), Kind: KindWithdrawal, Delta: -w.Amount, Date: date, UserID: w.ResponsibleUserID, WithdrawalID: w.ID})
	return w, txs, nil
}

// PlanDeleteWithdrawal marca o saque excluído e estorna a transação dele e as
// restituições ativas: o saldo sobe o que faltava.
func PlanDeleteWithdrawal(v WithdrawalView, date Date) (Withdrawal, []Transaction) {
	w := v.Withdrawal
	w.Deleted = true
	var txs []Transaction
	if v.TxID != "" {
		txs = append(txs, withdrawalReversal(w.ID, v.TxID, v.TxAmount, date))
	}
	for _, r := range v.Repayments {
		txs = append(txs, withdrawalReversal(w.ID, r.TxID, -r.Amount, date))
	}
	return w, txs
}

// withdrawalReversal anula uma transação do saque. O ID rev#<original> é
// determinístico: estornar duas vezes a mesma transação conflita.
func withdrawalReversal(withdrawalID, originalID string, delta int64, date Date) Transaction {
	return Transaction{ID: "rev#" + originalID, Kind: KindReversal, Delta: delta, Date: date, WithdrawalID: withdrawalID, ReversesID: originalID}
}

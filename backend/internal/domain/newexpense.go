package domain

import (
	"strings"
	"unicode/utf8"
)

// MaxAmount é o teto de um lançamento: R$ 10.000.000,00, contra erro de
// digitação. Na parcelada vale para o total.
const MaxAmount int64 = 1_000_000_000

// Limites da despesa nova (feature 07).
const (
	maxEntryName    = 60
	maxEntryDesc    = 200
	minInstallments = 2
	maxInstallments = 48 // decisão do dono (2026-12-17); 48 itens cabem num Commit (≤ 100)
)

// NewExpense é o que o formulário "Nova despesa" manda. Amount é o total na
// parcelada; Installments só vale na parcelada.
type NewExpense struct {
	Frequency         Frequency
	Amount            int64
	Date              Date
	Name              string
	Description       string
	CategoryID        string
	ResponsibleUserID string
	Installments      int
}

// ExpensePlan é o que a criação grava: lançamentos registrados (a única ou
// as N parcelas) ou o modelo da fixa, cujas ocorrências são fantasmas.
type ExpensePlan struct {
	Entries   []Entry
	Recurring *Recurring
}

// PlanExpense valida a despesa nova e monta o que gravar. Não confere
// categoria nem responsável (precisam do estado); isso fica no ledger. A única
// e as parcelas nascem com CreatedAt = today; o modelo da fixa não tem.
func PlanExpense(in NewExpense, today Date, newID IDFunc) (ExpensePlan, error) {
	if in.Frequency != FrequencySingle && in.Frequency != FrequencyFixed && in.Frequency != FrequencyInstallment {
		return ExpensePlan{}, ErrInvalidFrequency
	}
	name, desc, err := validateFields(in.Amount, in.Date, in.Name, in.Description)
	if err != nil {
		return ExpensePlan{}, err
	}

	base := Entry{
		Date: in.Date, Name: name, Description: desc, Frequency: in.Frequency,
		CategoryID: in.CategoryID, Amount: in.Amount, ResponsibleUserID: in.ResponsibleUserID,
		CreatedAt: today,
	}
	switch in.Frequency {
	case FrequencyFixed:
		return ExpensePlan{Recurring: &Recurring{
			ID: newID(), Name: name, Description: desc, CategoryID: in.CategoryID,
			Amount: in.Amount, ResponsibleUserID: in.ResponsibleUserID, StartDate: in.Date,
		}}, nil
	case FrequencyInstallment:
		return planInstallments(base, in.Installments, newID)
	default:
		base.ID = newID()
		return ExpensePlan{Entries: []Entry{base}}, nil
	}
}

// validateFields confere o que lançar e editar têm em comum e devolve o nome
// e a descrição sem espaços nas pontas.
func validateFields(amount int64, date Date, name, desc string) (string, string, error) {
	name, desc = strings.TrimSpace(name), strings.TrimSpace(desc)
	switch {
	case amount <= 0 || amount > MaxAmount:
		return "", "", ErrInvalidAmount
	case date.IsZero():
		return "", "", ErrInvalidDate
	case name == "" || utf8.RuneCountInString(name) > maxEntryName:
		return "", "", ErrInvalidName
	case utf8.RuneCountInString(desc) > maxEntryDesc:
		return "", "", ErrInvalidDescription
	}
	return name, desc, nil
}

// planInstallments grava as N parcelas: o total dividido com os centavos na
// última, datas mensais no dia da 1ª (o 31 vira o último dia dos meses curtos).
func planInstallments(base Entry, n int, newID IDFunc) (ExpensePlan, error) {
	if n < minInstallments || n > maxInstallments {
		return ExpensePlan{}, ErrInvalidInstallments
	}
	if base.Amount < int64(n) { // parcela de zero centavos
		return ExpensePlan{}, ErrInvalidAmount
	}
	amounts, err := SplitInstallments(base.Amount, n)
	if err != nil {
		return ExpensePlan{}, err
	}
	base.SeriesID = newID()
	day, month := base.Date.Day(), base.Date.Month()
	out := make([]Entry, n)
	for i := range out {
		e := base
		e.ID = newID()
		e.Amount = amounts[i]
		e.Date = month.Day(day)
		e.Installment = &Installment{N: i + 1, Of: n}
		out[i] = e
		month = month.Next()
	}
	return ExpensePlan{Entries: out}, nil
}

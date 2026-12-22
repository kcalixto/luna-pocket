package store

import (
	"fmt"
	"time"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

// Itens da tabela: atributos em snake_case inglês (CLAUDE.md). Datas são
// texto AAAA-MM-DD; nos campos opcionais (occurrence_date, end_date) a data
// zero não é gravada; nos obrigatórios vira "" e volta como zero.

type entryItem struct {
	PK                string `dynamodbav:"pk"`
	SK                string `dynamodbav:"sk"`
	Date              string `dynamodbav:"date"`
	Name              string `dynamodbav:"name"`
	Description       string `dynamodbav:"description,omitempty"`
	Frequency         string `dynamodbav:"frequency"`
	CategoryID        string `dynamodbav:"category_id"`
	Amount            int64  `dynamodbav:"amount"`
	ResponsibleUserID string `dynamodbav:"responsible_user_id"`
	RecurringID       string `dynamodbav:"recurring_id,omitempty"`
	OccurrenceDate    string `dynamodbav:"occurrence_date,omitempty"`
	SeriesID          string `dynamodbav:"series_id,omitempty"`
	InstallmentN      int    `dynamodbav:"installment_n,omitempty"`
	InstallmentOf     int    `dynamodbav:"installment_of,omitempty"`
	Deleted           bool   `dynamodbav:"deleted,omitempty"`
	CreatedAt         string `dynamodbav:"created_at,omitempty"`
	Version           int    `dynamodbav:"version"`
}

func entryFrom(k Kind, e domain.Entry, version int) entryItem {
	it := entryItem{
		PK: string(k), SK: e.ID, Date: e.Date.String(), Name: e.Name, Description: e.Description,
		Frequency: string(e.Frequency), CategoryID: e.CategoryID, Amount: e.Amount,
		ResponsibleUserID: e.ResponsibleUserID, RecurringID: e.RecurringID,
		OccurrenceDate: e.OccurrenceDate.String(), SeriesID: e.SeriesID, Deleted: e.Deleted,
		CreatedAt: e.CreatedAt.String(), Version: version,
	}
	if e.Installment != nil {
		it.InstallmentN, it.InstallmentOf = e.Installment.N, e.Installment.Of
	}
	return it
}

func (it entryItem) toDomain() (domain.Entry, error) {
	date, err := parseDate(it.Date)
	if err != nil {
		return domain.Entry{}, err
	}
	occ, err := parseDate(it.OccurrenceDate)
	if err != nil {
		return domain.Entry{}, err
	}
	created, err := parseDate(it.CreatedAt)
	if err != nil {
		return domain.Entry{}, err
	}
	e := domain.Entry{
		ID: it.SK, Date: date, Name: it.Name, Description: it.Description,
		Frequency: domain.Frequency(it.Frequency), CategoryID: it.CategoryID, Amount: it.Amount,
		ResponsibleUserID: it.ResponsibleUserID, RecurringID: it.RecurringID, OccurrenceDate: occ,
		SeriesID: it.SeriesID, Deleted: it.Deleted, CreatedAt: created,
	}
	if it.InstallmentN > 0 {
		e.Installment = &domain.Installment{N: it.InstallmentN, Of: it.InstallmentOf}
	}
	return e, nil
}

type recurringItem struct {
	PK                string `dynamodbav:"pk"`
	SK                string `dynamodbav:"sk"`
	Name              string `dynamodbav:"name"`
	Description       string `dynamodbav:"description,omitempty"`
	CategoryID        string `dynamodbav:"category_id"`
	Amount            int64  `dynamodbav:"amount"`
	ResponsibleUserID string `dynamodbav:"responsible_user_id"`
	StartDate         string `dynamodbav:"start_date"`
	EndDate           string `dynamodbav:"end_date,omitempty"`
	Version           int    `dynamodbav:"version"`
}

func recurringFrom(k Kind, r domain.Recurring, version int) recurringItem {
	return recurringItem{
		PK: recurringPK(k), SK: r.ID, Name: r.Name, Description: r.Description, CategoryID: r.CategoryID,
		Amount: r.Amount, ResponsibleUserID: r.ResponsibleUserID, StartDate: r.StartDate.String(),
		EndDate: r.EndDate.String(), Version: version,
	}
}

func (it recurringItem) toDomain() (domain.Recurring, error) {
	start, err := parseDate(it.StartDate)
	if err != nil {
		return domain.Recurring{}, err
	}
	end, err := parseDate(it.EndDate)
	if err != nil {
		return domain.Recurring{}, err
	}
	return domain.Recurring{
		ID: it.SK, Name: it.Name, Description: it.Description, CategoryID: it.CategoryID, Amount: it.Amount,
		ResponsibleUserID: it.ResponsibleUserID, StartDate: start, EndDate: end,
	}, nil
}

type withdrawalItem struct {
	PK                string `dynamodbav:"pk"`
	SK                string `dynamodbav:"sk"`
	Date              string `dynamodbav:"date"`
	Name              string `dynamodbav:"name,omitempty"`
	Description       string `dynamodbav:"description,omitempty"`
	CategoryID        string `dynamodbav:"category_id"`
	Amount            int64  `dynamodbav:"amount"`
	ResponsibleUserID string `dynamodbav:"responsible_user_id"`
	FromLeftovers     bool   `dynamodbav:"from_leftovers,omitempty"` // sem devolução (feature 20)
	Deleted           bool   `dynamodbav:"deleted,omitempty"`
	Version           int    `dynamodbav:"version"`
}

func withdrawalFrom(w domain.Withdrawal, version int) withdrawalItem {
	return withdrawalItem{
		PK: pkWithdrawal, SK: w.ID, Date: w.Date.String(), Name: w.Name, Description: w.Description,
		CategoryID: w.CategoryID, Amount: w.Amount, ResponsibleUserID: w.ResponsibleUserID, FromLeftovers: w.FromLeftovers,
		Deleted: w.Deleted, Version: version,
	}
}

func (it withdrawalItem) toDomain() (domain.Withdrawal, error) {
	date, err := parseDate(it.Date)
	if err != nil {
		return domain.Withdrawal{}, err
	}
	// gravado antes da feature 12: a descrição era o nome
	name, desc := it.Name, it.Description
	if name == "" {
		name, desc = desc, ""
	}
	return domain.Withdrawal{
		ID: it.SK, Date: date, Name: name, Description: desc, CategoryID: it.CategoryID,
		Amount: it.Amount, ResponsibleUserID: it.ResponsibleUserID, FromLeftovers: it.FromLeftovers, Deleted: it.Deleted,
	}, nil
}

type txItem struct {
	PK           string `dynamodbav:"pk"`
	SK           string `dynamodbav:"sk"`
	Kind         string `dynamodbav:"kind"`
	Delta        int64  `dynamodbav:"delta"`
	Date         string `dynamodbav:"date"`
	UserID       string `dynamodbav:"user_id,omitempty"`
	ExpenseID    string `dynamodbav:"expense_id,omitempty"`
	WithdrawalID string `dynamodbav:"withdrawal_id,omitempty"`
	ReversesID   string `dynamodbav:"reverses_id,omitempty"`
	// CreatedAt: instante da escrita em RFC 3339 com nanossegundos, UTC
	// (feature 18). Ausente nas transações anteriores.
	CreatedAt string `dynamodbav:"created_at,omitempty"`
}

func txFrom(t domain.Transaction) txItem {
	it := txItem{
		PK: pkTx, SK: t.ID, Kind: string(t.Kind), Delta: t.Delta, Date: t.Date.String(), UserID: t.UserID,
		ExpenseID: t.ExpenseID, WithdrawalID: t.WithdrawalID, ReversesID: t.ReversesID,
	}
	if !t.CreatedAt.IsZero() {
		it.CreatedAt = t.CreatedAt.UTC().Format(time.RFC3339Nano)
	}
	return it
}

func (it txItem) toDomain() (domain.Transaction, error) {
	date, err := parseDate(it.Date)
	if err != nil {
		return domain.Transaction{}, err
	}
	var created time.Time
	if it.CreatedAt != "" {
		if created, err = time.Parse(time.RFC3339Nano, it.CreatedAt); err != nil {
			return domain.Transaction{}, fmt.Errorf("transação com created_at inválido: %w", err)
		}
	}
	return domain.Transaction{
		ID: it.SK, Kind: domain.TxKind(it.Kind), Delta: it.Delta, Date: date, UserID: it.UserID,
		ExpenseID: it.ExpenseID, WithdrawalID: it.WithdrawalID, ReversesID: it.ReversesID, CreatedAt: created,
	}, nil
}

type balanceItem struct {
	PK     string `dynamodbav:"pk"`
	SK     string `dynamodbav:"sk"`
	Amount int64  `dynamodbav:"amount"`
}

func parseDate(s string) (domain.Date, error) {
	var d domain.Date
	if err := d.UnmarshalText([]byte(s)); err != nil {
		return domain.Date{}, fmt.Errorf("item com data inválida: %w", err)
	}
	return d, nil
}

type categoryItem struct {
	PK      string `dynamodbav:"pk"`
	SK      string `dynamodbav:"sk"`
	Name    string `dynamodbav:"name"`
	Color   string `dynamodbav:"color"`
	Icon    string `dynamodbav:"icon"`
	Deleted bool   `dynamodbav:"deleted,omitempty"`
	Version int    `dynamodbav:"version"`
}

func categoryFrom(c domain.Category, version int) categoryItem {
	return categoryItem{PK: pkCategory, SK: c.ID, Name: c.Name, Color: c.Color, Icon: c.Icon, Deleted: c.Deleted, Version: version}
}

func (it categoryItem) toDomain() domain.Category {
	return domain.Category{ID: it.SK, Name: it.Name, Color: it.Color, Icon: it.Icon, Deleted: it.Deleted}
}

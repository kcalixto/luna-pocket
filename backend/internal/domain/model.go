package domain

// User é uma das duas pessoas. O ID é imutável; nome (seed do avatar) e cor
// mudam em Ajustes. Tudo referencia o ID, nunca o nome.
type User struct {
	ID    string
	Name  string
	Color string
}

// Category é compartilhada por receitas, despesas e saques.
type Category struct {
	ID    string
	Name  string
	Color string
	Icon  string // nome Lucide em kebab-case
	// Deleted marca a categoria excluída: some da lista, mas continua
	// resolvendo o nome de lançamentos excluídos que ainda apontem para ela.
	Deleted bool
}

// Frequency é a frequência de um lançamento.
type Frequency string

// Frequências possíveis.
const (
	FrequencySingle      Frequency = "single"
	FrequencyFixed       Frequency = "fixed"
	FrequencyInstallment Frequency = "installment"
)

// Installment identifica a parcela: N de Of.
type Installment struct {
	N  int
	Of int
}

// Entry é um lançamento (despesa ou receita) de uma data. Pode ser registrado
// (gravado) ou fantasma (gerado por um Recurring, ver recurrence.go).
type Entry struct {
	ID          string
	Date        Date // vencimento da despesa / data da receita: define o mês
	Name        string
	Description string
	Frequency   Frequency
	CategoryID  string
	Amount      int64 // centavos; o previsto (pode ser estimativa)
	// ResponsibleUserID é a intenção de quem vai pagar (ou de quem é a receita).
	ResponsibleUserID string

	// CreatedAt é o dia em que a despesa foi lançada (feature 08). Zero nas
	// anteriores, nas do seed e nas ocorrências de fixa.
	CreatedAt Date

	// RecurringID e OccurrenceDate ligam a ocorrência ao modelo fixo. A
	// ocorrência registrada substitui a fantasma de mesma OccurrenceDate.
	RecurringID    string
	OccurrenceDate Date

	// SeriesID agrupa as parcelas de uma compra parcelada.
	SeriesID    string
	Installment *Installment

	// Deleted marca a ocorrência excluída: some da lista e impede que a
	// fantasma de mesma data volte a aparecer.
	Deleted bool

	// Ghost marca a ocorrência gerada por um Recurring e ainda não gravada.
	// Nunca é gravado como true: Materialize grava com ID próprio.
	Ghost bool
}

// Recurring é o modelo de um lançamento fixo: repete todo mês, no dia de
// StartDate (ajustado ao último dia em meses mais curtos), até EndDate.
type Recurring struct {
	ID                string
	Name              string
	Description       string
	CategoryID        string
	Amount            int64
	ResponsibleUserID string
	StartDate         Date
	EndDate           Date // zero = sem fim
}

// Withdrawal é um saque: retirada temporária do dinheiro reservado.
type Withdrawal struct {
	ID                string
	Date              Date
	Name              string // o nome na lista (feature 12; antes era a descrição)
	Description       string // opcional
	CategoryID        string
	Amount            int64
	ResponsibleUserID string // só ele restitui, edita e exclui
	// FromLeftovers marca o saque sem devolução (feature 20): sai das sobras
	// de contas pagas e não volta. Escolhido ao lançar, nunca muda.
	FromLeftovers bool
	// Deleted marca o saque excluído (feature 11): nada é apagado.
	Deleted bool
}

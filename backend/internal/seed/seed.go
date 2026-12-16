// Package seed converte o docs/handoff/mock/seed.json (modelo de dados do
// handoff, com separacao/pagamento dentro da despesa) para o modelo do
// domínio: modelos fixos, ocorrências registradas e transações imutáveis
// (ADR 0001). Os testes usam esta carga como base dos números de aceite, e a
// carga de dev (feature 02) também.
package seed

import (
	"encoding/json"
	"fmt"
	"os"
	"sort"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
)

// Data é o seed no modelo do domínio.
type Data struct {
	Today            domain.Date
	Users            []domain.User
	Categories       []domain.Category
	ExpenseRecurring []domain.Recurring
	IncomeRecurring  []domain.Recurring
	Expenses         []domain.Entry // registradas
	Incomes          []domain.Entry // registradas
	Withdrawals      []domain.Withdrawal
	Transactions     []domain.Transaction
}

type rawSeed struct {
	Hoje     string `json:"hoje"`
	Usuarios []struct {
		ID   string `json:"id"`
		Nome string `json:"nome"`
		Cor  string `json:"cor"`
	} `json:"usuarios"`
	Categorias []struct {
		ID    string `json:"id"`
		Nome  string `json:"nome"`
		Cor   string `json:"cor"`
		Icone string `json:"icone"`
	} `json:"categorias"`
	Despesas []rawEntry `json:"despesas"`
	Receitas []rawEntry `json:"receitas"`
	Saques   []struct {
		ID            string `json:"id"`
		Data          string `json:"data"`
		Descricao     string `json:"descricao"`
		CategoriaID   string `json:"categoriaId"`
		Valor         int64  `json:"valor"`
		ResponsavelID string `json:"responsavelId"`
		Restituicoes  []struct {
			Valor int64  `json:"valor"`
			Em    string `json:"em"`
		} `json:"restituicoes"`
	} `json:"saques"`
}

type rawEntry struct {
	ID         string  `json:"id"`
	SerieID    *string `json:"serieId"`
	Data       string  `json:"data"`
	Nome       string  `json:"nome"`
	Descricao  string  `json:"descricao"`
	Frequencia string  `json:"frequencia"`
	Parcela    *struct {
		N  int `json:"n"`
		De int `json:"de"`
	} `json:"parcela"`
	CategoriaID   string `json:"categoriaId"`
	Valor         int64  `json:"valor"`
	ResponsavelID string `json:"responsavelId"`
	Separacao     *struct {
		PorID string `json:"porId"`
		Valor int64  `json:"valor"`
		Em    string `json:"em"`
	} `json:"separacao"`
	Pagamento *struct {
		Valor int64  `json:"valor"`
		Em    string `json:"em"`
	} `json:"pagamento"`
}

// LoadFile lê e converte o seed do handoff.
func LoadFile(path string) (Data, error) {
	b, err := os.ReadFile(path) //nolint:gosec // caminho vem de quem chama (testes e script de carga)
	if err != nil {
		return Data{}, fmt.Errorf("ler seed: %w", err)
	}
	var raw rawSeed
	if err := json.Unmarshal(b, &raw); err != nil {
		return Data{}, fmt.Errorf("decodificar seed: %w", err)
	}
	return convert(raw)
}

func convert(raw rawSeed) (data Data, err error) {
	// datas do seed são conhecidas; um erro aqui é seed corrompido
	defer func() {
		if r := recover(); r != nil {
			err = fmt.Errorf("converter seed: %v", r)
		}
	}()

	data.Today = domain.MustDate(raw.Hoje)
	for _, u := range raw.Usuarios {
		data.Users = append(data.Users, domain.User{ID: u.ID, Name: u.Nome, Color: u.Cor})
	}
	for _, c := range raw.Categorias {
		data.Categories = append(data.Categories, domain.Category{ID: c.ID, Name: c.Nome, Color: c.Cor, Icon: c.Icone})
	}

	data.ExpenseRecurring, data.Expenses = convertEntries(raw.Despesas, true)
	data.IncomeRecurring, data.Incomes = convertEntries(raw.Receitas, false)
	sortEntries(data.Expenses)
	sortEntries(data.Incomes)

	for _, e := range raw.Despesas {
		if e.Separacao != nil {
			data.Transactions = append(data.Transactions, domain.Transaction{
				ID: "tx-" + e.ID + "-reservation", Kind: domain.KindReservation, Delta: e.Separacao.Valor,
				Date: domain.MustDate(e.Separacao.Em), UserID: e.Separacao.PorID, ExpenseID: e.ID,
			})
		}
		if e.Pagamento != nil {
			data.Transactions = append(data.Transactions, domain.Transaction{
				ID: "tx-" + e.ID + "-payment", Kind: domain.KindPayment, Delta: -e.Pagamento.Valor,
				Date: domain.MustDate(e.Pagamento.Em), ExpenseID: e.ID,
			})
		}
	}

	for _, s := range raw.Saques {
		w := domain.Withdrawal{
			ID: s.ID, Date: domain.MustDate(s.Data), Description: s.Descricao, CategoryID: s.CategoriaID,
			Amount: s.Valor, ResponsibleUserID: s.ResponsavelID,
		}
		data.Withdrawals = append(data.Withdrawals, w)
		data.Transactions = append(data.Transactions, domain.Transaction{
			ID: "tx-" + s.ID + "-withdrawal", Kind: domain.KindWithdrawal, Delta: -s.Valor,
			Date: w.Date, UserID: s.ResponsavelID, WithdrawalID: s.ID,
		})
		for i, r := range s.Restituicoes {
			data.Transactions = append(data.Transactions, domain.Transaction{
				ID: fmt.Sprintf("tx-%s-repayment-%d", s.ID, i+1), Kind: domain.KindRepayment, Delta: r.Valor,
				Date: domain.MustDate(r.Em), UserID: s.ResponsavelID, WithdrawalID: s.ID,
			})
		}
	}
	return data, nil
}

// convertEntries separa modelos fixos de lançamentos registrados. Uma série
// fixa vira um Recurring que começa na menor data dela; só as ocorrências com
// movimento (separação ou pagamento) ficam registradas, as demais são
// fantasmas. Receitas não têm movimento, então toda fixa vira fantasma.
func convertEntries(raws []rawEntry, isExpense bool) ([]domain.Recurring, []domain.Entry) {
	series := map[string][]rawEntry{}
	var entries []domain.Entry
	for _, e := range raws {
		if e.Frequencia == "fixa" && e.SerieID != nil {
			series[*e.SerieID] = append(series[*e.SerieID], e)
			continue
		}
		entries = append(entries, entryFrom(e))
	}

	var recurring []domain.Recurring
	for id, occ := range series {
		sort.Slice(occ, func(i, j int) bool { return occ[i].Data < occ[j].Data })
		first := occ[0]
		recurring = append(recurring, domain.Recurring{
			ID: id, Name: first.Nome, Description: first.Descricao, CategoryID: first.CategoriaID,
			Amount: first.Valor, ResponsibleUserID: first.ResponsavelID, StartDate: domain.MustDate(first.Data),
		})
		for _, e := range occ {
			if isExpense && (e.Separacao != nil || e.Pagamento != nil) {
				reg := entryFrom(e)
				reg.RecurringID = id
				reg.OccurrenceDate = reg.Date
				entries = append(entries, reg)
			}
		}
	}
	sort.Slice(recurring, func(i, j int) bool { return recurring[i].ID < recurring[j].ID })
	return recurring, entries
}

// sortEntries ordena por data e ID: a carga sai igual a cada execução.
func sortEntries(es []domain.Entry) {
	sort.SliceStable(es, func(i, j int) bool {
		if c := es[i].Date.Compare(es[j].Date); c != 0 {
			return c < 0
		}
		return es[i].ID < es[j].ID
	})
}

func entryFrom(e rawEntry) domain.Entry {
	out := domain.Entry{
		ID: e.ID, Date: domain.MustDate(e.Data), Name: e.Nome, Description: e.Descricao,
		CategoryID: e.CategoriaID, Amount: e.Valor, ResponsibleUserID: e.ResponsavelID,
	}
	switch e.Frequencia {
	case "fixa":
		out.Frequency = domain.FrequencyFixed
	case "parcelada":
		out.Frequency = domain.FrequencyInstallment
		if e.SerieID != nil {
			out.SeriesID = *e.SerieID
		}
		if e.Parcela != nil {
			out.Installment = &domain.Installment{N: e.Parcela.N, Of: e.Parcela.De}
		}
	default:
		out.Frequency = domain.FrequencySingle
	}
	return out
}

package ledger_test

import (
	"context"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/ledger"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

// incomesOf soma as receitas de user no mês (vazio = os dois).
func incomesOf(t *testing.T, svc *ledger.Service, m domain.Month, user string) int64 {
	t.Helper()
	mv, err := svc.Month(context.Background(), m)
	require.NoError(t, err)
	var sum int64
	for _, e := range mv.Incomes {
		if user == "" || e.ResponsibleUserID == user {
			sum += e.Amount
		}
	}
	return sum
}

func salaryEdit(amount int64, date string) domain.ExpenseEdit {
	return domain.ExpenseEdit{Amount: amount, Date: domain.MustDate(date), Name: "Salário", CategoryID: "salario", ResponsibleUserID: "userA"}
}

func balanceOf(t *testing.T, svc *ledger.Service) int64 {
	t.Helper()
	b, err := svc.Balance(context.Background())
	require.NoError(t, err)
	return b
}

func TestMonthIncomesOnSeed(t *testing.T) {
	svc, _ := setup(t)
	assert.Equal(t, int64(1250000), incomesOf(t, svc, dec, ""), "07-aceite, Gestão: Receitas R$ 12.500,00")
	assert.Equal(t, int64(650000), incomesOf(t, svc, dec, "userA"))
	assert.Equal(t, int64(600000), incomesOf(t, svc, dec, "userB"), "07-aceite, Home de UserB: A receber R$ 6.000,00")
}

func TestCreateIncomeSingle(t *testing.T) {
	svc, f := setup(t)
	n, err := svc.CreateIncome(context.Background(), domain.NewExpense{
		Frequency: domain.FrequencySingle, Amount: 30000, Date: domain.MustDate("2026-12-20"),
		Name: " Bico ", CategoryID: "freela", ResponsibleUserID: "userA",
	})
	require.NoError(t, err)
	assert.Equal(t, 1, n)

	require.Len(t, f.commits, 1)
	c := f.commits[0]
	require.Len(t, c.Entries, 1)
	assert.Equal(t, store.KindIncome, c.Entries[0].Kind)
	assert.Equal(t, "Bico", c.Entries[0].Entry.Name)
	assert.Empty(t, c.Transactions, "receita não mexe no saldo")
	require.Len(t, c.Categories, 1, "a categoria vai travada")

	assert.Equal(t, int64(680000), incomesOf(t, svc, dec, "userA"))
	assert.Equal(t, int64(83740), balanceOf(t, svc))
}

func TestCreateIncomeFixedAndInstallments(t *testing.T) {
	svc, f := setup(t)
	_, err := svc.CreateIncome(context.Background(), domain.NewExpense{
		Frequency: domain.FrequencyFixed, Amount: 20000, Date: domain.MustDate("2026-12-10"),
		Name: "Aluguel da vaga", CategoryID: "freela", ResponsibleUserID: "userB",
	})
	require.NoError(t, err)
	require.Len(t, f.commits[0].Recurring, 1)
	assert.Equal(t, store.KindIncome, f.commits[0].Recurring[0].Kind)
	assert.Equal(t, int64(540000), incomesOf(t, svc, jan, "userB"), "salário 5.200 + 200; o Freela é só de dezembro")

	_, err = svc.CreateIncome(context.Background(), domain.NewExpense{
		Frequency: domain.FrequencyInstallment, Amount: 10000, Installments: 3, Date: domain.MustDate("2026-12-10"),
		Name: "Venda", CategoryID: "freela", ResponsibleUserID: "userA",
	})
	require.NoError(t, err)
	var amounts []int64
	for _, w := range f.commits[1].Entries {
		assert.Equal(t, store.KindIncome, w.Kind)
		amounts = append(amounts, w.Entry.Amount)
	}
	assert.Equal(t, []int64{3333, 3333, 3334}, amounts)
}

func TestCreateIncomeRejects(t *testing.T) {
	svc, f := setup(t)
	base := domain.NewExpense{Frequency: domain.FrequencySingle, Amount: 100, Date: domain.MustDate("2026-12-20"), Name: "X", CategoryID: "freela", ResponsibleUserID: "userA"}
	cat := base
	cat.CategoryID = "nao-existe"
	_, err := svc.CreateIncome(context.Background(), cat)
	assert.ErrorIs(t, err, ledger.ErrInvalidCategory)
	who := base
	who.ResponsibleUserID = "userC"
	_, err = svc.CreateIncome(context.Background(), who)
	assert.ErrorIs(t, err, ledger.ErrInvalidResponsible)
	amount := base
	amount.Amount = 0
	_, err = svc.CreateIncome(context.Background(), amount)
	assert.ErrorIs(t, err, domain.ErrInvalidAmount)
	assert.Empty(t, f.commits)
}

func TestEditIncomeFollowingSplitsTheTemplate(t *testing.T) {
	svc, f := setup(t)
	got, err := svc.EditIncome(context.Background(), "sal-A@2027-01-05", domain.ScopeThisAndFollowing, salaryEdit(700000, "2027-01-05"))
	require.NoError(t, err)
	assert.Equal(t, "novo-1@2027-01-05", got.ID)
	assert.Equal(t, int64(700000), got.Amount)

	c := f.commits[0]
	require.Len(t, c.Recurring, 2)
	for _, w := range c.Recurring {
		assert.Equal(t, store.KindIncome, w.Kind)
	}
	assert.Empty(t, c.Transactions)

	assert.Equal(t, int64(650000), incomesOf(t, svc, dec, "userA"), "dezembro fica")
	assert.Equal(t, int64(700000), incomesOf(t, svc, jan, "userA"))
	assert.Equal(t, int64(700000), incomesOf(t, svc, feb, "userA"))
	assert.Equal(t, int64(83740), balanceOf(t, svc))
}

func TestEditIncomeOnlyThisLocksTheTemplate(t *testing.T) {
	svc, f := setup(t)
	got, err := svc.EditIncome(context.Background(), "sal-A@2027-01-05", domain.ScopeOnlyThis, salaryEdit(700000, "2027-01-05"))
	require.NoError(t, err)
	assert.Equal(t, "occ#sal-A@2027-01-05", got.ID)

	c := f.commits[0]
	require.Len(t, c.Entries, 1)
	assert.Equal(t, store.KindIncome, c.Entries[0].Kind)
	assert.Equal(t, 0, c.Entries[0].Version)
	require.Len(t, c.Recurring, 1, "o modelo vai travado")
	assert.Equal(t, store.KindIncome, c.Recurring[0].Kind)
	assert.Equal(t, "sal-A", c.Recurring[0].Recurring.ID)
	assert.Equal(t, 1, c.Recurring[0].Version)

	assert.Equal(t, int64(700000), incomesOf(t, svc, jan, "userA"))
	assert.Equal(t, int64(650000), incomesOf(t, svc, feb, "userA"), "fevereiro fica")

	// editar de novo a mesma ocorrência, agora registrada
	_, err = svc.EditIncome(context.Background(), "occ#sal-A@2027-01-05", domain.ScopeOnlyThis, salaryEdit(710000, "2027-01-06"))
	require.NoError(t, err)
	assert.Equal(t, 1, f.commits[1].Entries[0].Version)
	assert.Equal(t, int64(710000), incomesOf(t, svc, jan, "userA"))
}

func TestEditIncomeRejects(t *testing.T) {
	svc, f := setup(t)
	_, err := svc.EditIncome(context.Background(), "luz", domain.ScopeOnlyThis, salaryEdit(100, "2026-12-10"))
	assert.ErrorIs(t, err, ledger.ErrNotFound, "uma despesa não é receita")
	bad := salaryEdit(100, "2026-12-05")
	bad.CategoryID = "nao-existe"
	_, err = svc.EditIncome(context.Background(), "sal-A@2026-12-05", domain.ScopeOnlyThis, bad)
	assert.ErrorIs(t, err, ledger.ErrInvalidCategory)
	_, err = svc.EditIncome(context.Background(), "sal-A@2026-12-05", "tudo", salaryEdit(100, "2026-12-05"))
	assert.ErrorIs(t, err, domain.ErrInvalidScope)
	assert.Empty(t, f.commits)

	// o modelo mudou entre a leitura e a gravação
	f.beforeCommit = func() { f.recVersion["sal-A"] = 2 }
	_, err = svc.EditIncome(context.Background(), "sal-A@2027-01-05", domain.ScopeThisAndFollowing, salaryEdit(700000, "2027-01-05"))
	assert.ErrorIs(t, err, store.ErrConflict)
}

func TestDeleteIncomeSingle(t *testing.T) {
	svc, f := setup(t)
	require.NoError(t, svc.DeleteIncome(context.Background(), "rec-2", domain.ScopeOnlyThis))
	c := f.commits[0]
	require.Len(t, c.Entries, 1)
	assert.Equal(t, store.KindIncome, c.Entries[0].Kind)
	assert.True(t, c.Entries[0].Entry.Deleted)
	assert.Equal(t, 1, c.Entries[0].Version)
	assert.Empty(t, c.Transactions)

	assert.Equal(t, int64(520000), incomesOf(t, svc, dec, "userB"))
	assert.Equal(t, int64(83740), balanceOf(t, svc))
	assert.ErrorIs(t, svc.DeleteIncome(context.Background(), "rec-2", domain.ScopeOnlyThis), ledger.ErrNotFound)
}

func TestDeleteIncomeOnlyThisGhost(t *testing.T) {
	svc, f := setup(t)
	require.NoError(t, svc.DeleteIncome(context.Background(), "sal-A@2027-01-05", domain.ScopeOnlyThis))
	c := f.commits[0]
	require.Len(t, c.Entries, 1)
	assert.Equal(t, "occ#sal-A@2027-01-05", c.Entries[0].Entry.ID)
	assert.True(t, c.Entries[0].Entry.Deleted)
	require.Len(t, c.Recurring, 1, "o modelo vai travado")
	assert.Equal(t, store.KindIncome, c.Recurring[0].Kind)
	assert.Zero(t, incomesOf(t, svc, jan, "userA"))
	assert.Equal(t, int64(650000), incomesOf(t, svc, feb, "userA"))
}

// receita não tem estado: "esta e todas as próximas" leva todas as seguintes
func TestDeleteIncomeFollowingTakesAllTheFollowing(t *testing.T) {
	svc, f := setup(t)
	_, err := svc.EditIncome(context.Background(), "sal-A@2027-02-05", domain.ScopeOnlyThis, salaryEdit(700000, "2027-02-05"))
	require.NoError(t, err)

	require.NoError(t, svc.DeleteIncome(context.Background(), "sal-A@2027-01-05", domain.ScopeThisAndFollowing))
	c := f.commits[1]
	require.Len(t, c.Recurring, 1)
	assert.Equal(t, "2027-01-04", c.Recurring[0].Recurring.EndDate.String())
	require.Len(t, c.Entries, 1, "a de fevereiro, registrada, sai")
	assert.Equal(t, "occ#sal-A@2027-02-05", c.Entries[0].Entry.ID)
	assert.True(t, c.Entries[0].Entry.Deleted)
	assert.Empty(t, c.Transactions)

	assert.Equal(t, int64(650000), incomesOf(t, svc, dec, "userA"))
	assert.Zero(t, incomesOf(t, svc, jan, "userA"))
	assert.Zero(t, incomesOf(t, svc, feb, "userA"))
}

func TestDeleteIncomeRejects(t *testing.T) {
	svc, f := setup(t)
	assert.ErrorIs(t, svc.DeleteIncome(context.Background(), "luz", domain.ScopeOnlyThis), ledger.ErrNotFound)
	assert.ErrorIs(t, svc.DeleteIncome(context.Background(), "sal-A@2026-12-05", "tudo"), domain.ErrInvalidScope)
	assert.Empty(t, f.commits)
}

// o sentido que mexe em dinheiro: as ações de despesa nunca acham uma receita
func TestExpenseActionsNeverFindAnIncome(t *testing.T) {
	ctx := context.Background()
	for _, id := range []string{"rec-2", "sal-A@2026-12-05"} {
		cases := map[string]func(*ledger.Service) error{
			"separar":  func(s *ledger.Service) error { _, err := s.Reserve(ctx, id, "userA", 100); return err },
			"pagar":    func(s *ledger.Service) error { _, err := s.Pay(ctx, id, 100); return err },
			"desfazer": func(s *ledger.Service) error { _, err := s.Undo(ctx, id); return err },
			"editar": func(s *ledger.Service) error {
				_, err := s.EditExpense(ctx, id, domain.ScopeOnlyThis, salaryEdit(100, "2026-12-05"))
				return err
			},
			"excluir": func(s *ledger.Service) error { return s.DeleteExpense(ctx, id, domain.ScopeOnlyThis) },
		}
		for name, do := range cases {
			t.Run(id+"/"+name, func(t *testing.T) {
				svc, f := setup(t)
				assert.ErrorIs(t, do(svc), ledger.ErrNotFound)
				assert.Empty(t, f.commits)
			})
		}
	}
}

func TestEditIncomeLocksTheCategory(t *testing.T) {
	svc, f := setup(t)
	_, err := svc.EditIncome(context.Background(), "rec-2", domain.ScopeOnlyThis, domain.ExpenseEdit{
		Amount: 90000, Date: domain.MustDate("2026-12-12"), Name: "Freela", CategoryID: "freela", ResponsibleUserID: "userB",
	})
	require.NoError(t, err)
	require.Len(t, f.commits[0].Categories, 1)
	assert.Equal(t, "freela", f.commits[0].Categories[0].Category.ID)
	assert.Equal(t, int64(610000), incomesOf(t, svc, dec, "userB"))
}

func TestEditIncomeInstallmentsFollowing(t *testing.T) {
	svc, f := setup(t)
	_, err := svc.CreateIncome(context.Background(), domain.NewExpense{
		Frequency: domain.FrequencyInstallment, Amount: 30000, Installments: 3, Date: domain.MustDate("2026-12-10"),
		Name: "Venda", CategoryID: "freela", ResponsibleUserID: "userA",
	})
	require.NoError(t, err)
	second := f.commits[0].Entries[1].Entry
	_, err = svc.EditIncome(context.Background(), second.ID, domain.ScopeThisAndFollowing, domain.ExpenseEdit{
		Amount: 15000, Date: second.Date, Name: "Venda", CategoryID: "freela", ResponsibleUserID: "userA",
	})
	require.NoError(t, err)
	c := f.commits[1]
	require.Len(t, c.Entries, 2, "a 2ª e a 3ª parcela")
	for _, w := range c.Entries {
		assert.Equal(t, store.KindIncome, w.Kind)
		assert.Equal(t, int64(15000), w.Entry.Amount, "o valor da parcela")
	}
	assert.Equal(t, int64(650000+10000), incomesOf(t, svc, dec, "userA"), "a 1ª fica")
	assert.Equal(t, int64(650000+15000), incomesOf(t, svc, jan, "userA"))
}

// "esta e as próximas" leva as registradas seguintes para o modelo novo,
// sem duplicar o mês
func TestEditIncomeFollowingMovesTheRegisteredOnes(t *testing.T) {
	svc, _ := setup(t)
	_, err := svc.EditIncome(context.Background(), "sal-A@2027-02-05", domain.ScopeOnlyThis, salaryEdit(660000, "2027-02-06"))
	require.NoError(t, err)
	_, err = svc.EditIncome(context.Background(), "sal-A@2027-01-05", domain.ScopeThisAndFollowing, salaryEdit(700000, "2027-01-05"))
	require.NoError(t, err)

	mv, err := svc.Month(context.Background(), feb)
	require.NoError(t, err)
	var got []domain.Entry
	for _, e := range mv.Incomes {
		if e.ResponsibleUserID == "userA" {
			got = append(got, e)
		}
	}
	require.Len(t, got, 1, "fevereiro aparece uma vez só")
	assert.Equal(t, "occ#sal-A@2027-02-05", got[0].ID)
	assert.Equal(t, int64(700000), got[0].Amount)
	assert.Equal(t, "2027-02-06", got[0].Date.String(), "a data movida à mão fica")
}

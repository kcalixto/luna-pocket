// Package ledger junta o store e o domínio: lê o estado, monta a lista limpa
// e grava as ações como uma Change só (transações imutáveis + saldo). É a
// camada que os handlers HTTP vão chamar a partir da feature 03.
package ledger

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/kcalixto/luna-pocket/backend/internal/clock"
	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

// ErrNotFound indica que a despesa não existe, foi excluída, ou a fantasma não cai
// na regra do modelo (ou já foi materializada com outro ID).
var ErrNotFound = errors.New("despesa não encontrada")

// Erros da criação de lançamento que dependem do estado.
var (
	// ErrInvalidCategory: a categoria não existe ou foi excluída.
	ErrInvalidCategory = errors.New("categoria inexistente ou excluída")
	// ErrInvalidResponsible: o responsável não é um dos dois usuários.
	ErrInvalidResponsible = errors.New("responsável inválido")
	// ErrInvalidUser: quem separa não é um dos dois usuários.
	ErrInvalidUser = errors.New("usuário inválido")
)

// Store é o que o serviço precisa do store (internal/store.Store cumpre).
type Store interface {
	Categories(ctx context.Context) ([]store.Versioned[domain.Category], error)
	Entries(ctx context.Context, k store.Kind) ([]store.Versioned[domain.Entry], error)
	Recurring(ctx context.Context, k store.Kind) ([]store.Versioned[domain.Recurring], error)
	Withdrawals(ctx context.Context) ([]store.Versioned[domain.Withdrawal], error)
	Transactions(ctx context.Context) ([]domain.Transaction, error)
	Balance(ctx context.Context) (int64, error)
	Commit(ctx context.Context, c store.Change) error
}

// Options configura o serviço.
type Options struct {
	Users []string         // user_ids, para o separado por pessoa
	Now   func() time.Time // relógio (o "hoje" é calculado em São Paulo)
	NewID domain.IDFunc    // IDs das transações novas
}

// Service é o serviço de leitura e escrita do livro.
type Service struct {
	store Store
	opt   Options
}

// New cria o serviço.
func New(s Store, opt Options) *Service { return &Service{store: s, opt: opt} }

// MonthView é o que as telas de um mês precisam: a lista limpa e o saldo.
type MonthView struct {
	Month          domain.Month
	Today          domain.Date
	Expenses       []domain.ExpenseView    // despesas do mês (fantasmas incluídas)
	Incomes        []domain.Entry          // ocorrências de receita do mês
	Withdrawals    []domain.WithdrawalView // saques com data no mês
	Balance        int64                   // saldo materializado (D1: acumulado)
	Composition    domain.BalanceComposition
	ReservedByUser map[string]int64
}

// Month monta a visão do mês.
func (s *Service) Month(ctx context.Context, m domain.Month) (MonthView, error) {
	st, err := s.load(ctx)
	if err != nil {
		return MonthView{}, fmt.Errorf("mês %s: %w", m, err)
	}
	balance, err := s.store.Balance(ctx)
	if err != nil {
		return MonthView{}, fmt.Errorf("mês %s: %w", m, err)
	}
	v := MonthView{Month: m, Today: st.today, Balance: balance}
	for _, e := range domain.OccurrencesInMonth(st.expRec, st.expenses, m) {
		v.Expenses = append(v.Expenses, domain.ViewExpense(e, st.ledger, st.today))
	}
	v.Incomes = domain.OccurrencesInMonth(st.incRec, st.incomes, m)
	all := st.withdrawalViews()
	for _, w := range all {
		if m.Contains(w.Date) {
			v.Withdrawals = append(v.Withdrawals, w)
		}
	}
	registered := st.registeredViews()
	v.Composition = domain.Composition(registered, all)
	v.ReservedByUser = domain.ReservedByUser(s.opt.Users, registered)
	return v, nil
}

// Bills devolve as contas a pagar da pessoa no mês (com as atrasadas e os
// saques pendentes de meses anteriores quando o mês é o atual, D3).
func (s *Service) Bills(ctx context.Context, userID string, m domain.Month) ([]domain.Bill, error) {
	// a home de qualquer um dos dois (feature 12) ou os dois juntos (a
	// Gestão, 13); outro id é recusado
	if userID != domain.AllUsers && !slices.Contains(s.opt.Users, userID) {
		return nil, fmt.Errorf("contas a pagar de %s: %w", userID, ErrInvalidUser)
	}
	st, err := s.load(ctx)
	if err != nil {
		return nil, fmt.Errorf("contas a pagar: %w", err)
	}
	var views []domain.ExpenseView
	for _, e := range domain.OccurrencesBetween(st.expRec, st.expenses, st.firstMonth(m), m) {
		views = append(views, domain.ViewExpense(e, st.ledger, st.today))
	}
	return domain.BillsToPay(userID, m, st.today, views, st.withdrawalViews()), nil
}

// CreateExpense lança uma despesa nova (única, fixa ou parcelada) num Commit
// só, sem transação nem saldo: lançar não mexe no saldo. Devolve quantos
// itens foram gravados (1, ou as N parcelas).
func (s *Service) CreateExpense(ctx context.Context, in domain.NewExpense) (int, error) {
	return s.create(ctx, store.KindExpense, in)
}

// CreateIncome lança uma receita nova: os mesmos campos, regras e frequências
// da despesa, na partição da receita. Receita nunca mexe no saldo.
func (s *Service) CreateIncome(ctx context.Context, in domain.NewExpense) (int, error) {
	return s.create(ctx, store.KindIncome, in)
}

// noun nomeia o tipo nas mensagens de erro.
func noun(k store.Kind) string {
	if k == store.KindIncome {
		return "receita"
	}
	return "despesa"
}

func (s *Service) create(ctx context.Context, k store.Kind, in domain.NewExpense) (int, error) {
	plan, err := domain.PlanExpense(in, clock.Today(s.opt.Now()), s.opt.NewID)
	if err != nil {
		return 0, fmt.Errorf("nova %s: %w", noun(k), err)
	}
	if !slices.Contains(s.opt.Users, in.ResponsibleUserID) {
		return 0, fmt.Errorf("nova %s: %w", noun(k), ErrInvalidResponsible)
	}
	cat, err := s.liveCategory(ctx, in.CategoryID)
	if err != nil {
		return 0, fmt.Errorf("nova %s: %w", noun(k), err)
	}
	// a categoria vai junto, com a versão lida: excluir a categoria entre a
	// leitura e a gravação (que também trava a versão) vira conflito, e o
	// lançamento nunca cai numa categoria excluída
	c := store.Change{Categories: []store.CategoryWrite{{Category: cat.Value, Version: cat.Version}}}
	for _, e := range plan.Entries {
		c.Entries = append(c.Entries, store.EntryWrite{Kind: k, Entry: e})
	}
	if plan.Recurring != nil {
		c.Recurring = []store.RecurringWrite{{Kind: k, Recurring: *plan.Recurring}}
	}
	if err := s.commit(ctx, c); err != nil {
		return 0, fmt.Errorf("nova %s: %w", noun(k), err)
	}
	return len(c.Entries) + len(c.Recurring), nil
}

// liveCategory acha a categoria, que precisa existir e não ter sido excluída.
func (s *Service) liveCategory(ctx context.Context, id string) (store.Versioned[domain.Category], error) {
	cats, err := s.store.Categories(ctx)
	if err != nil {
		return store.Versioned[domain.Category]{}, fmt.Errorf("carregando categorias: %w", err)
	}
	for _, c := range cats {
		if c.Value.ID == id && !c.Value.Deleted {
			return c, nil
		}
	}
	return store.Versioned[domain.Category]{}, ErrInvalidCategory
}

// Balance é o saldo materializado (D1: acumulado até hoje), para a prévia das
// folhas e a pílula de saldo.
func (s *Service) Balance(ctx context.Context) (int64, error) {
	b, err := s.store.Balance(ctx)
	if err != nil {
		return 0, fmt.Errorf("saldo: %w", err)
	}
	return b, nil
}

// Reserve separa a despesa. Uma fantasma é materializada na mesma escrita
// com ID determinístico, então duas separações simultâneas conflitam.
func (s *Service) Reserve(ctx context.Context, expenseID, userID string, amount int64) (domain.ExpenseView, error) {
	if !slices.Contains(s.opt.Users, userID) {
		return domain.ExpenseView{}, fmt.Errorf("despesa %s: %w", expenseID, ErrInvalidUser)
	}
	return s.act(ctx, expenseID, func(v domain.ExpenseView, today domain.Date) (domain.Transaction, error) {
		return domain.Reserve(v, userID, amount, today, s.opt.NewID)
	})
}

// Pay paga a despesa separada.
func (s *Service) Pay(ctx context.Context, expenseID string, amount int64) (domain.ExpenseView, error) {
	return s.act(ctx, expenseID, func(v domain.ExpenseView, today domain.Date) (domain.Transaction, error) {
		return domain.Pay(v, amount, today, s.opt.NewID)
	})
}

// Undo desfaz o passo mais avançado. O estorno tem ID "rev#<original>":
// desfazer a mesma transação duas vezes esbarra na condição de escrita.
func (s *Service) Undo(ctx context.Context, expenseID string) (domain.ExpenseView, error) {
	return s.act(ctx, expenseID, func(v domain.ExpenseView, today domain.Date) (domain.Transaction, error) {
		tx, err := domain.Undo(v, today, s.opt.NewID)
		tx.ID = "rev#" + tx.ReversesID
		return tx, err
	})
}

// act acha a despesa, aplica a ação do domínio e grava a despesa (trava de
// versão, ou criação se for a materialização) junto com a transação.
func (s *Service) act(ctx context.Context, expenseID string, do func(domain.ExpenseView, domain.Date) (domain.Transaction, error)) (domain.ExpenseView, error) {
	st, err := s.load(ctx)
	if err != nil {
		return domain.ExpenseView{}, fmt.Errorf("despesa %s: %w", expenseID, err)
	}
	entry, version, err := st.find(store.KindExpense, expenseID)
	if err != nil {
		return domain.ExpenseView{}, fmt.Errorf("despesa %s: %w", expenseID, err)
	}
	var c store.Change
	st.lockTemplate(store.KindExpense, &c, entry)
	if entry.IsGhost() {
		entry = domain.Materialize(entry)
	}
	tx, err := do(domain.ViewExpense(entry, st.ledger, st.today), st.today)
	if err != nil {
		return domain.ExpenseView{}, fmt.Errorf("despesa %s: %w", expenseID, err)
	}
	c.Entries = []store.EntryWrite{{Kind: store.KindExpense, Entry: entry, Version: version}}
	c.Transactions = []domain.Transaction{tx}
	err = s.commit(ctx, c)
	if err != nil {
		return domain.ExpenseView{}, fmt.Errorf("despesa %s: %w", expenseID, err)
	}
	return domain.ViewExpense(entry, domain.NewLedger(append(st.txs, tx)), st.today), nil
}

// EditExpense edita a despesa com o alcance pedido, num Commit só e sem
// transação: editar não mexe no saldo. As despesas e os modelos lidos vão com
// a versão (os novos, com 0) e a categoria vai travada, como ao lançar.
// Devolve a despesa editada (com o ID novo, se era fantasma).
func (s *Service) EditExpense(ctx context.Context, expenseID string, scope domain.Scope, in domain.ExpenseEdit) (domain.ExpenseView, error) {
	e, st, err := s.edit(ctx, store.KindExpense, expenseID, scope, in)
	if err != nil {
		return domain.ExpenseView{}, err
	}
	return domain.ViewExpense(e, st.ledger, st.today), nil
}

// EditIncome edita a receita com as mesmas regras da despesa. Devolve a
// receita editada (com o ID novo, se era fantasma).
func (s *Service) EditIncome(ctx context.Context, incomeID string, scope domain.Scope, in domain.ExpenseEdit) (domain.Entry, error) {
	e, _, err := s.edit(ctx, store.KindIncome, incomeID, scope, in)
	return e, err
}

func (s *Service) edit(ctx context.Context, k store.Kind, id string, scope domain.Scope, in domain.ExpenseEdit) (domain.Entry, *state, error) {
	st, err := s.load(ctx)
	if err != nil {
		return domain.Entry{}, nil, fmt.Errorf("editar %s: %w", id, err)
	}
	kd := st.of(k)
	target, _, err := st.find(k, id)
	if err != nil {
		return domain.Entry{}, nil, fmt.Errorf("editar %s: %w", id, err)
	}
	plan, err := domain.PlanEditExpense(target, scope, st.template(k, target), kd.entries, in, s.opt.NewID)
	if err != nil {
		return domain.Entry{}, nil, fmt.Errorf("editar %s: %w", id, err)
	}
	if !slices.Contains(s.opt.Users, in.ResponsibleUserID) {
		return domain.Entry{}, nil, fmt.Errorf("editar %s: %w", id, ErrInvalidResponsible)
	}
	cat, err := s.liveCategory(ctx, in.CategoryID)
	if err != nil {
		return domain.Entry{}, nil, fmt.Errorf("editar %s: %w", id, err)
	}
	c := store.Change{Categories: []store.CategoryWrite{{Category: cat.Value, Version: cat.Version}}}
	for _, e := range plan.Entries {
		c.Entries = append(c.Entries, store.EntryWrite{Kind: k, Entry: e, Version: kd.versions[e.ID]})
	}
	for _, r := range plan.Recurring {
		c.Recurring = append(c.Recurring, store.RecurringWrite{Kind: k, Recurring: r, Version: kd.recVersions[r.ID]})
	}
	st.lockTemplate(k, &c, target)
	if err := s.commit(ctx, c); err != nil {
		return domain.Entry{}, nil, fmt.Errorf("editar %s: %w", id, err)
	}
	return plan.Target, st, nil
}

// DeleteExpense exclui a despesa com o alcance pedido, num Commit só: as
// registradas são marcadas como excluídas (nada é apagado), a fantasma ganha
// a exceção, o modelo é encerrado e cada separação ou pagamento vivo ganha o
// estorno ("rev#<original>"), com o saldo na mesma escrita.
func (s *Service) DeleteExpense(ctx context.Context, expenseID string, scope domain.Scope) error {
	return s.delete(ctx, store.KindExpense, expenseID, scope)
}

// DeleteIncome exclui a receita com o alcance pedido. Receita não tem estado
// nem transação: a vista dela é sempre pendente, então "esta e as próximas"
// leva todas as seguintes, e nenhum estorno é lançado.
func (s *Service) DeleteIncome(ctx context.Context, incomeID string, scope domain.Scope) error {
	return s.delete(ctx, store.KindIncome, incomeID, scope)
}

func (s *Service) delete(ctx context.Context, k store.Kind, id string, scope domain.Scope) error {
	st, err := s.load(ctx)
	if err != nil {
		return fmt.Errorf("excluir %s: %w", id, err)
	}
	kd := st.of(k)
	target, _, err := st.find(k, id)
	if err != nil {
		return fmt.Errorf("excluir %s: %w", id, err)
	}
	views := st.registeredViewsOf(k)
	plan, err := domain.PlanDeleteExpense(domain.ViewExpense(target, kd.ledger, st.today), scope, st.template(k, target), views)
	if err != nil {
		return fmt.Errorf("excluir %s: %w", id, err)
	}
	var c store.Change
	for _, del := range plan.DeleteIDs {
		for _, v := range views {
			if v.ID != del {
				continue
			}
			e := v.Entry
			e.Deleted = true
			c.Entries = append(c.Entries, store.EntryWrite{Kind: k, Entry: e, Version: kd.versions[del]})
			for _, tx := range domain.DeleteExpense(v, st.today, s.opt.NewID) {
				tx.ID = "rev#" + tx.ReversesID
				c.Transactions = append(c.Transactions, tx)
			}
		}
	}
	if plan.Exception != nil {
		c.Entries = append(c.Entries, store.EntryWrite{Kind: k, Entry: *plan.Exception})
	}
	if plan.Close != nil {
		c.Recurring = []store.RecurringWrite{{Kind: k, Recurring: *plan.Close, Version: kd.recVersions[plan.Close.ID]}}
	}
	st.lockTemplate(k, &c, target)
	if err := s.commit(ctx, c); err != nil {
		return fmt.Errorf("excluir %s: %w", id, err)
	}
	return nil
}

// lockTemplate trava a versão do modelo quando uma fantasma vai ser gravada
// (regravando o modelo igual, como a categoria ao lançar): um "esta e as
// próximas" simultâneo reponta as registradas do modelo, e a gravada agora
// ficaria no modelo antigo ao lado da fantasma do novo. Com a trava, um dos
// dois recebe conflito. Não repete o modelo que a Change já grava.
func (st *state) lockTemplate(k store.Kind, c *store.Change, e domain.Entry) {
	if !e.IsGhost() {
		return
	}
	for _, w := range c.Recurring {
		if w.Recurring.ID == e.RecurringID {
			return
		}
	}
	if tpl := st.template(k, e); tpl != nil {
		c.Recurring = append(c.Recurring, store.RecurringWrite{Kind: k, Recurring: *tpl, Version: st.of(k).recVersions[tpl.ID]})
	}
}

// template é o modelo da fixa (nil nas demais, ou se não achar).
func (st *state) template(k store.Kind, e domain.Entry) *domain.Recurring {
	if e.RecurringID == "" {
		return nil
	}
	for _, r := range st.of(k).rec {
		if r.ID == e.RecurringID {
			return &r
		}
	}
	return nil
}

// state é tudo o que foi lido para uma operação.
type state struct {
	today          domain.Date
	expenses       []domain.Entry
	versions       map[string]int
	recVersions    map[string]int // modelos de despesa
	incomes        []domain.Entry
	incVersions    map[string]int
	incRecVersions map[string]int // modelos de receita
	expRec, incRec []domain.Recurring
	withdrawals    []domain.Withdrawal
	wdVersions     map[string]int
	txs            []domain.Transaction
	ledger         domain.Ledger
}

func (s *Service) load(ctx context.Context) (*state, error) {
	st := &state{
		today:    clock.Today(s.opt.Now()),
		versions: map[string]int{}, recVersions: map[string]int{},
		incVersions: map[string]int{}, incRecVersions: map[string]int{}, wdVersions: map[string]int{},
	}
	exp, err := s.store.Entries(ctx, store.KindExpense)
	if err != nil {
		return nil, fmt.Errorf("carregando despesas: %w", err)
	}
	for _, v := range exp {
		st.expenses = append(st.expenses, v.Value)
		st.versions[v.Value.ID] = v.Version
	}
	inc, err := s.store.Entries(ctx, store.KindIncome)
	if err != nil {
		return nil, fmt.Errorf("carregando receitas: %w", err)
	}
	for _, v := range inc {
		st.incomes = append(st.incomes, v.Value)
		st.incVersions[v.Value.ID] = v.Version
	}
	for _, k := range []store.Kind{store.KindExpense, store.KindIncome} {
		rec, err := s.store.Recurring(ctx, k)
		if err != nil {
			return nil, fmt.Errorf("carregando modelos: %w", err)
		}
		for _, v := range rec {
			if k == store.KindExpense {
				st.expRec = append(st.expRec, v.Value)
				st.recVersions[v.Value.ID] = v.Version
			} else {
				st.incRec = append(st.incRec, v.Value)
				st.incRecVersions[v.Value.ID] = v.Version
			}
		}
	}
	wds, err := s.store.Withdrawals(ctx)
	if err != nil {
		return nil, fmt.Errorf("carregando saques: %w", err)
	}
	for _, v := range wds {
		st.withdrawals = append(st.withdrawals, v.Value)
		st.wdVersions[v.Value.ID] = v.Version
	}
	if st.txs, err = s.store.Transactions(ctx); err != nil {
		return nil, fmt.Errorf("carregando transações: %w", err)
	}
	st.ledger = domain.NewLedger(st.txs)
	return st, nil
}

// kindData é o que foi lido de um tipo (despesa ou receita). O ledger da
// receita é vazio: receita nunca tem transação, então a vista dela é sempre
// pendente.
type kindData struct {
	entries     []domain.Entry
	rec         []domain.Recurring
	versions    map[string]int
	recVersions map[string]int
	ledger      domain.Ledger
}

func (st *state) of(k store.Kind) kindData {
	if k == store.KindIncome {
		return kindData{st.incomes, st.incRec, st.incVersions, st.incRecVersions, domain.NewLedger(nil)}
	}
	return kindData{st.expenses, st.expRec, st.versions, st.recVersions, st.ledger}
}

// find acha um lançamento registrado (não excluído) do tipo, ou uma fantasma
// pelo ID "<recurring_id>@<data>" (ou a ocorrência já gravada dela). Devolve
// a versão lida (0 para fantasma).
func (st *state) find(k store.Kind, id string) (domain.Entry, int, error) {
	kd := st.of(k)
	for _, e := range kd.entries {
		if e.ID == id && !e.Deleted {
			return e, kd.versions[id], nil
		}
	}
	at := strings.LastIndex(id, "@")
	if at < 0 {
		return domain.Entry{}, 0, ErrNotFound
	}
	date, err := domain.ParseDate(id[at+1:])
	if err != nil {
		return domain.Entry{}, 0, ErrNotFound
	}
	// a fantasma já foi gravada (pelo outro, ou numa aba velha): a ação vale
	// para a registrada, que responde com o estado dela (ex.: not_pending)
	if occ := domain.OccurrenceID(id[:at], date); occ != id {
		for _, e := range kd.entries {
			if e.ID == occ && !e.Deleted {
				return e, kd.versions[occ], nil
			}
		}
	}
	for _, e := range domain.OccurrencesInMonth(kd.rec, kd.entries, date.Month()) {
		if e.IsGhost() && e.ID == id {
			return e, 0, nil
		}
	}
	return domain.Entry{}, 0, ErrNotFound
}

// withdrawalViews: os saques não excluídos, com o que voltou e o que falta.
func (st *state) withdrawalViews() []domain.WithdrawalView {
	out := make([]domain.WithdrawalView, 0, len(st.withdrawals))
	for _, w := range st.withdrawals {
		if !w.Deleted {
			out = append(out, domain.ViewWithdrawal(w, st.ledger))
		}
	}
	return out
}

// registeredViews: todas as despesas registradas não excluídas (as fantasmas
// não têm transação, então não mudam composição nem separado por pessoa).
// leftovers são as sobras disponíveis para um saque sem devolução (feature 20).
func (st *state) leftovers() int64 {
	return domain.AvailableLeftovers(st.registeredViews(), st.withdrawalViews())
}

func (st *state) registeredViews() []domain.ExpenseView {
	return st.registeredViewsOf(store.KindExpense)
}

func (st *state) registeredViewsOf(k store.Kind) []domain.ExpenseView {
	kd := st.of(k)
	var out []domain.ExpenseView
	for _, e := range kd.entries {
		if !e.Deleted {
			out = append(out, domain.ViewExpense(e, kd.ledger, st.today))
		}
	}
	return out
}

// firstMonth é o mês mais antigo com despesa (registrada ou modelo), para
// as atrasadas de meses anteriores; nunca depois de m.
func (st *state) firstMonth(m domain.Month) domain.Month {
	first := m
	for _, e := range st.expenses {
		if e.Date.Month().Before(first) {
			first = e.Date.Month()
		}
	}
	for _, r := range st.expRec {
		if r.StartDate.Month().Before(first) {
			first = r.StartDate.Month()
		}
	}
	return first
}

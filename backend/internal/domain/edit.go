package domain

// ExpenseEdit é o que o formulário "Editar despesa" manda. A frequência e o
// número de parcelas não mudam (decisão do dono, 2026-12-17); na parcelada,
// Amount é o valor da parcela.
type ExpenseEdit struct {
	Amount            int64
	Date              Date
	Name              string
	Description       string
	CategoryID        string
	ResponsibleUserID string
}

// EditPlan é o que a edição grava. Editar não lança transação: o saldo não muda.
type EditPlan struct {
	Target    Entry       // a despesa editada como fica (fantasma, se o modelo mudou no lugar)
	Entries   []Entry     // registradas a gravar (a fantasma "só esta" sai materializada)
	Recurring []Recurring // o modelo encerrado e o novo, ou o editado no lugar
}

// PlanEditExpense valida a edição e decide o que gravar. tpl é o modelo da
// fixa (nil nas demais); registered são as despesas registradas (inclusive as
// excluídas, que servem de exceção). Não confere categoria nem responsável
// (precisam do estado); isso fica no ledger.
//
//   - única, ou "só esta": só a alvo (a fantasma é materializada, e a
//     occurrence_date não muda mesmo que a data mude);
//   - fixa, "esta e as próximas": o modelo termina na véspera e nasce um novo
//     (na 1ª ocorrência, o modelo muda no lugar). As registradas seguintes
//     passam para o modelo novo, com a occurrence_date pela regra nova: senão a
//     fantasma nova duplicaria uma separada ou ressuscitaria uma excluída. A
//     data pode mudar o dia, nunca o mês (ErrDateOutsideMonth): com o mês
//     mudando, a série duplicaria num mês e, na edição no lugar, o ID de uma
//     ocorrência passaria a ser o da do mês seguinte;
//   - parcelada, "esta e as próximas": a parcela e as seguintes, com o valor
//     novo e, se a data mudou, datas mensais a partir dela.
//
// A data vem preenchida no formulário: sem mudar, ela não reancora nada (a
// regra fica no dia de antes e as datas movidas à mão ficam).
//
// "Esta e as próximas" vale também para as separadas e pagas (decisão do dono).
func PlanEditExpense(target Entry, scope Scope, tpl *Recurring, registered []Entry, in ExpenseEdit, newID IDFunc) (EditPlan, error) {
	name, desc, err := validateFields(in.Amount, in.Date, in.Name, in.Description)
	if err != nil {
		return EditPlan{}, err
	}
	in.Name, in.Description = name, desc
	if target.Frequency != FrequencySingle && scope != ScopeOnlyThis && scope != ScopeThisAndFollowing {
		return EditPlan{}, ErrInvalidScope
	}
	following := target.Frequency != FrequencySingle && scope == ScopeThisAndFollowing
	switch {
	case following && target.RecurringID != "":
		if tpl == nil {
			return EditPlan{}, ErrMissingRecurring
		}
		return editFollowingFixed(target, *tpl, registered, in, newID)
	case following && target.SeriesID != "":
		return editFollowingInstallments(target, registered, in), nil
	}
	e := target
	if e.IsGhost() {
		e = Materialize(e)
	}
	e = applyEdit(e, in)
	e.Date = in.Date
	return EditPlan{Target: e, Entries: []Entry{e}}, nil
}

func editFollowingFixed(target Entry, tpl Recurring, registered []Entry, in ExpenseEdit, newID IDFunc) (EditPlan, error) {
	from := target.OccurrenceDate
	moved := in.Date.Compare(target.Date) != 0
	start := from // sem mudar a data, a regra continua no dia de antes
	if moved {
		if !in.Date.Month().Equal(from.Month()) {
			return EditPlan{}, ErrDateOutsideMonth
		}
		start = in.Date
	}
	next := Recurring{
		ID: newID(), Name: in.Name, Description: in.Description, CategoryID: in.CategoryID,
		Amount: in.Amount, ResponsibleUserID: in.ResponsibleUserID, StartDate: start, EndDate: tpl.EndDate,
	}
	var plan EditPlan
	if from.Compare(tpl.StartDate) == 0 {
		// 1ª ocorrência: um modelo encerrado antes de começar ficaria vazio
		next.ID = tpl.ID
		plan.Recurring = []Recurring{next}
	} else {
		plan.Recurring = []Recurring{SplitRecurring(tpl, from), next}
	}

	plan.Target = ghost(next, start)
	for _, r := range registered {
		if r.RecurringID != tpl.ID || r.OccurrenceDate.Before(from) {
			continue
		}
		occ := addMonths(start.Month(), monthsBetween(from.Month(), r.OccurrenceDate.Month())).Day(start.Day())
		r = applyEdit(r, in)
		r.RecurringID, r.OccurrenceDate = next.ID, occ
		if moved {
			r.Date = occ
		}
		plan.Entries = append(plan.Entries, r)
		if r.ID == target.ID {
			plan.Target = r
		}
	}
	return plan, nil
}

func editFollowingInstallments(target Entry, registered []Entry, in ExpenseEdit) EditPlan {
	moved := in.Date.Compare(target.Date) != 0
	t := applyEdit(target, in)
	t.Date = in.Date
	plan := EditPlan{Target: t, Entries: []Entry{t}}
	for _, r := range registered {
		if r.ID == target.ID || r.Deleted || r.SeriesID != target.SeriesID {
			continue
		}
		var k int
		switch {
		case r.Installment != nil && target.Installment != nil:
			k = r.Installment.N - target.Installment.N
		case r.Date.After(target.Date):
			k = monthsBetween(target.Date.Month(), r.Date.Month())
		}
		if k <= 0 {
			continue
		}
		r = applyEdit(r, in)
		if moved {
			r.Date = addMonths(in.Date.Month(), k).Day(in.Date.Day())
		}
		plan.Entries = append(plan.Entries, r)
	}
	return plan
}

// applyEdit troca os campos editáveis menos a data (cada caso decide a sua).
func applyEdit(e Entry, in ExpenseEdit) Entry {
	e.Amount = in.Amount
	e.Name = in.Name
	e.Description = in.Description
	e.CategoryID = in.CategoryID
	e.ResponsibleUserID = in.ResponsibleUserID
	return e
}

func addMonths(m Month, k int) Month {
	for range k {
		m = m.Next()
	}
	return m
}

// monthsBetween conta os meses de a até b (0 se b não é depois de a).
func monthsBetween(a, b Month) int {
	n := 0
	for ; a.Before(b); a = a.Next() {
		n++
	}
	return n
}

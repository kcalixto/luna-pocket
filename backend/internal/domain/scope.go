package domain

// Scope é o alcance de editar ou excluir um lançamento recorrente.
type Scope string

// Alcances. "Esta e as próximas" ao excluir só leva as NÃO finalizadas
// (pendentes); separadas e pagas ficam.
const (
	ScopeOnlyThis         Scope = "only_this"
	ScopeThisAndFollowing Scope = "this_and_following"
)

// SplitRecurring encerra o modelo na véspera de `from`. É a base de "esta e
// as próximas": ao editar, quem chama cria um modelo novo a partir de `from`;
// ao excluir, não cria nada. As ocorrências passadas não mudam.
func SplitRecurring(tpl Recurring, from Date) Recurring {
	tpl.EndDate = from.AddDays(-1)
	return tpl
}

// DeletePlan é o que excluir muda. Quem chama aplica tudo junto, estornando
// (DeleteExpense) as registradas que tiverem movimento.
type DeletePlan struct {
	DeleteIDs []string   // registradas a marcar como excluídas
	Exception *Entry     // "só esta" numa fantasma: registro de exclusão
	Close     *Recurring // modelo encerrado ("esta e as próximas" numa fixa)
}

// PlanDeleteExpense decide o que excluir. tpl é o modelo da fixa (nil nas
// demais); registered são as despesas registradas que podem ser afetadas
// (as da mesma série ou modelo; outras são ignoradas).
func PlanDeleteExpense(target ExpenseView, scope Scope, tpl *Recurring, registered []ExpenseView) DeletePlan {
	var plan DeletePlan
	if !target.IsGhost() {
		plan.DeleteIDs = append(plan.DeleteIDs, target.ID)
	}

	switch {
	case scope == ScopeThisAndFollowing && target.RecurringID != "" && tpl != nil:
		closed := SplitRecurring(*tpl, target.OccurrenceDate)
		plan.Close = &closed
		for _, v := range registered {
			if v.ID != target.ID && v.RecurringID == target.RecurringID && !v.Deleted &&
				v.OccurrenceDate.After(target.OccurrenceDate) && v.Status == StatusPending {
				plan.DeleteIDs = append(plan.DeleteIDs, v.ID)
			}
		}
	case scope == ScopeThisAndFollowing && target.SeriesID != "":
		for _, v := range registered {
			if v.ID != target.ID && v.SeriesID == target.SeriesID && !v.Deleted &&
				v.Date.After(target.Date) && v.Status == StatusPending {
				plan.DeleteIDs = append(plan.DeleteIDs, v.ID)
			}
		}
	case target.IsGhost():
		ex := target.Entry
		ex.Deleted = true
		plan.Exception = &ex
	}
	return plan
}

// FollowingInstallments devolve os IDs da parcela escolhida e das seguintes
// registradas da mesma compra, por data. "Esta e as próximas" numa parcelada
// atualiza ou exclui em lote a partir delas.
func FollowingInstallments(target ExpenseView, registered []ExpenseView) []string {
	out := []string{target.ID}
	for _, v := range registered {
		if v.ID != target.ID && v.SeriesID != "" && v.SeriesID == target.SeriesID && !v.Deleted && v.Date.After(target.Date) {
			out = append(out, v.ID)
		}
	}
	return out
}

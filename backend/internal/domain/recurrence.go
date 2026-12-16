package domain

import "sort"

// GhostID é o identificador estável de uma ocorrência fantasma: o front usa
// para agir sobre ela, e o store a materializa na primeira ação.
func GhostID(recurringID string, occurrence Date) string {
	return recurringID + "@" + occurrence.String()
}

// IsGhost diz se o lançamento é uma ocorrência fantasma (não gravada).
func (e Entry) IsGhost() bool { return e.Ghost }

// OccurrenceID é o ID da ocorrência registrada que substitui a fantasma.
// Determinístico de propósito: duas materializações simultâneas da mesma
// ocorrência (separar e editar "só esta", por exemplo) batem na mesma chave
// e uma delas recebe conflito (ADR 0005).
func OccurrenceID(recurringID string, occurrence Date) string {
	return "occ#" + GhostID(recurringID, occurrence)
}

// Materialize transforma uma fantasma em ocorrência registrada, com ID
// OccurrenceID e o mesmo RecurringID + OccurrenceDate (que suprimem a
// fantasma). O store grava a registrada (como item novo) na mesma escrita
// da ação sobre ela.
func Materialize(e Entry) Entry {
	e.ID = OccurrenceID(e.RecurringID, e.OccurrenceDate)
	e.Ghost = false
	return e
}

// OccurrencesInMonth é OccurrencesBetween de um mês só.
func OccurrencesInMonth(templates []Recurring, registered []Entry, m Month) []Entry {
	return OccurrencesBetween(templates, registered, m, m)
}

// OccurrencesBetween junta os lançamentos registrados com as ocorrências
// fantasma dos modelos fixos, de from a to (inclusive), ordenados por data:
//   - o mês de um lançamento é o da sua Date;
//   - a fantasma é descartada quando existe um registrado com o mesmo
//     RecurringID e OccurrenceDate (inclusive excluído ou com a data mudada);
//   - registrados excluídos não aparecem.
func OccurrencesBetween(templates []Recurring, registered []Entry, from, to Month) []Entry {
	type key struct {
		recurringID string
		occurrence  Date
	}
	replaced := make(map[key]bool)
	var out []Entry
	for _, e := range registered {
		if e.RecurringID != "" {
			replaced[key{e.RecurringID, e.OccurrenceDate}] = true
		}
		if !e.Deleted && inRange(e.Date.Month(), from, to) {
			out = append(out, e)
		}
	}

	for _, tpl := range templates {
		m := from
		if tpl.StartDate.Month().After(m) {
			m = tpl.StartDate.Month()
		}
		for ; !to.Before(m); m = m.Next() {
			date := m.Day(tpl.StartDate.Day())
			if date.Before(tpl.StartDate) || (!tpl.EndDate.IsZero() && date.After(tpl.EndDate)) {
				continue
			}
			if replaced[key{tpl.ID, date}] {
				continue
			}
			out = append(out, ghost(tpl, date))
		}
	}

	sort.SliceStable(out, func(i, j int) bool {
		if c := out[i].Date.Compare(out[j].Date); c != 0 {
			return c < 0
		}
		return out[i].ID < out[j].ID
	})
	return out
}

func ghost(tpl Recurring, date Date) Entry {
	return Entry{
		ID: GhostID(tpl.ID, date), Date: date, Name: tpl.Name, Description: tpl.Description,
		Frequency: FrequencyFixed, CategoryID: tpl.CategoryID, Amount: tpl.Amount,
		ResponsibleUserID: tpl.ResponsibleUserID, RecurringID: tpl.ID, OccurrenceDate: date, Ghost: true,
	}
}

func inRange(m, from, to Month) bool { return !m.Before(from) && !to.Before(m) }

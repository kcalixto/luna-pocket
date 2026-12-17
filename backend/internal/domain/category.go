package domain

// CategoryRefs é tudo o que pode apontar para uma categoria: lançamentos
// registrados (despesas e receitas), modelos fixos e saques. Porta de
// lancamentosDaCategoria / moverLancamentos do dominio.mjs.
type CategoryRefs struct {
	Entries     []Entry
	Recurring   []Recurring
	Withdrawals []Withdrawal
}

// Len é quantos itens há (para o mover dividir em lotes).
func (r CategoryRefs) Len() int {
	return len(r.Entries) + len(r.Recurring) + len(r.Withdrawals)
}

// Usage é o número de lançamentos da categoria, o que a tela mostra e o que
// bloqueia a exclusão: registrados não excluídos (cada parcela e ocorrência
// materializada), saques e modelos fixos (1 cada). Fantasma não conta: é
// infinita e herda a categoria do modelo.
func (r CategoryRefs) Usage(categoryID string) int {
	n := 0
	for _, e := range r.Entries {
		if e.CategoryID == categoryID && !e.Deleted {
			n++
		}
	}
	for _, m := range r.Recurring {
		if m.CategoryID == categoryID {
			n++
		}
	}
	for _, w := range r.Withdrawals {
		if w.CategoryID == categoryID {
			n++
		}
	}
	return n
}

// CanDelete diz se a categoria pode ser excluída (sem lançamentos).
func (r CategoryRefs) CanDelete(categoryID string) bool {
	return r.Usage(categoryID) == 0
}

// Move devolve só os itens que mudam, já na categoria nova. Leva também os
// excluídos, para nenhuma referência ficar para trás.
func (r CategoryRefs) Move(from, to string) (CategoryRefs, error) {
	if from == to {
		return CategoryRefs{}, ErrSameCategory
	}
	var out CategoryRefs
	for _, e := range r.Entries {
		if e.CategoryID == from {
			e.CategoryID = to
			out.Entries = append(out.Entries, e)
		}
	}
	for _, m := range r.Recurring {
		if m.CategoryID == from {
			m.CategoryID = to
			out.Recurring = append(out.Recurring, m)
		}
	}
	for _, w := range r.Withdrawals {
		if w.CategoryID == from {
			w.CategoryID = to
			out.Withdrawals = append(out.Withdrawals, w)
		}
	}
	return out, nil
}

// Apply devolve as referências com os itens de `changed` trocados pelo ID.
func (r CategoryRefs) Apply(changed CategoryRefs) CategoryRefs {
	out := CategoryRefs{
		Entries:     replaceByID(r.Entries, changed.Entries, func(e Entry) string { return e.ID }),
		Recurring:   replaceByID(r.Recurring, changed.Recurring, func(m Recurring) string { return m.ID }),
		Withdrawals: replaceByID(r.Withdrawals, changed.Withdrawals, func(w Withdrawal) string { return w.ID }),
	}
	return out
}

func replaceByID[T any](base, changed []T, id func(T) string) []T {
	byID := make(map[string]T, len(changed))
	for _, c := range changed {
		byID[id(c)] = c
	}
	out := make([]T, len(base))
	for i, b := range base {
		if c, ok := byID[id(b)]; ok {
			out[i] = c
		} else {
			out[i] = b
		}
	}
	return out
}

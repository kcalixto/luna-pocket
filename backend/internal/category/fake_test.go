package category_test

import (
	"context"
	"fmt"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/seed"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

// fakeStore guarda em memória e confere a versão como o Commit real (as
// condições em si estão testadas em internal/store).
type fakeStore struct {
	cats      []store.Versioned[domain.Category]
	entries   map[store.Kind][]store.Versioned[domain.Entry]
	recurring map[store.Kind][]store.Versioned[domain.Recurring]
	wds       []store.Versioned[domain.Withdrawal]
	commits   []store.Change
	// conflictOn faz o Commit de número N (1 = o primeiro) falhar com conflito
	conflictOn int
}

func newFake(d seed.Data) *fakeStore {
	f := &fakeStore{entries: map[store.Kind][]store.Versioned[domain.Entry]{}, recurring: map[store.Kind][]store.Versioned[domain.Recurring]{}}
	for _, c := range d.Categories {
		f.cats = append(f.cats, store.Versioned[domain.Category]{Value: c, Version: 1})
	}
	for _, e := range d.Expenses {
		f.entries[store.KindExpense] = append(f.entries[store.KindExpense], store.Versioned[domain.Entry]{Value: e, Version: 1})
	}
	for _, e := range d.Incomes {
		f.entries[store.KindIncome] = append(f.entries[store.KindIncome], store.Versioned[domain.Entry]{Value: e, Version: 1})
	}
	for _, r := range d.ExpenseRecurring {
		f.recurring[store.KindExpense] = append(f.recurring[store.KindExpense], store.Versioned[domain.Recurring]{Value: r, Version: 1})
	}
	for _, r := range d.IncomeRecurring {
		f.recurring[store.KindIncome] = append(f.recurring[store.KindIncome], store.Versioned[domain.Recurring]{Value: r, Version: 1})
	}
	for _, w := range d.Withdrawals {
		f.wds = append(f.wds, store.Versioned[domain.Withdrawal]{Value: w, Version: 1})
	}
	return f
}

func (f *fakeStore) Categories(context.Context) ([]store.Versioned[domain.Category], error) {
	return append([]store.Versioned[domain.Category]{}, f.cats...), nil
}

func (f *fakeStore) Entries(_ context.Context, k store.Kind) ([]store.Versioned[domain.Entry], error) {
	return append([]store.Versioned[domain.Entry]{}, f.entries[k]...), nil
}

func (f *fakeStore) Recurring(_ context.Context, k store.Kind) ([]store.Versioned[domain.Recurring], error) {
	return append([]store.Versioned[domain.Recurring]{}, f.recurring[k]...), nil
}

func (f *fakeStore) Withdrawals(context.Context) ([]store.Versioned[domain.Withdrawal], error) {
	return append([]store.Versioned[domain.Withdrawal]{}, f.wds...), nil
}

func (f *fakeStore) Commit(_ context.Context, c store.Change) error {
	if n := len(c.Categories) + len(c.Entries) + len(c.Recurring) + len(c.Withdrawals) + len(c.Transactions); n > 100 {
		return fmt.Errorf("%w: %d", store.ErrTooManyItems, n)
	}
	if f.conflictOn == len(f.commits)+1 {
		f.commits = append(f.commits, c)
		return store.ErrConflict
	}
	f.commits = append(f.commits, c)
	for _, w := range c.Categories {
		f.cats = put(f.cats, w.Category, w.Version, func(x domain.Category) string { return x.ID })
	}
	for _, w := range c.Entries {
		f.entries[w.Kind] = put(f.entries[w.Kind], w.Entry, w.Version, func(x domain.Entry) string { return x.ID })
	}
	for _, w := range c.Recurring {
		f.recurring[w.Kind] = put(f.recurring[w.Kind], w.Recurring, w.Version, func(x domain.Recurring) string { return x.ID })
	}
	for _, w := range c.Withdrawals {
		f.wds = put(f.wds, w.Withdrawal, w.Version, func(x domain.Withdrawal) string { return x.ID })
	}
	return nil
}

func put[T any](list []store.Versioned[T], v T, version int, id func(T) string) []store.Versioned[T] {
	for i, it := range list {
		if id(it.Value) == id(v) {
			if it.Version != version {
				panic(fmt.Sprintf("versão lida %d, gravada %d: %s", version, it.Version, id(v)))
			}
			list[i] = store.Versioned[T]{Value: v, Version: version + 1}
			return list
		}
	}
	if version != 0 {
		panic("item novo com versão: " + id(v))
	}
	return append(list, store.Versioned[T]{Value: v, Version: 1})
}

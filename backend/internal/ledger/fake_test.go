package ledger_test

import (
	"context"
	"fmt"
	"sync"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/seed"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

// fakeStore guarda tudo em memória e aplica as mesmas condições do Commit
// real (item novo não pode existir, item lido confere a versão, transação
// nunca sobrescreve). As condições em si estão testadas em internal/store.
type fakeStore struct {
	mu        sync.Mutex
	entries   map[string]store.Versioned[domain.Entry] // kind|id
	recurring map[store.Kind][]domain.Recurring
	// recVersion: versão de cada modelo (1 se ausente)
	recVersion map[string]int
	cats       []domain.Category
	// catVersion: versão de cada categoria (1 se ausente)
	catVersion map[string]int
	// beforeCommit, se definido, roda antes de o Commit conferir as versões
	// (simula outra escrita entre a leitura e a gravação)
	beforeCommit func()
	// calls registra a ordem das leituras de saldo e de transações (ADR 0007)
	calls   []string
	wds     []store.Versioned[domain.Withdrawal]
	txs     map[string]domain.Transaction
	order   []string
	balance int64
	commits []store.Change
	// gate, se definido, segura cada Commit até todos chegarem: prova que as
	// escritas partiram de leituras feitas antes de qualquer gravação
	gate *sync.WaitGroup
}

func newFake(d seed.Data) *fakeStore {
	f := &fakeStore{
		entries:    map[string]store.Versioned[domain.Entry]{},
		recurring:  map[store.Kind][]domain.Recurring{store.KindExpense: d.ExpenseRecurring, store.KindIncome: d.IncomeRecurring},
		cats:       d.Categories,
		catVersion: map[string]int{},
		recVersion: map[string]int{},
		txs:        map[string]domain.Transaction{},
	}
	for _, e := range d.Expenses {
		f.entries[string(store.KindExpense)+"|"+e.ID] = store.Versioned[domain.Entry]{Value: e, Version: 1}
	}
	for _, w := range d.Withdrawals {
		f.wds = append(f.wds, store.Versioned[domain.Withdrawal]{Value: w, Version: 1})
	}
	for _, e := range d.Incomes {
		f.entries[string(store.KindIncome)+"|"+e.ID] = store.Versioned[domain.Entry]{Value: e, Version: 1}
	}
	for _, t := range d.Transactions {
		f.txs[t.ID] = t
		f.order = append(f.order, t.ID)
	}
	f.balance = domain.Balance(domain.NewLedger(d.Transactions))
	return f
}

func (f *fakeStore) Entries(_ context.Context, k store.Kind) ([]store.Versioned[domain.Entry], error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []store.Versioned[domain.Entry]
	for key, v := range f.entries {
		if key[:len(k)] == string(k) && key[len(k)] == '|' {
			out = append(out, v)
		}
	}
	return out, nil
}

func (f *fakeStore) Categories(context.Context) ([]store.Versioned[domain.Category], error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []store.Versioned[domain.Category]
	for _, c := range f.cats {
		out = append(out, store.Versioned[domain.Category]{Value: c, Version: f.versionOf(c.ID)})
	}
	return out, nil
}

func (f *fakeStore) versionOf(categoryID string) int {
	if v, ok := f.catVersion[categoryID]; ok {
		return v
	}
	return 1
}

func (f *fakeStore) Recurring(_ context.Context, k store.Kind) ([]store.Versioned[domain.Recurring], error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []store.Versioned[domain.Recurring]
	for _, r := range f.recurring[k] {
		out = append(out, store.Versioned[domain.Recurring]{Value: r, Version: f.recVersionOf(r.ID)})
	}
	return out, nil
}

func (f *fakeStore) recVersionOf(id string) int {
	if v, ok := f.recVersion[id]; ok {
		return v
	}
	return 1
}

func (f *fakeStore) Withdrawals(context.Context) ([]store.Versioned[domain.Withdrawal], error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]store.Versioned[domain.Withdrawal](nil), f.wds...), nil
}

func (f *fakeStore) Transactions(context.Context) ([]domain.Transaction, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.calls = append(f.calls, "transactions")
	out := make([]domain.Transaction, 0, len(f.order))
	for _, id := range f.order {
		out = append(out, f.txs[id])
	}
	return out, nil
}

func (f *fakeStore) Balance(context.Context) (int64, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.calls = append(f.calls, "balance")
	return f.balance, nil
}

func (f *fakeStore) Commit(_ context.Context, c store.Change) error {
	if f.gate != nil {
		f.gate.Done()
		f.gate.Wait()
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.beforeCommit != nil {
		f.beforeCommit()
	}
	for _, w := range c.Withdrawals {
		i := f.wdIndex(w.Withdrawal.ID)
		if (w.Version == 0 && i >= 0) || (w.Version > 0 && (i < 0 || f.wds[i].Version != w.Version)) {
			return fmt.Errorf("%w: %s", store.ErrConflict, w.Withdrawal.ID)
		}
	}
	for _, w := range c.Categories {
		if w.Version == 0 || f.versionOf(w.Category.ID) != w.Version {
			return fmt.Errorf("%w: %s", store.ErrConflict, w.Category.ID)
		}
	}
	for _, w := range c.Recurring {
		exists := false
		for _, r := range f.recurring[w.Kind] {
			exists = exists || r.ID == w.Recurring.ID
		}
		if (w.Version == 0 && exists) || (w.Version > 0 && (!exists || f.recVersionOf(w.Recurring.ID) != w.Version)) {
			return fmt.Errorf("%w: %s", store.ErrConflict, w.Recurring.ID)
		}
	}
	seen := map[string]bool{}
	for _, w := range c.Entries {
		if seen[w.Entry.ID] {
			return fmt.Errorf("%w: %s", store.ErrDuplicateKey, w.Entry.ID)
		}
		seen[w.Entry.ID] = true
	}
	for _, w := range c.Entries {
		cur, ok := f.entries[string(w.Kind)+"|"+w.Entry.ID]
		if (w.Version == 0 && ok) || (w.Version > 0 && cur.Version != w.Version) {
			return fmt.Errorf("%w: %s", store.ErrConflict, w.Entry.ID)
		}
	}
	for _, t := range c.Transactions {
		if _, ok := f.txs[t.ID]; ok {
			return fmt.Errorf("%w: %s", store.ErrConflict, t.ID)
		}
	}
	// a condição do saldo (feature 20): só passa se ainda for o lido
	if c.ExpectBalance != nil && len(c.Transactions) > 0 && *c.ExpectBalance != f.balance {
		return fmt.Errorf("%w: saldo %d, esperado %d", store.ErrConflict, f.balance, *c.ExpectBalance)
	}
	for _, w := range c.Entries {
		f.entries[string(w.Kind)+"|"+w.Entry.ID] = store.Versioned[domain.Entry]{Value: w.Entry, Version: w.Version + 1}
	}
	for _, w := range c.Recurring {
		recs := append([]domain.Recurring(nil), f.recurring[w.Kind]...)
		replaced := false
		for i := range recs {
			if recs[i].ID == w.Recurring.ID {
				recs[i], replaced = w.Recurring, true
			}
		}
		if !replaced {
			recs = append(recs, w.Recurring)
		}
		f.recurring[w.Kind] = recs
		f.recVersion[w.Recurring.ID] = w.Version + 1
	}
	for _, w := range c.Categories {
		f.catVersion[w.Category.ID] = w.Version + 1
	}
	for _, w := range c.Withdrawals {
		v := store.Versioned[domain.Withdrawal]{Value: w.Withdrawal, Version: w.Version + 1}
		if i := f.wdIndex(w.Withdrawal.ID); i >= 0 {
			f.wds[i] = v
		} else {
			f.wds = append(f.wds, v)
		}
	}
	for _, t := range c.Transactions {
		f.txs[t.ID] = t
		f.order = append(f.order, t.ID)
		f.balance += t.Delta
	}
	f.commits = append(f.commits, c)
	return nil
}

func (f *fakeStore) wdIndex(id string) int {
	for i, w := range f.wds {
		if w.Value.ID == id {
			return i
		}
	}
	return -1
}

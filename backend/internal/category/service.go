// Package category é o cadastro de categorias (lista única de receita,
// despesa e saque): criar, editar, mover lançamentos e excluir, que é
// bloqueado enquanto houver lançamentos (docs/features/05-categorias.md).
package category

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/kcalixto/luna-pocket/backend/internal/domain"
	"github.com/kcalixto/luna-pocket/backend/internal/store"
)

// Erros do cadastro (o handler traduz para HTTP).
var (
	ErrNotFound     = errors.New("categoria não encontrada")
	ErrInvalidName  = errors.New("nome da categoria inválido")
	ErrInvalidColor = errors.New("cor fora da paleta")
	ErrInvalidIcon  = errors.New("ícone fora da lista")
	ErrNameTaken    = errors.New("já existe uma categoria com esse nome")
)

// InUseError recusa excluir uma categoria com lançamentos.
type InUseError struct{ Count int }

func (e *InUseError) Error() string {
	return fmt.Sprintf("categoria com %d lançamentos: mova antes de excluir", e.Count)
}

const (
	maxName     = 40
	maxPerWrite = 100 // limite da TransactWriteItems
)

//go:embed options.json
var optionsJSON []byte

// OptionLists são as cores e ícones aceitos. O front testa contra o mesmo
// arquivo.
type OptionLists struct {
	Colors []string `json:"colors"`
	Icons  []string `json:"icons"`
}

var options = mustOptions()

func mustOptions() OptionLists {
	var o OptionLists
	if err := json.Unmarshal(optionsJSON, &o); err != nil {
		panic(fmt.Sprintf("options.json: %v", err))
	}
	return o
}

// Options devolve as listas canônicas.
func Options() OptionLists { return options }

// Store é o que o serviço usa do store (internal/store.Store cumpre).
type Store interface {
	Categories(ctx context.Context) ([]store.Versioned[domain.Category], error)
	Entries(ctx context.Context, k store.Kind) ([]store.Versioned[domain.Entry], error)
	Recurring(ctx context.Context, k store.Kind) ([]store.Versioned[domain.Recurring], error)
	Withdrawals(ctx context.Context) ([]store.Versioned[domain.Withdrawal], error)
	Commit(ctx context.Context, c store.Change) error
}

// Service é o cadastro de categorias.
type Service struct {
	store Store
	newID func() string
}

// New cria o serviço. newID gera o id de uma categoria nova.
func New(s Store, newID func() string) *Service { return &Service{store: s, newID: newID} }

// View é a categoria com o número de lançamentos que a tela mostra.
type View struct {
	domain.Category
	Count int
}

// Input é o que a pessoa edita.
type Input struct {
	Name  string
	Color string
	Icon  string
}

// List devolve as categorias não excluídas com a contagem, na ordem do
// store (a tela ordena por nome).
func (s *Service) List(ctx context.Context) ([]View, error) {
	cats, err := s.store.Categories(ctx)
	if err != nil {
		return nil, fmt.Errorf("list categories: %w", err)
	}
	refs, err := s.refs(ctx)
	if err != nil {
		return nil, err
	}
	all := refs.all()
	out := make([]View, 0, len(cats))
	for _, c := range cats {
		if !c.Value.Deleted {
			out = append(out, View{Category: c.Value, Count: all.Usage(c.Value.ID)})
		}
	}
	return out, nil
}

// Create grava uma categoria nova.
func (s *Service) Create(ctx context.Context, in Input) (domain.Category, error) {
	cats, err := s.store.Categories(ctx)
	if err != nil {
		return domain.Category{}, fmt.Errorf("create category: %w", err)
	}
	c, err := validate(in, cats, "")
	if err != nil {
		return domain.Category{}, err
	}
	c.ID = s.newID()
	if err := s.store.Commit(ctx, store.Change{Categories: []store.CategoryWrite{{Category: c}}}); err != nil {
		return domain.Category{}, fmt.Errorf("create category: %w", err)
	}
	return c, nil
}

// Update edita nome, cor e ícone.
func (s *Service) Update(ctx context.Context, id string, in Input) (domain.Category, error) {
	cats, err := s.store.Categories(ctx)
	if err != nil {
		return domain.Category{}, fmt.Errorf("update category: %w", err)
	}
	cur, ok := find(cats, id)
	if !ok {
		return domain.Category{}, ErrNotFound
	}
	c, err := validate(in, cats, id)
	if err != nil {
		return domain.Category{}, err
	}
	c.ID = id
	if err := s.store.Commit(ctx, store.Change{Categories: []store.CategoryWrite{{Category: c, Version: cur.Version}}}); err != nil {
		return domain.Category{}, fmt.Errorf("update category: %w", err)
	}
	return c, nil
}

// Move passa para `to` tudo o que aponta para `from` (inclusive os
// excluídos), em gravações de até 100 itens. Devolve quantos lançamentos a
// tela contava em `from`. Conflito no meio deixa o já gravado: repetir
// termina, porque só pega o que ainda está em `from`.
func (s *Service) Move(ctx context.Context, from, to string) (int, error) {
	if from == to {
		return 0, domain.ErrSameCategory
	}
	cats, err := s.store.Categories(ctx)
	if err != nil {
		return 0, fmt.Errorf("move category: %w", err)
	}
	if _, ok := find(cats, from); !ok {
		return 0, ErrNotFound
	}
	if _, ok := find(cats, to); !ok {
		return 0, ErrNotFound
	}
	refs, err := s.refs(ctx)
	if err != nil {
		return 0, err
	}
	count := refs.all().Usage(from)
	writes, err := refs.move(from, to)
	if err != nil {
		return 0, err
	}
	for _, c := range writes {
		if err := s.store.Commit(ctx, c); err != nil {
			return 0, fmt.Errorf("move category: %w", err)
		}
	}
	return count, nil
}

// Delete marca a categoria como excluída (exclusão lógica: a Lambda não
// apaga itens). Recusa com *InUseError se houver lançamentos.
func (s *Service) Delete(ctx context.Context, id string) error {
	cats, err := s.store.Categories(ctx)
	if err != nil {
		return fmt.Errorf("delete category: %w", err)
	}
	cur, ok := find(cats, id)
	if !ok {
		return ErrNotFound
	}
	refs, err := s.refs(ctx)
	if err != nil {
		return err
	}
	if all := refs.all(); !all.CanDelete(id) {
		return &InUseError{Count: all.Usage(id)}
	}
	c := cur.Value
	c.Deleted = true
	if err := s.store.Commit(ctx, store.Change{Categories: []store.CategoryWrite{{Category: c, Version: cur.Version}}}); err != nil {
		return fmt.Errorf("delete category: %w", err)
	}
	return nil
}

func find(cats []store.Versioned[domain.Category], id string) (store.Versioned[domain.Category], bool) {
	for _, c := range cats {
		if c.Value.ID == id && !c.Value.Deleted {
			return c, true
		}
	}
	return store.Versioned[domain.Category]{}, false
}

// validate confere a entrada; self é o id da categoria editada ("" = nova),
// que pode manter o próprio nome.
func validate(in Input, cats []store.Versioned[domain.Category], self string) (domain.Category, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" || utf8.RuneCountInString(name) > maxName {
		return domain.Category{}, ErrInvalidName
	}
	if !slices.Contains(options.Colors, in.Color) {
		return domain.Category{}, ErrInvalidColor
	}
	if !slices.Contains(options.Icons, in.Icon) {
		return domain.Category{}, ErrInvalidIcon
	}
	for _, c := range cats {
		if c.Value.ID != self && !c.Value.Deleted && strings.EqualFold(c.Value.Name, name) {
			return domain.Category{}, ErrNameTaken
		}
	}
	return domain.Category{Name: name, Color: in.Color, Icon: in.Icon}, nil
}

// kindRefs é o que aponta para categorias, separado por tipo (despesa e
// receita moram em partições diferentes), com as versões lidas.
type kindRefs struct {
	refs     map[store.Kind]domain.CategoryRefs
	versions map[string]int // kind|tipo|id
}

var kinds = []store.Kind{store.KindExpense, store.KindIncome}

func (s *Service) refs(ctx context.Context) (kindRefs, error) {
	kr := kindRefs{refs: map[store.Kind]domain.CategoryRefs{}, versions: map[string]int{}}
	for _, k := range kinds {
		var r domain.CategoryRefs
		entries, err := s.store.Entries(ctx, k)
		if err != nil {
			return kr, fmt.Errorf("read entries: %w", err)
		}
		for _, e := range entries {
			r.Entries = append(r.Entries, e.Value)
			kr.versions[string(k)+"|e|"+e.Value.ID] = e.Version
		}
		rec, err := s.store.Recurring(ctx, k)
		if err != nil {
			return kr, fmt.Errorf("read recurring: %w", err)
		}
		for _, m := range rec {
			r.Recurring = append(r.Recurring, m.Value)
			kr.versions[string(k)+"|r|"+m.Value.ID] = m.Version
		}
		kr.refs[k] = r
	}
	wds, err := s.store.Withdrawals(ctx)
	if err != nil {
		return kr, fmt.Errorf("read withdrawals: %w", err)
	}
	// saque não tem tipo: fica junto das despesas, uma vez só
	r := kr.refs[store.KindExpense]
	for _, w := range wds {
		r.Withdrawals = append(r.Withdrawals, w.Value)
		kr.versions["w|"+w.Value.ID] = w.Version
	}
	kr.refs[store.KindExpense] = r
	return kr, nil
}

func (kr kindRefs) all() domain.CategoryRefs {
	var out domain.CategoryRefs
	for _, k := range kinds {
		r := kr.refs[k]
		out.Entries = append(out.Entries, r.Entries...)
		out.Recurring = append(out.Recurring, r.Recurring...)
		out.Withdrawals = append(out.Withdrawals, r.Withdrawals...)
	}
	return out
}

// move monta as gravações (com a versão lida) em lotes de até 100 itens.
func (kr kindRefs) move(from, to string) ([]store.Change, error) {
	var out []store.Change
	var cur store.Change
	n := 0
	flush := func() {
		if n == maxPerWrite {
			out = append(out, cur)
			cur, n = store.Change{}, 0
		}
	}
	for _, k := range kinds {
		moved, err := kr.refs[k].Move(from, to)
		if err != nil {
			return nil, err
		}
		for _, e := range moved.Entries {
			cur.Entries = append(cur.Entries, store.EntryWrite{Kind: k, Entry: e, Version: kr.versions[string(k)+"|e|"+e.ID]})
			n++
			flush()
		}
		for _, m := range moved.Recurring {
			cur.Recurring = append(cur.Recurring, store.RecurringWrite{Kind: k, Recurring: m, Version: kr.versions[string(k)+"|r|"+m.ID]})
			n++
			flush()
		}
		for _, w := range moved.Withdrawals {
			cur.Withdrawals = append(cur.Withdrawals, store.WithdrawalWrite{Withdrawal: w, Version: kr.versions["w|"+w.ID]})
			n++
			flush()
		}
	}
	if n > 0 {
		out = append(out, cur)
	}
	return out, nil
}

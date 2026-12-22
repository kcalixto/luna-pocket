import type { DespesaConta, SaqueConta } from '../../api/despesas'
import type { Receita } from '../../api/receitas'

// Os gráficos por categoria (dominio.mjs graficoDespesas, graficoSaques,
// graficoReceitas; 02-dados.md). Estado, pessoa efetiva, valor efetivo e o
// que voltou e falta do saque vêm prontos da API: aqui só se filtra, agrupa
// e soma (ADR 0004).
export type Fatia = { categoriaId: string; valor: number }

export type StatusDespesa = DespesaConta['status']
// sem-devolucao: os saques das sobras (feature 20), fora de Pendente e de Restituído
export type EstadoSaque = 'pendente' | 'restituido' | 'sem-devolucao'
export type FiltroDespesas = { pessoa?: string; categoria?: string; status?: StatusDespesa }
export type FiltroSaques = { pessoa?: string; categoria?: string; estado?: EstadoSaque }
export type FiltroReceitas = { pessoa?: string; categoria?: string }

// soma por categoria, do maior para o menor; categoria com zero fica de fora
function agrupar<T extends { category_id: string }>(xs: T[], valor: (x: T) => number): Fatia[] {
  const somas = new Map<string, number>()
  for (const x of xs) {
    const v = valor(x)
    if (v) somas.set(x.category_id, (somas.get(x.category_id) ?? 0) + v)
  }
  return [...somas].map(([categoriaId, v]) => ({ categoriaId, valor: v })).sort((a, b) => b.valor - a.valor)
}

const daCategoria = (f: { categoria?: string }) => (x: { category_id: string }) => !f.categoria || x.category_id === f.categoria

// os filtros de cada aba, os mesmos para o anel, a legenda e a folha da
// categoria (feature 21). Pessoa = a efetiva (quem separou, senão o responsável)
const passaDespesa = (f: FiltroDespesas) => (d: DespesaConta) =>
  (!f.pessoa || d.effective_user_id === f.pessoa) && (!f.status || d.status === f.status) && daCategoria(f)(d)
const passaSaque = (f: FiltroSaques) => (s: SaqueConta) =>
  (!f.pessoa || s.responsible_user_id === f.pessoa) && daCategoria(f)(s) && (f.estado !== 'sem-devolucao' || s.from_leftovers === true)
const passaReceita = (f: FiltroReceitas) => (r: Receita) => (!f.pessoa || r.responsible_user_id === f.pessoa) && daCategoria(f)(r)

// Pendente soma o que falta; Restituído, o que já voltou; sem estado, o valor
const valorSaque = (f: FiltroSaques) => (s: SaqueConta) => (f.estado === 'pendente' ? s.remaining : f.estado === 'restituido' ? s.repaid : s.amount)

export function porCategoriaDespesas(despesas: DespesaConta[], f: FiltroDespesas): Fatia[] {
  return agrupar(despesas.filter(passaDespesa(f)), (d) => d.effective_amount)
}

export function porCategoriaSaques(saques: SaqueConta[], f: FiltroSaques): Fatia[] {
  return agrupar(saques.filter(passaSaque(f)), valorSaque(f))
}

// "Cada saque, dividido": os saques que passam nos filtros, por data
export function saquesFiltrados(saques: SaqueConta[], f: FiltroSaques): SaqueConta[] {
  return saques
    .filter((s) => passaSaque(f)(s) && (f.estado !== 'pendente' || s.remaining > 0) && (f.estado !== 'restituido' || s.repaid > 0))
    .sort((a, b) => a.date.localeCompare(b.date))
}

export function porCategoriaReceitas(receitas: Receita[], f: FiltroReceitas): Fatia[] {
  return agrupar(receitas.filter(passaReceita(f)), (r) => r.amount)
}

// A folha da categoria (feature 21): os lançamentos que somam a fatia, por
// data, cada um com o valor que entrou na soma. Valor zero fica de fora, como
// no anel.
export type Lancamento =
  | { tipo: 'despesa'; item: DespesaConta; valor: number }
  | { tipo: 'saque'; item: SaqueConta; valor: number }
  | { tipo: 'receita'; item: Receita; valor: number }
export type Recorte = { aba: 'despesas'; filtro: FiltroDespesas } | { aba: 'saques'; filtro: FiltroSaques } | { aba: 'receitas'; filtro: FiltroReceitas }
type Dados = { despesas: DespesaConta[]; saques: SaqueConta[]; receitas: Receita[] }

export function lancamentosDaCategoria(dados: Dados, r: Recorte, categoriaId: string): Lancamento[] {
  const daFatia = (x: { category_id: string }) => x.category_id === categoriaId
  let xs: Lancamento[]
  if (r.aba === 'despesas') {
    xs = dados.despesas.filter((d) => daFatia(d) && passaDespesa(r.filtro)(d)).map((d) => ({ tipo: 'despesa', item: d, valor: d.effective_amount }))
  } else if (r.aba === 'saques') {
    const valor = valorSaque(r.filtro)
    xs = dados.saques.filter((s) => daFatia(s) && passaSaque(r.filtro)(s)).map((s) => ({ tipo: 'saque', item: s, valor: valor(s) }))
  } else {
    xs = dados.receitas.filter((x) => daFatia(x) && passaReceita(r.filtro)(x)).map((x) => ({ tipo: 'receita', item: x, valor: x.amount }))
  }
  // sort é estável: no mesmo dia, a ordem da API
  return xs.filter((x) => x.valor !== 0).sort((a, b) => a.item.date.localeCompare(b.item.date))
}

// as categorias com lançamento no mês (as opções do filtro Categoria)
export function categoriasDoMes(xs: { category_id: string }[]): string[] {
  return [...new Set(xs.map((x) => x.category_id))]
}

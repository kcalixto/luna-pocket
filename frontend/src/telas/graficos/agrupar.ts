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

// pessoa = a efetiva (quem separou, senão o responsável)
export function porCategoriaDespesas(despesas: DespesaConta[], f: FiltroDespesas): Fatia[] {
  return agrupar(
    despesas.filter((d) => (!f.pessoa || d.effective_user_id === f.pessoa) && (!f.status || d.status === f.status) && daCategoria(f)(d)),
    (d) => d.effective_amount,
  )
}

// Pendente soma o que falta; Restituído, o que já voltou; sem estado, o valor
export function porCategoriaSaques(saques: SaqueConta[], f: FiltroSaques): Fatia[] {
  const valor = (s: SaqueConta) => (f.estado === 'pendente' ? s.remaining : f.estado === 'restituido' ? s.repaid : s.amount)
  return agrupar(
    saques.filter((s) => (!f.pessoa || s.responsible_user_id === f.pessoa) && daCategoria(f)(s) && (f.estado !== 'sem-devolucao' || s.from_leftovers)),
    valor,
  )
}

// "Cada saque, dividido": os saques que passam nos filtros, por data
export function saquesFiltrados(saques: SaqueConta[], f: FiltroSaques): SaqueConta[] {
  return saques
    .filter(
      (s) =>
        (!f.pessoa || s.responsible_user_id === f.pessoa) &&
        daCategoria(f)(s) &&
        (f.estado !== 'pendente' || s.remaining > 0) &&
        (f.estado !== 'restituido' || s.repaid > 0) &&
        (f.estado !== 'sem-devolucao' || s.from_leftovers === true),
    )
    .sort((a, b) => a.date.localeCompare(b.date))
}

export function porCategoriaReceitas(receitas: Receita[], f: FiltroReceitas): Fatia[] {
  return agrupar(
    receitas.filter((r) => (!f.pessoa || r.responsible_user_id === f.pessoa) && daCategoria(f)(r)),
    (r) => r.amount,
  )
}

// as categorias com lançamento no mês (as opções do filtro Categoria)
export function categoriasDoMes(xs: { category_id: string }[]): string[] {
  return [...new Set(xs.map((x) => x.category_id))]
}

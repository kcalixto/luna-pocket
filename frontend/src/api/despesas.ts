import { apiGet, apiPost, apiSend } from './client'

export type Frequencia = 'single' | 'fixed' | 'installment'

// O que o formulário "Nova despesa" manda. amount é o total na parcelada.
export type NovaDespesa = {
  frequency: Frequencia
  amount: number
  date: string
  name: string
  description: string
  category_id: string
  responsible_user_id: string
  installments?: number
}

// O que despesa e receita têm em comum (o formulário e o excluir servem às duas).
export type Lancamento = {
  id: string // fantasma: "<modelo>@<data>"
  name: string
  description: string
  date: string
  frequency: Frequencia
  category_id: string
  amount: number
  responsible_user_id: string
  installment?: { n: number; of: number }
  created_at?: string
}

// Despesa ou receita: os textos mudam o substantivo (feature 10).
export type Tipo = 'despesa' | 'receita'

// Linha de despesa das contas a pagar: estado, atrasada, pessoa efetiva e
// valor efetivo vêm prontos do backend (ADR 0004).
export type DespesaConta = Lancamento & {
  // a lista da Home nunca traz paga; a resposta das ações pode trazer
  status: 'pending' | 'reserved' | 'paid'
  overdue: boolean
  effective_user_id: string
  effective_amount: number
  reservation?: { user_id: string; amount: number; date: string }
  payment?: { amount: number; date: string }
}

export type SaqueConta = {
  id: string
  date: string
  name: string // o nome na lista (feature 12)
  description: string // opcional
  category_id: string
  amount: number
  responsible_user_id: string
  repaid: number
  remaining: number
  // as restituições ativas, da mais antiga para a mais recente (feature 11)
  repayments: { amount: number; date: string }[]
  // sem devolução (feature 20): saiu das sobras, não volta (remaining 0)
  from_leftovers?: boolean
}

export type Conta = { kind: 'expense'; expense: DespesaConta } | { kind: 'withdrawal'; withdrawal: SaqueConta }

export type ErroDespesa = 'invalid_amount' | 'invalid_name' | 'invalid_category' | 'invalid_date' | 'invalid_installments' | 'falha'

const CONHECIDOS: readonly string[] = ['invalid_amount', 'invalid_name', 'invalid_category', 'invalid_date', 'invalid_installments']

export type ResultadoDespesa = { ok: true; valor: number } | { ok: false; erro: ErroDespesa }

// valor: itens gravados (1, ou as N parcelas)
export function lancarDespesa(dados: NovaDespesa): Promise<ResultadoDespesa> {
  return lancarEm('/expenses', dados)
}

// Lançar despesa ou receita: o mesmo corpo e os mesmos erros (feature 10).
export async function lancarEm(caminho: '/expenses' | '/incomes', dados: NovaDespesa): Promise<ResultadoDespesa> {
  try {
    const res = await apiPost(caminho, dados)
    const body = (await res.json().catch(() => ({}))) as { count?: number; error?: string }
    if (res.ok && typeof body.count === 'number') return { ok: true, valor: body.count }
    if (body.error && CONHECIDOS.includes(body.error)) return { ok: false, erro: body.error as ErroDespesa }
    return { ok: false, erro: 'falha' }
  } catch {
    return { ok: false, erro: 'falha' }
  }
}

// null quando falha ou está sem conexão: a tela avisa e oferece tentar de novo
// user: a home da outra pessoa (feature 12); sem ele, a de quem está logado
export async function contasAPagar(mes: string, user?: string): Promise<Conta[] | null> {
  try {
    const res = await apiGet(`/bills?month=${encodeURIComponent(mes)}${user ? `&user=${encodeURIComponent(user)}` : ''}`)
    if (!res.ok) return null
    return (await res.json()) as Conta[]
  } catch {
    return null
  }
}

// 409 (o estado mudou, ou outra ação chegou antes) vira "conflito": a tela pede
// para fechar e abrir de novo
export type ErroAcao = 'invalid_amount' | 'not_found' | 'conflito' | 'falha'
export type ResultadoAcao = { ok: true; despesa: DespesaConta } | { ok: false; erro: ErroAcao }

// O id vai no corpo, não na URL: o de uma fixa já gravada tem "#" (occ#...).
async function agir(caminho: string, corpo: Record<string, unknown>): Promise<ResultadoAcao> {
  try {
    const res = await apiPost(caminho, corpo)
    const body = (await res.json().catch(() => ({}))) as { expense?: DespesaConta; error?: string }
    if (res.ok && body.expense) return { ok: true, despesa: body.expense }
    if (res.status === 409) return { ok: false, erro: 'conflito' }
    if (res.status === 404) return { ok: false, erro: 'not_found' }
    if (body.error === 'invalid_amount') return { ok: false, erro: 'invalid_amount' }
    return { ok: false, erro: 'falha' }
  } catch {
    return { ok: false, erro: 'falha' }
  }
}

export function separar(id: string, valor: number, userId: string): Promise<ResultadoAcao> {
  return agir('/expenses/reserve', { id, amount: valor, user_id: userId })
}

export function pagar(id: string, valor: number): Promise<ResultadoAcao> {
  return agir('/expenses/pay', { id, amount: valor })
}

export function desfazer(id: string): Promise<ResultadoAcao> {
  return agir('/expenses/undo', { id })
}

// O saldo materializado, para a prévia das folhas. null quando falha: a
// prévia some e a ação continua possível.
export async function saldo(): Promise<number | null> {
  try {
    const res = await apiGet('/balance')
    if (!res.ok) return null
    const body = (await res.json()) as { balance?: unknown }
    return typeof body.balance === 'number' ? body.balance : null
  } catch {
    return null
  }
}

// Alcance de editar e excluir numa fixa ou parcelada (na única não vai).
export type Alcance = 'only_this' | 'this_and_following'

// O que o formulário "Editar despesa" manda. Na parcelada, amount é a parcela.
export type EdicaoDespesa = Omit<NovaDespesa, 'frequency' | 'installments'>

// date_outside_month: na fixa, "esta e as próximas" muda o dia, não o mês
export type ErroEdicao = 'invalid_amount' | 'invalid_name' | 'invalid_category' | 'invalid_date' | 'date_outside_month' | 'not_found' | 'conflito' | 'falha'
export type ResultadoEdicao = { ok: true; despesa: DespesaConta } | { ok: false; erro: ErroEdicao }

const CAMPOS: readonly string[] = ['invalid_amount', 'invalid_name', 'invalid_category', 'invalid_date', 'date_outside_month']

// Devolve a despesa editada (com o ID novo, se era fantasma).
export async function editarDespesa(id: string, alcance: Alcance | undefined, dados: EdicaoDespesa): Promise<ResultadoEdicao> {
  const r = await editarEm<DespesaConta>('/expenses', 'expense', id, alcance, dados)
  return r.ok ? { ok: true, despesa: r.valor } : r
}

// Editar despesa ou receita: o mesmo corpo e os mesmos erros; a resposta vem
// em {expense} ou {income} (feature 10).
export async function editarEm<T>(
  caminho: '/expenses' | '/incomes',
  chave: 'expense' | 'income',
  id: string,
  alcance: Alcance | undefined,
  dados: EdicaoDespesa,
): Promise<{ ok: true; valor: T } | { ok: false; erro: ErroEdicao }> {
  try {
    const res = await apiSend('PUT', caminho, { id, scope: alcance, ...dados })
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown> & { error?: string }
    const valor = body[chave] as T | undefined
    if (res.ok && valor) return { ok: true, valor }
    if (res.status === 409) return { ok: false, erro: 'conflito' }
    if (res.status === 404) return { ok: false, erro: 'not_found' }
    if (body.error && CAMPOS.includes(body.error)) return { ok: false, erro: body.error as ErroEdicao }
    return { ok: false, erro: 'falha' }
  } catch {
    return { ok: false, erro: 'falha' }
  }
}

export type ResultadoExclusao = { ok: true } | { ok: false; erro: 'not_found' | 'conflito' | 'falha' }

export function excluirDespesa(id: string, alcance?: Alcance): Promise<ResultadoExclusao> {
  return excluirEm('/expenses/delete', id, alcance)
}

export async function excluirEm(caminho: '/expenses/delete' | '/incomes/delete', id: string, alcance?: Alcance): Promise<ResultadoExclusao> {
  try {
    const res = await apiPost(caminho, { id, scope: alcance })
    if (res.ok) return { ok: true }
    if (res.status === 409) return { ok: false, erro: 'conflito' }
    if (res.status === 404) return { ok: false, erro: 'not_found' }
    return { ok: false, erro: 'falha' }
  } catch {
    return { ok: false, erro: 'falha' }
  }
}

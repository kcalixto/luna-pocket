import { apiGet, apiPost } from './client'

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

// Linha de despesa das contas a pagar: estado, atrasada, pessoa efetiva e
// valor efetivo vêm prontos do backend (ADR 0004).
export type DespesaConta = {
  id: string
  name: string
  description: string
  date: string
  frequency: Frequencia
  category_id: string
  amount: number
  responsible_user_id: string
  installment?: { n: number; of: number }
  status: 'pending' | 'reserved'
  overdue: boolean
  effective_user_id: string
  effective_amount: number
}

export type SaqueConta = {
  id: string
  date: string
  description: string
  category_id: string
  amount: number
  responsible_user_id: string
  repaid: number
  remaining: number
}

export type Conta = { kind: 'expense'; expense: DespesaConta } | { kind: 'withdrawal'; withdrawal: SaqueConta }

export type ErroDespesa = 'invalid_amount' | 'invalid_name' | 'invalid_category' | 'invalid_date' | 'invalid_installments' | 'falha'

const CONHECIDOS: readonly string[] = ['invalid_amount', 'invalid_name', 'invalid_category', 'invalid_date', 'invalid_installments']

export type ResultadoDespesa = { ok: true; valor: number } | { ok: false; erro: ErroDespesa }

// valor: itens gravados (1, ou as N parcelas)
export async function lancarDespesa(dados: NovaDespesa): Promise<ResultadoDespesa> {
  try {
    const res = await apiPost('/expenses', dados)
    const body = (await res.json().catch(() => ({}))) as { count?: number; error?: string }
    if (res.ok && typeof body.count === 'number') return { ok: true, valor: body.count }
    if (body.error && CONHECIDOS.includes(body.error)) return { ok: false, erro: body.error as ErroDespesa }
    return { ok: false, erro: 'falha' }
  } catch {
    return { ok: false, erro: 'falha' }
  }
}

// null quando falha ou está sem conexão: a tela avisa e oferece tentar de novo
export async function contasAPagar(mes: string): Promise<Conta[] | null> {
  try {
    const res = await apiGet(`/bills?month=${encodeURIComponent(mes)}`)
    if (!res.ok) return null
    return (await res.json()) as Conta[]
  } catch {
    return null
  }
}

import { apiPost } from './client'

// Separar, pagar e restituir em lote (feature 25): uma gravação só, tudo ou
// nada (ADR 0008). O valor é o que a pessoa confirmou, conta por conta.
export type ItemLote = { id: string; amount: number }

// "mudou": alguma conta não aceita mais a ação (outra pessoa agiu antes, ou a
// resposta de uma tentativa se perdeu) e nada foi gravado; "muitas": passou do limite
export type ErroLote = 'mudou' | 'muitas' | 'falha'
export type ResultadoLote = { ok: true } | { ok: false; erro: ErroLote }

const MUDOU: readonly string[] = ['exceeds_remaining', 'not_repayable', 'not_responsible']

async function agirEmLote(caminho: string, corpo: Record<string, unknown>): Promise<ResultadoLote> {
  try {
    const res = await apiPost(caminho, corpo)
    if (res.ok) return { ok: true }
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    if (res.status === 409 || res.status === 404 || (body.error && MUDOU.includes(body.error))) return { ok: false, erro: 'mudou' }
    // invalid_body: o lote passou tanto do limite que nem coube no corpo (4 KiB)
    return { ok: false, erro: body.error === 'invalid_batch' || body.error === 'invalid_body' ? 'muitas' : 'falha' }
  } catch {
    return { ok: false, erro: 'falha' }
  }
}

export function separarLote(itens: ItemLote[], userId: string): Promise<ResultadoLote> {
  return agirEmLote('/expenses/reserve/batch', { user_id: userId, items: itens })
}

export function pagarLote(itens: ItemLote[]): Promise<ResultadoLote> {
  return agirEmLote('/expenses/pay/batch', { items: itens })
}

export function restituirLote(itens: ItemLote[]): Promise<ResultadoLote> {
  return agirEmLote('/withdrawals/repay/batch', { items: itens })
}

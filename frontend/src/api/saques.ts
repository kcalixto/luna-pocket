import { apiPost, apiSend } from './client'
import type { SaqueConta } from './despesas'

// Saque (feature 11): retirada temporária do separado. Só o responsável
// restitui, edita, exclui e desfaz; a API recusa o outro (403).
export type Saque = SaqueConta

export type NovoSaque = {
  date: string
  name: string
  description: string // opcional (vazia)
  category_id: string
  amount: number
  responsible_user_id: string
}

// O responsável não muda depois de lançado.
export type EdicaoSaque = Omit<NovoSaque, 'responsible_user_id'>

export type ErroSaque =
  | 'invalid_amount'
  | 'invalid_name'
  | 'invalid_description'
  | 'invalid_category'
  | 'invalid_date'
  | 'invalid_responsible'
  | 'below_repaid'
  | 'exceeds_remaining'
  | 'nothing_to_undo'
  | 'not_responsible'
  | 'not_found'
  | 'conflito'
  | 'falha'

export type ResultadoSaque = { ok: true; saque: Saque } | { ok: false; erro: ErroSaque }

const CONHECIDOS: readonly string[] = [
  'invalid_amount',
  'invalid_name',
  'invalid_description',
  'invalid_category',
  'invalid_date',
  'invalid_responsible',
  'below_repaid',
  'exceeds_remaining',
  'nothing_to_undo',
  'not_responsible',
]

function erroDe(res: Response, body: { error?: string }): ErroSaque {
  if (body.error && CONHECIDOS.includes(body.error)) return body.error as ErroSaque
  if (res.status === 409) return 'conflito'
  if (res.status === 404) return 'not_found'
  if (res.status === 403) return 'not_responsible'
  return 'falha'
}

async function enviar(metodo: 'POST' | 'PUT', caminho: string, corpo: Record<string, unknown>): Promise<ResultadoSaque> {
  try {
    const res = await apiSend(metodo, caminho, corpo)
    const body = (await res.json().catch(() => ({}))) as { withdrawal?: Saque; error?: string }
    if (res.ok && body.withdrawal) return { ok: true, saque: body.withdrawal }
    return { ok: false, erro: erroDe(res, body) }
  } catch {
    return { ok: false, erro: 'falha' }
  }
}

export function lancarSaque(dados: NovoSaque): Promise<ResultadoSaque> {
  return enviar('POST', '/withdrawals', dados)
}

export function editarSaque(id: string, dados: EdicaoSaque): Promise<ResultadoSaque> {
  return enviar('PUT', '/withdrawals', { id, ...dados })
}

export function restituir(id: string, valor: number): Promise<ResultadoSaque> {
  return enviar('POST', '/withdrawals/repay', { id, amount: valor })
}

export function desfazerRestituicao(id: string): Promise<ResultadoSaque> {
  return enviar('POST', '/withdrawals/undo', { id })
}

export type ResultadoExclusaoSaque = { ok: true } | { ok: false; erro: 'not_responsible' | 'not_found' | 'conflito' | 'falha' }

export async function excluirSaque(id: string): Promise<ResultadoExclusaoSaque> {
  try {
    const res = await apiPost('/withdrawals/delete', { id })
    if (res.ok) return { ok: true }
    if (res.status === 403) return { ok: false, erro: 'not_responsible' }
    if (res.status === 409) return { ok: false, erro: 'conflito' }
    if (res.status === 404) return { ok: false, erro: 'not_found' }
    return { ok: false, erro: 'falha' }
  } catch {
    return { ok: false, erro: 'falha' }
  }
}

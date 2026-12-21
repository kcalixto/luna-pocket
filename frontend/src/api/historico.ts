import { apiGet } from './client'
import type { DespesaConta, SaqueConta } from './despesas'

export type TipoTransacao = 'reservation' | 'payment' | 'withdrawal' | 'repayment' | 'reversal'

// Uma linha do histórico (GET /api/history, feature 18). Tudo derivado vem
// pronto do backend (ADR 0004): a pessoa da transação, se ela foi estornada,
// o tipo estornado e se o lançamento foi excluído.
export type ItemHistorico = {
  id: string
  kind: TipoTransacao
  amount: number // com sinal, como entra no saldo
  date: string
  created_at?: string
  user_id: string // a pessoa da transação
  expense_id?: string
  withdrawal_id?: string
  reverses_id?: string
  reverses_kind?: TipoTransacao
  reversed: boolean
  name: string
  installment?: { n: number; of: number }
  category_id: string
  deleted: boolean
  from_leftovers?: boolean // de um saque sem devolução (feature 20), mesmo excluído
}

// a página, com a vista atual dos lançamentos não excluídos (para abrir o
// Detalhe ou o Editar saque sem outra leitura) e o cursor da próxima ("" = fim)
export type PaginaHistorico = {
  itens: ItemHistorico[]
  despesas: Record<string, DespesaConta>
  saques: Record<string, SaqueConta>
  proximo: string
}

export type FiltroHistorico = { tipo?: TipoTransacao | ''; pessoa?: string; cursor?: string }

type Corpo = {
  items?: ItemHistorico[]
  expenses?: Record<string, DespesaConta>
  withdrawals?: Record<string, SaqueConta>
  next_cursor?: string
}

// null quando falha ou está sem conexão: a tela avisa e oferece tentar de novo
export async function lerHistorico({ tipo, pessoa, cursor }: FiltroHistorico): Promise<PaginaHistorico | null> {
  const q = new URLSearchParams()
  if (tipo) q.set('kind', tipo)
  if (pessoa) q.set('user', pessoa)
  if (cursor) q.set('cursor', cursor)
  const busca = q.toString()
  try {
    const res = await apiGet(`/history${busca ? `?${busca}` : ''}`)
    if (!res.ok) return null
    const body = (await res.json()) as Corpo
    return { itens: body.items ?? [], despesas: body.expenses ?? {}, saques: body.withdrawals ?? {}, proximo: body.next_cursor ?? '' }
  } catch {
    return null
  }
}

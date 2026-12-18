import { apiGet } from './client'
import type { DespesaConta } from './despesas'
import type { Receita } from './receitas'
import type { Saque } from './saques'

// A lista limpa do mês (GET /api/month): despesas com estado, pessoa e valor
// efetivos já derivados, e receitas (com as fantasmas). O front só soma,
// agrupa e filtra (ADR 0004). Saques com data no mês (feature 11).
export type Mes = { despesas: DespesaConta[]; receitas: Receita[]; saques: Saque[] }

// null quando falha ou está sem conexão: a tela avisa e oferece tentar de novo
export async function lerMes(mes: string): Promise<Mes | null> {
  try {
    const res = await apiGet(`/month?month=${encodeURIComponent(mes)}`)
    if (!res.ok) return null
    const body = (await res.json()) as { expenses?: DespesaConta[]; incomes?: Receita[]; withdrawals?: Saque[] }
    return { despesas: body.expenses ?? [], receitas: body.incomes ?? [], saques: body.withdrawals ?? [] }
  } catch {
    return null
  }
}

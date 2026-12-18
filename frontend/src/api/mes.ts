import { apiGet } from './client'
import type { DespesaConta } from './despesas'
import type { Receita } from './receitas'
import type { Saque } from './saques'

// O saldo e de onde ele vem (feature 13): acumulados até hoje, não dependem
// do mês (D1). As três parcelas somam o saldo (o backend calcula).
export type SaldoComposto = {
  saldo: number
  separadoAguardando: number // separado, aguardando pagamento (+)
  saquesARestituir: number // (−)
  sobras: number // sobras de contas pagas: Σ (separado − pago) (+)
  porPessoa: Record<string, number> // o separado aguardando, por pessoa efetiva
}

// A lista limpa do mês (GET /api/month): despesas com estado, pessoa e valor
// efetivos já derivados, e receitas (com as fantasmas). O front só soma,
// agrupa e filtra (ADR 0004). Saques com data no mês (feature 11). O saldo
// composto, que a Gestão mostra (13).
export type Mes = { despesas: DespesaConta[]; receitas: Receita[]; saques: Saque[]; saldo: SaldoComposto }

type Corpo = {
  expenses?: DespesaConta[]
  incomes?: Receita[]
  withdrawals?: Saque[]
  balance?: number
  composition?: { reserved_awaiting?: number; withdrawals_to_repay?: number; paid_leftovers?: number }
  reserved_by_user?: Record<string, number>
}

// null quando falha ou está sem conexão: a tela avisa e oferece tentar de novo
export async function lerMes(mes: string): Promise<Mes | null> {
  try {
    const res = await apiGet(`/month?month=${encodeURIComponent(mes)}`)
    if (!res.ok) return null
    const body = (await res.json()) as Corpo
    const c = body.composition ?? {}
    return {
      despesas: body.expenses ?? [],
      receitas: body.incomes ?? [],
      saques: body.withdrawals ?? [],
      saldo: {
        saldo: body.balance ?? 0,
        separadoAguardando: c.reserved_awaiting ?? 0,
        saquesARestituir: c.withdrawals_to_repay ?? 0,
        sobras: c.paid_leftovers ?? 0,
        porPessoa: body.reserved_by_user ?? {},
      },
    }
  } catch {
    return null
  }
}

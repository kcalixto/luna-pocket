import type { DespesaConta } from '../../api/despesas'
import type { Receita } from '../../api/receitas'

// Os números da home de uma pessoa (dominio.mjs resumoHome; 02-dados.md).
// O estado, a pessoa efetiva e o valor efetivo vêm prontos da API; aqui só
// se soma (ADR 0004).
export type ResumoHome = {
  aPagar: number
  aReceber: number
  sobra: number
  pct: number | null // A pagar ÷ A receber; sem receita, null ("—")
  separado: number
  esperando: number
  pago: number
}

export function resumoHome(mes: { despesas: DespesaConta[]; receitas: Receita[] }, pessoaId: string): ResumoHome {
  const minhas = mes.despesas.filter((d) => d.effective_user_id === pessoaId)
  const soma = (status: DespesaConta['status']) => minhas.filter((d) => d.status === status).reduce((s, d) => s + d.effective_amount, 0)
  const separado = soma('reserved')
  const esperando = soma('pending')
  const pago = soma('paid')
  const aPagar = separado + esperando + pago
  const aReceber = mes.receitas.filter((r) => r.responsible_user_id === pessoaId).reduce((s, r) => s + r.amount, 0)
  return { aPagar, aReceber, sobra: aReceber - aPagar, pct: aReceber > 0 ? aPagar / aReceber : null, separado, esperando, pago }
}

const PCT = new Intl.NumberFormat('pt-BR', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 })

// "51,8%" (uma casa); sem receita, "—"
export function formatarPct(pct: number | null): string {
  return pct === null ? '—' : PCT.format(pct).replace(/\s/g, '')
}

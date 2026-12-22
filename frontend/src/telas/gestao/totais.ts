import type { DespesaConta, SaqueConta } from '../../api/despesas'
import type { Receita } from '../../api/receitas'

type MesSomado = { despesas: DespesaConta[]; receitas: Receita[]; saques: SaqueConta[] }

// Totais do mês da Gestão, os dois juntos (dominio.mjs totaisGestao). Estado e
// valor efetivo vêm prontos da API, e o saque traz o que voltou e o que falta;
// aqui só se soma (ADR 0004).
export type TotaisGestao = {
  receitas: number
  receitasPor: Record<string, number> // por responsável
  despesas: number // Σ valor efetivo
  pagas: number
  abertas: number
  separado: number // rodapé (feature 17): as abertas já separadas
  esperando: number // e as que esperam separação
  saques: number
  restituido: number
  falta: number
  semDevolucao: number // os saques sem devolução do mês (feature 20)
}

const soma = <T>(xs: T[], valor: (x: T) => number) => xs.reduce((s, x) => s + valor(x), 0)

export function totaisGestao(mes: MesSomado): TotaisGestao {
  const receitasPor: Record<string, number> = {}
  for (const r of mes.receitas) receitasPor[r.responsible_user_id] = (receitasPor[r.responsible_user_id] ?? 0) + r.amount
  const despesas = soma(mes.despesas, (d) => d.effective_amount)
  const porEstado = (status: DespesaConta['status']) =>
    soma(
      mes.despesas.filter((d) => d.status === status),
      (d) => d.effective_amount,
    )
  const pagas = porEstado('paid')
  return {
    receitas: soma(mes.receitas, (r) => r.amount),
    receitasPor,
    despesas,
    pagas,
    abertas: despesas - pagas,
    separado: porEstado('reserved'),
    esperando: porEstado('pending'),
    saques: soma(mes.saques, (s) => s.amount),
    restituido: soma(mes.saques, (s) => s.repaid),
    falta: soma(mes.saques, (s) => s.remaining),
    semDevolucao: soma(
      mes.saques.filter((s) => s.from_leftovers),
      (s) => s.amount,
    ),
  }
}

const porData = <T extends { date: string }>(a: T, b: T) => a.date.localeCompare(b.date)

// "N pagas este mês": as despesas pagas do mês, por data
export function pagasDoMes(mes: MesSomado): DespesaConta[] {
  return mes.despesas.filter((d) => d.status === 'paid').sort(porData)
}

// "N restituídos este mês": os saques do mês que já voltaram por inteiro
export function restituidosDoMes(mes: MesSomado): SaqueConta[] {
  return mes.saques.filter((s) => s.remaining === 0 && !s.from_leftovers).sort(porData)
}

// os saques sem devolução com data no mês (feature 20): nada a restituir
export function semDevolucaoDoMes(mes: MesSomado): SaqueConta[] {
  return mes.saques.filter((s) => s.from_leftovers).sort(porData)
}

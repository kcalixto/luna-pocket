import type { Conta, DespesaConta, SaqueConta } from '../../api/despesas'
import { type Periodo, noPeriodo } from '../graficos/periodo'

// A tela de Despesas (feature 23): as despesas do mês em qualquer estado e os
// saques que vão ou foram restituídos. Estado, pessoa efetiva, valor efetivo
// e o que falta vêm prontos do /api/month: aqui só se filtra e soma (ADR 0004).
export type TipoLista = 'tudo' | 'despesas' | 'saques'
export type EstadoSaqueLista = 'pendente' | 'restituido'
export type Recorte = {
  tipo: TipoLista
  status?: DespesaConta['status'] // com Tudo ou Despesas
  estado?: EstadoSaqueLista // com Saques
  pessoa?: string // a efetiva na despesa, o responsável no saque
  categoria?: string
  periodo?: Periodo | null
}

// um estado só por saque: Pendente se falta algo, Restituído se não falta nada
export function estadoSaque(s: SaqueConta): EstadoSaqueLista {
  return s.remaining > 0 ? 'pendente' : 'restituido'
}

// com Tipo Tudo os saques seguem o Status da despesa: Pendente traz os a
// restituir, Paga os restituídos, Separada nenhum
const ESTADO_DO_STATUS: Record<DespesaConta['status'], EstadoSaqueLista | null> = { pending: 'pendente', paid: 'restituido', reserved: null }

export function lancamentosDoMes(dados: { despesas: DespesaConta[]; saques: SaqueConta[] }, r: Recorte): Conta[] {
  const daCategoria = (x: { category_id: string }) => !r.categoria || x.category_id === r.categoria
  const despesas =
    r.tipo === 'saques'
      ? []
      : noPeriodo(dados.despesas, r.periodo ?? null).filter(
          (d) => (!r.pessoa || d.effective_user_id === r.pessoa) && (!r.status || d.status === r.status) && daCategoria(d),
        )
  // o sem devolução fica fora da tela (decisão do dono: "na prática ele é uma receita")
  const estado = r.tipo === 'saques' ? r.estado : r.status ? ESTADO_DO_STATUS[r.status] : undefined
  const saques =
    r.tipo === 'despesas' || estado === null
      ? []
      : noPeriodo(dados.saques, r.periodo ?? null).filter(
          (s) => !s.from_leftovers && (!r.pessoa || s.responsible_user_id === r.pessoa) && (!estado || estadoSaque(s) === estado) && daCategoria(s),
        )
  const contas: Conta[] = [
    ...despesas.map((expense) => ({ kind: 'expense' as const, expense })),
    ...saques.map((withdrawal) => ({ kind: 'withdrawal' as const, withdrawal })),
  ]
  // por data (a ordem é estável: no mesmo dia, as despesas na ordem da API e depois os saques)
  return contas.sort((a, b) => dataDe(a).localeCompare(dataDe(b)))
}

const dataDe = (c: Conta) => (c.kind === 'expense' ? c.expense.date : c.withdrawal.date)

// o total do topo: a despesa pelo valor efetivo, o saque pelo valor inteiro
export function totalLancamentos(contas: Conta[]): number {
  return contas.reduce((s, c) => s + (c.kind === 'expense' ? c.expense.effective_amount : c.withdrawal.amount), 0)
}

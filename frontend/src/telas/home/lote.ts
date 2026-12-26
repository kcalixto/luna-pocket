import type { Conta } from '../../api/despesas'
import type { ItemLote } from '../../api/lote'
import { chaveConta } from './selecao'

export type TipoAcao = 'separar' | 'pagar' | 'restituir'
export type AcaoLote = { tipo: TipoAcao; itens: ItemLote[]; total: number }

const ORDEM: TipoAcao[] = ['separar', 'pagar', 'restituir']

// a ação da pílula da linha; a paga e o saque da outra pessoa não têm nenhuma
function acaoDe(c: Conta, eu: string): TipoAcao | null {
  if (c.kind === 'withdrawal') return c.withdrawal.responsible_user_id === eu && c.withdrawal.remaining > 0 ? 'restituir' : null
  if (c.expense.status === 'pending') return 'separar'
  return c.expense.status === 'reserved' ? 'pagar' : null
}

// O que dá para fazer com as contas marcadas (feature 25): cada ação só com as
// contas dela, pelo valor que a linha mostra (o previsto, o separado ou o que
// falta), e quantas marcadas ficam de fora. Quem decide de novo é a API.
export function acoesLote(contas: Conta[], marcadas: ReadonlySet<string>, eu: string): { acoes: AcaoLote[]; fora: number } {
  const itens: Record<TipoAcao, ItemLote[]> = { separar: [], pagar: [], restituir: [] }
  let fora = 0
  for (const c of contas) {
    if (!marcadas.has(chaveConta(c))) continue
    const tipo = acaoDe(c, eu)
    if (!tipo) fora++
    else if (c.kind === 'expense') itens[tipo].push({ id: c.expense.id, amount: c.expense.effective_amount })
    else itens[tipo].push({ id: c.withdrawal.id, amount: c.withdrawal.remaining })
  }
  const acoes = ORDEM.filter((t) => itens[t].length > 0).map((tipo) => ({
    tipo,
    itens: itens[tipo],
    total: itens[tipo].reduce((s, i) => s + i.amount, 0),
  }))
  return { acoes, fora }
}

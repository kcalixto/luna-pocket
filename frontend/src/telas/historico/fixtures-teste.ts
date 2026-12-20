import type { ItemHistorico } from '../../api/historico'
import { DESPESAS, FARMACIA, PRESENTE } from '../gestao/fixtures-teste'

export { CATEGORIAS, FARMACIA, PRESENTE, userA, userB } from '../gestao/fixtures-teste'

// O histórico do seed como a API devolve (hoje 16/12/2026), com o pagamento
// do Condomínio desfeito hoje.
function t(
  id: string,
  kind: ItemHistorico['kind'],
  amount: number,
  date: string,
  user: string,
  de: string,
  name: string,
  cat: string,
  extra: Partial<ItemHistorico> = {},
): ItemHistorico {
  const saque = kind === 'withdrawal' || kind === 'repayment' || extra.reverses_kind === 'withdrawal' || extra.reverses_kind === 'repayment'
  return {
    id,
    kind,
    amount,
    date,
    user_id: user,
    ...(saque ? { withdrawal_id: de } : { expense_id: de }),
    reversed: false,
    name,
    category_id: cat,
    deleted: false,
    ...extra,
  }
}

export const ITENS: ItemHistorico[] = [
  t('rev#tx-condominio-payment', 'reversal', 68000, '2026-12-16', 'userB', 'condominio', 'Condomínio', 'moradia', {
    reverses_id: 'tx-condominio-payment',
    reverses_kind: 'payment',
    created_at: '2026-12-16T13:00:00Z',
  }),
  t('tx-gas-reservation', 'reservation', 13000, '2026-12-13', 'userA', 'gas', 'Gás', 'contas'),
  t('tx-internet-reservation', 'reservation', 12000, '2026-12-12', 'userA', 'internet', 'Internet', 'contas'),
  t('tx-mercado-reservation', 'reservation', 90000, '2026-12-10', 'userB', 'mercado', 'Mercado', 'mercado'),
  t('tx-farmacia-repayment-1', 'repayment', 15000, '2026-12-09', 'userA', 'farmacia', 'Farmácia', 'saude'),
  t('tx-condominio-payment', 'payment', -68000, '2026-12-08', 'userB', 'condominio', 'Condomínio', 'moradia', { reversed: true }),
  t('tx-presente-withdrawal', 'withdrawal', -30000, '2026-12-06', 'userB', 'presente', 'Presente da mãe', 'presentes'),
  t('tx-aluguel-payment', 'payment', -240000, '2026-12-05', 'userA', 'aluguel', 'Aluguel', 'moradia'),
  t('tx-condominio-reservation', 'reservation', 68000, '2026-12-02', 'userB', 'condominio', 'Condomínio', 'moradia'),
  t('tx-farmacia-withdrawal', 'withdrawal', -20000, '2026-12-02', 'userA', 'farmacia', 'Farmácia', 'saude'),
  t('tx-aluguel-reservation', 'reservation', 240000, '2026-12-01', 'userA', 'aluguel', 'Aluguel', 'moradia'),
  t('tx-luz-nov-payment', 'payment', -20000, '2026-11-10', 'userA', 'luz-nov', 'Luz', 'contas'),
  t('tx-luz-nov-reservation', 'reservation', 23740, '2026-11-05', 'userA', 'luz-nov', 'Luz', 'contas'),
]

const despesa = (id: string) => DESPESAS.find((d) => d.id === id)!
const condominio = { ...despesa('condominio'), status: 'reserved' as const, payment: undefined, effective_amount: 68000 }
const luzNov = { ...despesa('luz'), id: 'luz-nov', date: '2026-11-10', status: 'paid' as const, effective_amount: 20000 }

// o corpo do GET /api/history; sem cursor, uma página só
export function pagina(itens: ItemHistorico[] = ITENS, next_cursor = '') {
  const expenses: Record<string, unknown> = {}
  const withdrawals: Record<string, unknown> = {}
  for (const i of itens) {
    if (i.deleted) continue
    if (i.expense_id) expenses[i.expense_id] = i.expense_id === 'condominio' ? condominio : i.expense_id === 'luz-nov' ? luzNov : despesa(i.expense_id)
    if (i.withdrawal_id) withdrawals[i.withdrawal_id] = i.withdrawal_id === 'farmacia' ? FARMACIA : PRESENTE
  }
  return { items: itens, expenses, withdrawals, next_cursor }
}

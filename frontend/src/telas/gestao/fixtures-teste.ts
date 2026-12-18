import type { DespesaConta, SaqueConta } from '../../api/despesas'
import type { Receita } from '../../api/receitas'

export { userA, userB } from '../despesa/fixtures-teste'

// Dezembro do seed como a API devolve (hoje 16/12/2026; saldo R$ 837,40)
type St = DespesaConta['status']
function d(id: string, name: string, date: string, amount: number, resp: string, cat: string, status: St, extra: Partial<DespesaConta> = {}): DespesaConta {
  return {
    id,
    name,
    description: '',
    date,
    frequency: 'single',
    category_id: cat,
    amount,
    responsible_user_id: resp,
    status,
    overdue: status !== 'paid' && date < '2026-12-16',
    effective_user_id: extra.reservation?.user_id ?? resp,
    effective_amount: extra.payment?.amount ?? extra.reservation?.amount ?? amount,
    ...extra,
  }
}

export const DESPESAS: DespesaConta[] = [
  d('luz', 'Luz', '2026-12-10', 21000, 'userA', 'contas', 'pending'),
  d('sofa', 'Sofá', '2026-12-15', 45000, 'userA', 'moveis', 'pending', { frequency: 'installment', installment: { n: 3, of: 10 } }),
  d('gas', 'Gás', '2026-12-14', 13000, 'userB', 'contas', 'reserved', { reservation: { user_id: 'userA', amount: 13000, date: '2026-12-13' } }),
  d('streaming', 'Streaming', '2026-12-18', 5590, 'userA', 'lazer', 'pending'),
  d('internet', 'Internet', '2026-12-20', 12000, 'userA', 'contas', 'reserved', { reservation: { user_id: 'userA', amount: 12000, date: '2026-12-12' } }),
  d('agua', 'Água', '2026-12-22', 9500, 'userB', 'contas', 'pending'),
  d('pet', 'Plano pet', '2026-12-25', 8900, 'userB', 'pets', 'pending'),
  d('mercado', 'Mercado', '2026-12-28', 90000, 'userB', 'mercado', 'reserved', { reservation: { user_id: 'userB', amount: 90000, date: '2026-12-10' } }),
  d('condominio', 'Condomínio', '2026-12-08', 68000, 'userB', 'moradia', 'paid', {
    reservation: { user_id: 'userB', amount: 68000, date: '2026-12-02' },
    payment: { amount: 68000, date: '2026-12-08' },
  }),
  d('aluguel', 'Aluguel', '2026-12-05', 240000, 'userA', 'moradia', 'paid', {
    reservation: { user_id: 'userA', amount: 240000, date: '2026-12-01' },
    payment: { amount: 240000, date: '2026-12-05' },
  }),
]

function r(id: string, date: string, amount: number, resp: string): Receita {
  return { id, name: 'Salário', description: '', date, frequency: 'single', category_id: 'salario', amount, responsible_user_id: resp }
}
export const RECEITAS: Receita[] = [
  r('rec-0', '2026-12-05', 650000, 'userA'),
  r('rec-1', '2026-12-05', 520000, 'userB'),
  r('rec-2', '2026-12-12', 80000, 'userB'),
]

function s(id: string, name: string, date: string, cat: string, amount: number, resp: string, repaid: number): SaqueConta {
  return {
    id,
    name,
    description: '',
    date,
    category_id: cat,
    amount,
    responsible_user_id: resp,
    repaid,
    remaining: amount - repaid,
    repayments: repaid ? [{ amount: repaid, date: '2026-12-09' }] : [],
  }
}
export const FARMACIA = s('farmacia', 'Farmácia', '2026-12-02', 'saude', 20000, 'userA', 15000)
export const PRESENTE = s('presente', 'Presente da mãe', '2026-12-06', 'presentes', 30000, 'userB', 0)
export { s as saque }

// GET /api/month?month=2026-12
export const MES_API = {
  month: '2026-12',
  expenses: DESPESAS,
  incomes: RECEITAS,
  withdrawals: [FARMACIA, PRESENTE],
  balance: 83740,
  composition: { reserved_awaiting: 115000, withdrawals_to_repay: 35000, paid_leftovers: 3740 },
  reserved_by_user: { userA: 25000, userB: 90000 },
}

// GET /api/bills?month=2026-12&user=all: a ordem é a da API (atrasadas, vencimento; saques por data)
const ORDEM = ['luz', 'gas', 'sofa', 'streaming', 'internet', 'agua', 'pet', 'mercado']
export const CONTAS_TODOS = [
  ...ORDEM.map((id) => ({ kind: 'expense' as const, expense: DESPESAS.find((x) => x.id === id)! })),
  { kind: 'withdrawal' as const, withdrawal: FARMACIA },
  { kind: 'withdrawal' as const, withdrawal: PRESENTE },
]

export const CATEGORIAS = [
  { id: 'contas', name: 'Contas da casa', color: '#4FC3D9', icon: 'lightbulb', count: 4 },
  { id: 'moveis', name: 'Móveis', color: '#C79BFF', icon: 'sofa', count: 1 },
  { id: 'lazer', name: 'Lazer', color: '#E58FD6', icon: 'tv', count: 1 },
  { id: 'pets', name: 'Pets', color: '#FFB86B', icon: 'paw-print', count: 1 },
  { id: 'mercado', name: 'Mercado', color: '#F5C26B', icon: 'shopping-cart', count: 1 },
  { id: 'moradia', name: 'Moradia', color: '#8E7CFF', icon: 'house', count: 2 },
  { id: 'saude', name: 'Saúde', color: '#5FD4C4', icon: 'heart-pulse', count: 1 },
  { id: 'presentes', name: 'Presentes', color: '#8BE0A4', icon: 'gift', count: 1 },
  { id: 'salario', name: 'Salário', color: '#8BE0A4', icon: 'wallet', count: 3 },
]

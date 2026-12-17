import type { DespesaConta } from '../../api/despesas'

// Despesas do seed (dez/2026, hoje = 16/12) como a API devolve.
export const userA = { id: 'userA', name: 'UserA', color: '#8E7CFF' }
export const userB = { id: 'userB', name: 'UserB', color: '#F28DB2' }

export const CONTAS_DA_CASA = { id: 'contas', name: 'Contas da casa', color: '#4FC3D9', icon: 'lightbulb', count: 3 }

export function despesa(d: Partial<DespesaConta> = {}): DespesaConta {
  return {
    id: 'luz',
    name: 'Luz',
    description: '',
    date: '2026-12-10',
    frequency: 'single',
    category_id: 'contas',
    amount: 21000,
    responsible_user_id: 'userA',
    status: 'pending',
    overdue: true,
    effective_user_id: 'userA',
    effective_amount: 21000,
    ...d,
  }
}

// Gás: de UserB, separado por UserA em 13/12, atrasado
export const GAS = despesa({
  id: 'gas',
  name: 'Gás',
  date: '2026-12-14',
  amount: 13000,
  responsible_user_id: 'userB',
  status: 'reserved',
  effective_user_id: 'userA',
  effective_amount: 13000,
  reservation: { user_id: 'userA', amount: 13000, date: '2026-12-13' },
  created_at: '2026-12-01',
})

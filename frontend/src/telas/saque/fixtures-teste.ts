import type { Saque } from '../../api/saques'

export { userA, userB } from '../despesa/fixtures-teste'

export const SAUDE = { id: 'saude', name: 'Saúde', color: '#5FD4C4', icon: 'heart-pulse', count: 2 }

// Farmácia do seed: R$ 200,00, R$ 150,00 devolvidos em 09/12, falta R$ 50,00
export const FARMACIA: Saque = {
  id: 'farmacia',
  date: '2026-12-02',
  name: 'Farmácia',
  description: 'Remédios do mês',
  category_id: 'saude',
  amount: 20000,
  responsible_user_id: 'userA',
  repaid: 15000,
  remaining: 5000,
  repayments: [{ amount: 15000, date: '2026-12-09' }],
}

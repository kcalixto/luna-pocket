import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { DespesaConta } from '../../api/despesas'
import { json, mockApi } from '../../test-api'
import Home from './Home'

const userA = { id: 'userA', name: 'UserA', color: '#8E7CFF' }
const userB = { id: 'userB', name: 'UserB', color: '#F28DB2' }

const LUZ: DespesaConta = {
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
}

describe('Home', () => {
  it('o card em cima e as contas a pagar embaixo; excluir uma conta recarrega o card', async () => {
    const fetchMock = mockApi({
      'GET /api/categories': () => json(200, []),
      'GET /api/bills?month=2026-12': [() => json(200, [{ kind: 'expense', expense: LUZ }]), () => json(200, [])],
      'GET /api/month?month=2026-12': [
        () => json(200, { month: '2026-12', expenses: [LUZ], incomes: [] }),
        () => json(200, { month: '2026-12', expenses: [], incomes: [] }),
      ],
      'POST /api/expenses/delete': () => new Response(null, { status: 204 }),
    })
    const onMudou = vi.fn<() => void>()
    render(<Home mes="2026-12" eu={userA} users={[userA, userB]} today="2026-12-16" versao={0} onNovo={() => {}} onMudou={onMudou} />)
    const user = userEvent.setup()
    const card = await screen.findByRole('region', { name: 'Resumo do mês' })
    expect(within(card).getByTestId('a-pagar')).toHaveTextContent('R$ 210,00')

    await user.click(await screen.findByRole('button', { name: /^Luz/ }))
    await user.click(within(screen.getByRole('dialog', { name: 'Luz' })).getByRole('button', { name: 'Excluir' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Excluir “Luz”?' })).getByRole('button', { name: 'Excluir' }))

    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Resumo do mês' })).getByTestId('a-pagar')).toHaveTextContent('R$ 0,00'))
    expect(fetchMock.mock.calls.filter(([u]) => String(u) === '/api/month?month=2026-12')).toHaveLength(2)
    expect(onMudou).toHaveBeenCalled() // a pílula de saldo (na Casca) recarrega
  })
})

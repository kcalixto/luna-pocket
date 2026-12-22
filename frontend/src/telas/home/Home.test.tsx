import { MemoryRouter } from 'react-router'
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
    render(<Home mes="2026-12" eu={userA} users={[userA, userB]} today="2026-12-16" versao={0} onNovo={() => {}} onMudou={onMudou} />, {
      wrapper: MemoryRouter,
    })
    const user = userEvent.setup()
    const card = await screen.findByRole('region', { name: 'Resumo do mês' })
    expect(within(card).getByTestId('a-pagar')).toHaveTextContent('R$ 210,00')
    // o rodapé da lista usa os números do card
    expect(await screen.findByRole('list', { name: 'Totais do mês' })).toHaveTextContent(/Esperando separação\s*R\$\s210,00/)

    await user.click(await screen.findByRole('button', { name: /^Luz/ }))
    await user.click(within(screen.getByRole('dialog', { name: 'Luz' })).getByRole('button', { name: 'Excluir' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Excluir “Luz”?' })).getByRole('button', { name: 'Excluir' }))

    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Resumo do mês' })).getByTestId('a-pagar')).toHaveTextContent('R$ 0,00'))
    expect(fetchMock.mock.calls.filter(([u]) => String(u) === '/api/month?month=2026-12')).toHaveLength(2)
    expect(onMudou).toHaveBeenCalled() // a pílula de saldo (na Casca) recarrega
  })

  it('o seletor abre a home de UserB: a faixa, os números e a lista dela; "Voltar para a minha home" volta', async () => {
    const AGUA: DespesaConta = {
      ...LUZ,
      id: 'agua',
      name: 'Água',
      amount: 9500,
      effective_amount: 9500,
      responsible_user_id: 'userB',
      effective_user_id: 'userB',
      overdue: false,
    }
    const fetchMock = mockApi({
      'GET /api/categories': () => json(200, []),
      'GET /api/bills?month=2026-12': () => json(200, [{ kind: 'expense', expense: LUZ }]),
      'GET /api/bills?month=2026-12&user=userB': () => json(200, [{ kind: 'expense', expense: AGUA }]),
      'GET /api/month?month=2026-12': () => json(200, { month: '2026-12', expenses: [LUZ, AGUA], incomes: [] }),
    })
    render(<Home mes="2026-12" eu={userA} users={[userA, userB]} today="2026-12-16" versao={0} onNovo={() => {}} />, { wrapper: MemoryRouter })
    const user = userEvent.setup()
    const seletor = await screen.findByRole('group', { name: 'Home de' })
    expect(within(seletor).getByRole('button', { name: 'UserA · você' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('Você está vendo a home de UserB')).not.toBeInTheDocument()

    await user.click(within(seletor).getByRole('button', { name: 'UserB' }))
    expect(within(seletor).getByRole('button', { name: 'UserB' })).toHaveAttribute('aria-pressed', 'true')
    const faixa = screen.getByRole('region', { name: 'Você está vendo a home de UserB' })
    expect(faixa).toHaveTextContent('Dá para separar e pagar as contas de UserB. Os saques são só leitura.')
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'Resumo do mês' })).getByTestId('a-pagar')).toHaveTextContent('R$ 95,00'))
    expect(await screen.findByRole('button', { name: 'Separar Água' })).toBeInTheDocument()
    // o rodapé também é dela
    expect(screen.getByRole('list', { name: 'Totais do mês' })).toHaveTextContent(/Esperando separação\s*R\$\s95,00/)
    expect(fetchMock.mock.calls.some(([u]) => String(u) === '/api/bills?month=2026-12&user=userB')).toBe(true)

    await user.click(within(faixa).getByRole('button', { name: 'Voltar para a minha home' }))
    expect(screen.queryByRole('region', { name: /Você está vendo/ })).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Separar Luz' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Resumo do mês' })).getByTestId('a-pagar')).toHaveTextContent('R$ 210,00')
  })

  it('a home aberta pode vir de fora (a Casca a guarda, feature 23): pessoaId e onPessoa', async () => {
    mockApi({
      'GET /api/month?month=2026-12': () => json(200, { month: '2026-12', expenses: [], incomes: [] }),
      'GET /api/bills?month=2026-12&user=userB': () => json(200, []),
      'GET /api/categories': () => json(200, []),
    })
    const onPessoa = vi.fn<(id: string) => void>()
    render(<Home mes="2026-12" eu={userA} users={[userA, userB]} today="2026-12-16" versao={0} onNovo={() => {}} pessoaId="userB" onPessoa={onPessoa} />, {
      wrapper: MemoryRouter,
    })
    expect(await screen.findByText(/Você está vendo a home de/)).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: /UserA/ }))
    expect(onPessoa).toHaveBeenCalledWith('userA')
  })
})

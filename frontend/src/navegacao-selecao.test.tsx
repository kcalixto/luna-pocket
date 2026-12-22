import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { BrowserRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { json, mockApi } from './test-api'

// Com o BrowserRouter e o history.go de verdade do jsdom (o test-setup o
// simula sem mudar a URL, e o MemoryRouter ignora o window.history): o modo
// seleção da Home (feature 22) entra no histórico, e sair dele navegando para
// outra aba não pode devolver a entrada por cima da navegação.
const userA = { id: 'userA', name: 'UserA', color: '#8E7CFF' }
const userB = { id: 'userB', name: 'UserB', color: '#F28DB2' }
const farmacia = {
  id: 'farmacia',
  date: '2026-12-02',
  name: 'Farmácia',
  description: '',
  category_id: 'saude',
  amount: 20000,
  responsible_user_id: 'userA',
  repaid: 15000,
  remaining: 5000,
  repayments: [],
}
const ROTAS = {
  'GET /api/me': () => json(200, { user: userA, users: [userA, userB], today: '2026-12-16' }),
  'GET /api/month?month=2026-12': () => json(200, { month: '2026-12', expenses: [], incomes: [], withdrawals: [] }),
  'GET /api/bills?month=2026-12': () => json(200, [{ kind: 'withdrawal', withdrawal: farmacia }]),
  'GET /api/bills?month=2026-12&user=all': () => json(200, []),
  'GET /api/categories': () => json(200, []),
  'GET /api/balance': () => json(200, { balance: 83740 }),
}

afterEach(() => history.replaceState(null, '', '/'))

async function montar() {
  vi.mocked(history.go).mockRestore()
  mockApi(ROTAS)
  render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
  return screen.findByRole('button', { name: /^Farmácia:/ })
}
const abas = () => screen.getByRole('navigation', { name: 'Abas' })
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe('modo seleção e navegação (feature 22)', () => {
  it('ir para outra aba com a seleção aberta fica na aba nova', async () => {
    fireEvent.contextMenu(await montar())
    expect(screen.getByRole('button', { name: 'Sair da seleção' })).toBeInTheDocument()
    fireEvent.click(within(abas()).getByRole('link', { name: 'Gestão' }))
    await espera(200)
    expect(location.pathname).toBe('/gestao')
    expect(within(abas()).getByRole('button', { name: 'Novo lançamento' })).toBeInTheDocument()
  })

  it('sair pelo x continua devolvendo a entrada (o próximo voltar não fica morto)', async () => {
    fireEvent.contextMenu(await montar())
    const antes = history.length
    fireEvent.click(screen.getByRole('button', { name: 'Sair da seleção' }))
    await waitFor(() => expect(history.state?.lunaFolha).toBeUndefined())
    expect(location.pathname).toBe('/')
    expect(history.length).toBe(antes)
  })
})

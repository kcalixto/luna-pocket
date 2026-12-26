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

// a tela de Despesas (feature 23): os saques vêm do /api/month
const COM_SAQUE = { ...ROTAS, 'GET /api/month?month=2026-12': () => json(200, { month: '2026-12', expenses: [], incomes: [], withdrawals: [farmacia] }) }

async function abrirDespesas() {
  vi.mocked(history.go).mockRestore()
  mockApi(COM_SAQUE)
  render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  )
  fireEvent.click(await within(await screen.findByRole('region', { name: 'Resumo do mês' })).findByRole('link', { name: /^A pagar/ }))
  await waitFor(() => expect(location.pathname).toBe('/despesas'))
  return screen.findByRole('button', { name: /^Farmácia:/ })
}

describe('a tela de Despesas e o histórico (feature 23)', () => {
  it('o voltar do Android fecha a seleção e fica na tela; o próximo volta para a Home', async () => {
    fireEvent.contextMenu(await abrirDespesas())
    expect(screen.getByRole('button', { name: 'Sair da seleção' })).toBeInTheDocument()
    history.back()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Sair da seleção' })).not.toBeInTheDocument())
    await espera(100)
    expect(location.pathname).toBe('/despesas')
    history.back()
    await waitFor(() => expect(location.pathname).toBe('/'))
    expect(await screen.findByRole('region', { name: 'Resumo do mês' })).toBeInTheDocument()
  })

  it('o voltar da barra com a seleção aberta fica na Home', async () => {
    fireEvent.contextMenu(await abrirDespesas())
    fireEvent.click(screen.getByRole('link', { name: 'Voltar para a Home' }))
    await espera(200)
    expect(location.pathname).toBe('/')
    expect(within(abas()).getByRole('button', { name: 'Novo lançamento' })).toBeInTheDocument()
  })
})

describe('as ações em lote e o histórico (feature 25)', () => {
  const abrir = (nome: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: nome }))

  it('o voltar fecha a folha das ações, depois a seleção, e fica na Home', async () => {
    fireEvent.contextMenu(await montar())
    abrir('Ações da seleção')
    expect(screen.getByRole('dialog', { name: 'Ações da seleção' })).toBeInTheDocument()
    history.back()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Sair da seleção' })).toBeInTheDocument()
    history.back()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Sair da seleção' })).not.toBeInTheDocument())
    await espera(100)
    expect(location.pathname).toBe('/')
    expect(history.state?.lunaFolha).toBeUndefined()
  })

  it('concluir devolve as duas entradas (a do diálogo e a da seleção)', async () => {
    const linha = await montar()
    mockApi({ ...ROTAS, 'POST /api/withdrawals/repay/batch': () => json(200, { count: 1 }) })
    fireEvent.contextMenu(linha)
    abrir('Ações da seleção')
    abrir(/Restituir R\$/)
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Restituir 1 saque?' })).getByRole('button', { name: /^Restituir R\$/ }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(history.state?.lunaFolha).toBeUndefined())
    expect(location.pathname).toBe('/')
    expect(screen.queryByRole('button', { name: 'Sair da seleção' })).not.toBeInTheDocument()
  })
})

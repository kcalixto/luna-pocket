import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

const userA = { id: 'userA', name: 'UserA', color: '#8E7CFF' }
const userB = { id: 'userB', name: 'UserB', color: '#F28DB2' }

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

// responde por rota; o que não estiver aqui falha o teste
function mockApi(routes: Record<string, () => Response | Promise<Response>>) {
  const fetchMock = vi.fn<typeof fetch>((input, init) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`
    const route = routes[key]
    if (!route) throw new Error(`rota não esperada: ${key}`)
    return Promise.resolve(route())
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('App', () => {
  it('sem sessão mostra o Login', async () => {
    mockApi({ 'GET /api/me': () => json(401, { error: 'unauthorized' }) })
    render(<App />)
    expect(await screen.findByLabelText('Sua senha')).toBeInTheDocument()
  })

  it('com sessão mostra quem está dentro', async () => {
    mockApi({ 'GET /api/me': () => json(200, { user: userB, users: [userA, userB] }) })
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Olá, UserB' })).toBeInTheDocument()
  })

  it('sem conexão ao abrir mostra o Login', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(() => Promise.reject(new TypeError('Failed to fetch'))))
    render(<App />)
    expect(await screen.findByLabelText('Sua senha')).toBeInTheDocument()
  })

  it('entra e sai', async () => {
    const fetchMock = mockApi({
      'GET /api/me': () => json(401, { error: 'unauthorized' }),
      'POST /api/login': () => json(200, { user: userA }),
      'POST /api/logout': () => new Response(null, { status: 204 }),
    })
    render(<App />)
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Sua senha'), 'lua-cheia-1')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('heading', { name: 'Olá, UserA' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Sair' }))
    expect(await screen.findByLabelText('Sua senha')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/logout', expect.objectContaining({ method: 'POST' }))
  })

  it('avisa quando não deu para sair e continua dentro', async () => {
    mockApi({
      'GET /api/me': () => json(200, { user: userA, users: [userA, userB] }),
      'POST /api/logout': () => json(500, { error: 'internal' }),
    })
    render(<App />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Sair' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para sair. Tente de novo.')
    expect(screen.getByRole('heading', { name: 'Olá, UserA' })).toBeInTheDocument()
  })
})

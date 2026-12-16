import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

function mockHealth(response: Promise<Response>) {
  const fetchMock = vi.fn<typeof fetch>(() => response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('App (tela provisória da fundação)', () => {
  it('mostra a marca Luna', () => {
    mockHealth(new Promise(() => {}))
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Luna' })).toBeInTheDocument()
  })

  it('mostra "API ok" quando /api/health responde 200', async () => {
    const fetchMock = mockHealth(
      Promise.resolve(new Response(JSON.stringify({ status: 'ok', stage: 'dev' }), { status: 200 })),
    )
    render(<App />)
    expect(await screen.findByText('API ok')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/health', expect.objectContaining({ credentials: 'same-origin' }))
  })

  it('avisa quando a API não responde', async () => {
    mockHealth(Promise.reject(new TypeError('Failed to fetch')))
    render(<App />)
    expect(await screen.findByText('API indisponível')).toBeInTheDocument()
  })

  it('avisa quando /api/health devolve HTML (rota caiu no site, não na API)', async () => {
    mockHealth(
      Promise.resolve(new Response('<!doctype html><title>Luna</title>', { status: 200, headers: { 'content-type': 'text/html' } })),
    )
    render(<App />)
    expect(await screen.findByText('API indisponível')).toBeInTheDocument()
  })

  it('avisa quando a API responde erro', async () => {
    mockHealth(Promise.resolve(new Response('{}', { status: 502 })))
    render(<App />)
    expect(await screen.findByText('API indisponível')).toBeInTheDocument()
  })
})

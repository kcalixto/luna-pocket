import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { json, mockApi } from '../test-api'
import PilulaSaldo from './PilulaSaldo'

const montar = (versao = 0) => (
  <MemoryRouter>
    <PilulaSaldo versao={versao} />
  </MemoryRouter>
)

describe('PilulaSaldo', () => {
  it('Main.png: "SALDO R$ 837,40", um link para a Gestão', async () => {
    mockApi({ 'GET /api/balance': () => json(200, { balance: 83740 }) })
    render(montar())
    const pilula = await screen.findByRole('link', { name: 'Saldo R$ 837,40' })
    expect(pilula).toHaveAttribute('href', '/gestao')
    expect(pilula).toHaveTextContent('Saldo')
  })

  it('versão nova recarrega', async () => {
    const fetchMock = mockApi({ 'GET /api/balance': [() => json(200, { balance: 83740 }), () => json(200, { balance: 88740 })] })
    const { rerender } = render(montar(0))
    await screen.findByRole('link', { name: 'Saldo R$ 837,40' })
    rerender(montar(1))
    expect(await screen.findByRole('link', { name: 'Saldo R$ 887,40' })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('sem resposta: "—"', async () => {
    mockApi({ 'GET /api/balance': () => json(500, {}) })
    render(montar())
    await waitFor(() => expect(screen.getByRole('link', { name: 'Saldo —' })).toBeInTheDocument())
  })
})

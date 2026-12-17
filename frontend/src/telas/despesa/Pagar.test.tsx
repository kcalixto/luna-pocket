import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { DespesaConta } from '../../api/despesas'
import { json, mockApi } from '../../test-api'
import Pagar from './Pagar'
import { GAS } from './fixtures-teste'

type Rotas = Parameters<typeof mockApi>[0]

function montar(rotas: Rotas = {}) {
  const fetchMock = mockApi({ 'GET /api/balance': () => json(200, { balance: 83740 }), ...rotas })
  const onFeito = vi.fn<(d: DespesaConta) => void>()
  const onFechar = vi.fn<() => void>()
  render(<Pagar despesa={GAS} onFeito={onFeito} onFechar={onFechar} />)
  return { user: userEvent.setup(), fetchMock, onFeito, onFechar }
}

const folha = () => screen.getByRole('dialog', { name: 'Pagar conta' })
const paga = { ...GAS, status: 'paid' as const, payment: { amount: 13000, date: '2026-12-16' } }

describe('Pagar', () => {
  it('sugere o valor separado, sem escolher pessoa, com a prévia do saldo', async () => {
    montar()
    expect(folha()).toHaveTextContent('Gás · vence 14/12 · atrasada')
    expect(within(folha()).getByRole('button', { name: /Quanto pagar/ })).toHaveTextContent('R$ 130,00')
    expect(folha()).toHaveTextContent('Sugerido: o valor separado. Pode ser mais ou menos que isso.')
    expect(within(folha()).queryByRole('radio')).not.toBeInTheDocument()
    expect(await within(folha()).findByTestId('previa-saldo')).toHaveTextContent(/R\$ 837,40.*R\$ 707,40/)
  })

  it('confirmar manda id e valor', async () => {
    const { user, fetchMock, onFeito } = montar({ 'POST /api/expenses/pay': () => json(200, { expense: paga }) })
    await user.click(within(folha()).getByRole('button', { name: 'Pagar R$ 130,00' }))
    await waitFor(() => expect(onFeito).toHaveBeenCalledWith(paga))
    const chamada = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(JSON.parse(String(chamada[1]!.body))).toEqual({ id: 'gas', amount: 13000 })
  })

  it('pagar mais que o saldo deixa a prévia negativa, e é permitido', async () => {
    const { user } = montar({ 'GET /api/balance': () => json(200, { balance: 10000 }) })
    const previa = await within(folha()).findByTestId('previa-saldo')
    expect(previa).toHaveTextContent(/-R\$ 30,00/)
    expect(previa.querySelector('.previa-saldo-novo')).toHaveClass('negativo')
    expect(within(folha()).getByRole('button', { name: /^Pagar R\$/ })).toBeEnabled()
    await user.click(within(folha()).getByRole('button', { name: /Quanto pagar/ }))
    expect(screen.getByRole('dialog', { name: 'Calculadora' })).toBeInTheDocument()
  })

  it('erro 409 avisa na folha', async () => {
    const { user } = montar({ 'POST /api/expenses/pay': () => json(409, { error: 'not_reserved' }) })
    await user.click(within(folha()).getByRole('button', { name: /^Pagar R\$/ }))
    expect(await within(folha()).findByRole('alert')).toHaveTextContent('Essa despesa mudou enquanto você olhava. Feche e abra de novo.')
  })

  it('erro genérico diz "pagar"', async () => {
    const { user } = montar({ 'POST /api/expenses/pay': () => json(500, {}) })
    await user.click(within(folha()).getByRole('button', { name: /^Pagar R\$/ }))
    expect(await within(folha()).findByRole('alert')).toHaveTextContent('Não deu para pagar. Tente de novo.')
  })
})

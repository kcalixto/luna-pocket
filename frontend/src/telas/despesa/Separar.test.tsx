import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { DespesaConta } from '../../api/despesas'
import { json, mockApi } from '../../test-api'
import Separar from './Separar'
import { despesa, userA, userB } from './fixtures-teste'

type Rotas = Parameters<typeof mockApi>[0]

function montar(rotas: Rotas = {}, d: DespesaConta = despesa()) {
  const fetchMock = mockApi({ 'GET /api/balance': () => json(200, { balance: 83740 }), ...rotas })
  const onFeito = vi.fn<(d: DespesaConta) => void>()
  const onFechar = vi.fn<() => void>()
  render(<Separar despesa={d} eu={userA} users={[userA, userB]} onFeito={onFeito} onFechar={onFechar} />)
  return { user: userEvent.setup(), fetchMock, onFeito, onFechar }
}

const folha = () => screen.getByRole('dialog', { name: 'Separar dinheiro' })
const corpo = (fetchMock: ReturnType<typeof mockApi>) => {
  const chamada = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')
  return chamada ? JSON.parse(String(chamada[1]!.body)) : undefined
}
const separada = despesa({ status: 'reserved', reservation: { user_id: 'userA', amount: 21000, date: '2026-12-16' } })

describe('Separar', () => {
  it('abre com o valor da despesa, quem está logado e a prévia do saldo (Luz: 837,40 → 1.047,40)', async () => {
    montar()
    expect(folha()).toHaveTextContent('Luz · vence 10/12 · atrasada')
    expect(within(folha()).getByRole('button', { name: /Quanto separar/ })).toHaveTextContent('R$ 210,00')
    expect(within(folha()).getByText('Sugerido: o valor da despesa. Ajuste se a conta veio diferente.')).toBeInTheDocument()
    const quem = within(folha()).getByRole('group', { name: 'Quem está separando' })
    expect(within(quem).getByRole('radio', { name: /UserA · você/ })).toBeChecked()
    expect(within(quem).getByRole('radio', { name: /UserB/ })).not.toBeChecked()
    const previa = await within(folha()).findByTestId('previa-saldo')
    expect(previa).toHaveTextContent(/R\$ 837,40.*R\$ 1\.047,40/)
    expect(folha()).toHaveTextContent('Separar é o pagamento de fato: a despesa passa a contar para quem separou.')
  })

  it('confirmar manda id, valor e quem separa, e devolve a despesa separada', async () => {
    const { user, fetchMock, onFeito } = montar({ 'POST /api/expenses/reserve': () => json(200, { expense: separada }) })
    await user.click(within(folha()).getByRole('button', { name: 'Separar R$ 210,00' }))
    await waitFor(() => expect(onFeito).toHaveBeenCalledWith(separada))
    expect(corpo(fetchMock)).toEqual({ id: 'luz', amount: 21000, user_id: 'userA' })
  })

  it('quem separa pode ser a outra pessoa', async () => {
    const { user, fetchMock, onFeito } = montar({ 'POST /api/expenses/reserve': () => json(200, { expense: separada }) })
    await user.click(within(folha()).getByRole('radio', { name: /UserB/ }))
    await user.click(within(folha()).getByRole('button', { name: /^Separar R\$/ }))
    await waitFor(() => expect(onFeito).toHaveBeenCalled())
    expect(corpo(fetchMock).user_id).toBe('userB')
  })

  it('o valor vem da calculadora empilhada, e a prévia acompanha', async () => {
    const { user, fetchMock, onFeito } = montar({ 'POST /api/expenses/reserve': () => json(200, { expense: separada }) })
    await within(folha()).findByTestId('previa-saldo')
    await user.click(within(folha()).getByRole('button', { name: /Quanto separar/ }))
    const calc = screen.getByRole('dialog', { name: 'Calculadora' })
    expect(within(calc).getByTestId('visor')).toHaveTextContent('210')
    for (const t of ['Limpar', '2', '5', '0']) await user.click(within(calc).getByRole('button', { name: t }))
    await user.click(within(calc).getByRole('button', { name: 'Usar R$ 250,00' }))
    expect(screen.queryByRole('dialog', { name: 'Calculadora' })).not.toBeInTheDocument()
    expect(within(folha()).getByTestId('previa-saldo')).toHaveTextContent(/R\$ 1\.087,40/)
    await user.click(within(folha()).getByRole('button', { name: 'Separar R$ 250,00' }))
    await waitFor(() => expect(onFeito).toHaveBeenCalled())
    expect(corpo(fetchMock).amount).toBe(25000)
  })

  it('sem o saldo, a prévia some e separar continua possível', async () => {
    const { user, onFeito } = montar({
      'GET /api/balance': () => json(500, {}),
      'POST /api/expenses/reserve': () => json(200, { expense: separada }),
    })
    await user.click(within(folha()).getByRole('button', { name: /^Separar R\$/ }))
    await waitFor(() => expect(onFeito).toHaveBeenCalled())
    expect(screen.queryByTestId('previa-saldo')).not.toBeInTheDocument()
  })

  it.each([
    [409, 'not_pending', 'Essa despesa mudou enquanto você olhava. Feche e abra de novo.'],
    [404, 'not_found', 'Essa despesa não existe mais.'],
    [500, 'internal', 'Não deu para separar. Tente de novo.'],
  ])('erro %i %s avisa na folha', async (status, error, texto) => {
    const { user, onFeito } = montar({ 'POST /api/expenses/reserve': () => json(status, { error }) })
    await user.click(within(folha()).getByRole('button', { name: /^Separar R\$/ }))
    expect(await within(folha()).findByRole('alert')).toHaveTextContent(texto)
    expect(onFeito).not.toHaveBeenCalled()
  })

  it('enquanto envia, Cancelar fica desabilitado (a separação já foi pedida)', async () => {
    const { user } = montar({ 'POST /api/expenses/reserve': () => new Promise<Response>(() => {}) })
    await user.click(within(folha()).getByRole('button', { name: /^Separar R\$/ }))
    expect(within(folha()).getByRole('button', { name: 'Cancelar' })).toBeDisabled()
    expect(within(folha()).getByRole('button', { name: /^Separar R\$/ })).toBeDisabled()
  })

  it('409 ou 404 avisa o pai para recarregar a lista; erro genérico não', async () => {
    const onDesatualizada = vi.fn<() => void>()
    mockApi({
      'GET /api/balance': () => json(200, { balance: 83740 }),
      'POST /api/expenses/reserve': [() => json(500, {}), () => json(409, { error: 'not_pending' })],
    })
    render(<Separar despesa={despesa()} eu={userA} users={[userA, userB]} onFeito={vi.fn<(d: DespesaConta) => void>()} onFechar={vi.fn<() => void>()} onDesatualizada={onDesatualizada} />)
    const user = userEvent.setup()
    await user.click(within(folha()).getByRole('button', { name: /^Separar R\$/ }))
    await within(folha()).findByRole('alert')
    expect(onDesatualizada).not.toHaveBeenCalled()
    await user.click(within(folha()).getByRole('button', { name: /^Separar R\$/ }))
    await waitFor(() => expect(onDesatualizada).toHaveBeenCalledTimes(1))
  })

  it('Cancelar fecha', async () => {
    const { user, onFechar } = montar()
    await user.click(within(folha()).getByRole('button', { name: 'Cancelar' }))
    expect(onFechar).toHaveBeenCalled()
  })
})

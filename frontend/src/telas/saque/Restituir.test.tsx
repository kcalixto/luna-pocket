import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Saque } from '../../api/saques'
import { json, mockApi } from '../../test-api'
import { FARMACIA, SAUDE } from './fixtures-teste'
import Restituir from './Restituir'

type Rotas = Parameters<typeof mockApi>[0]

function montar(rotas: Rotas = {}) {
  const fetchMock = mockApi({ 'GET /api/balance': () => json(200, { balance: 83740 }), ...rotas })
  const onFeito = vi.fn<(s: Saque) => void>()
  const onFechar = vi.fn<() => void>()
  const onDesatualizada = vi.fn<() => void>()
  render(<Restituir saque={FARMACIA} categoria={SAUDE} onFeito={onFeito} onFechar={onFechar} onDesatualizada={onDesatualizada} />)
  return { user: userEvent.setup(), fetchMock, onFeito, onFechar, onDesatualizada }
}

const folha = () => screen.getByRole('dialog', { name: 'Restituir saque' })
const corpo = (fetchMock: ReturnType<typeof mockApi>) => {
  const chamada = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')
  return chamada ? JSON.parse(String(chamada[1]!.body)) : undefined
}
const quitado = { ...FARMACIA, repaid: 20000, remaining: 0, repayments: [...FARMACIA.repayments, { amount: 5000, date: '2026-12-16' }] }

async function digitar(user: ReturnType<typeof userEvent.setup>, teclas: string[]) {
  await user.click(within(folha()).getByRole('button', { name: /Quanto devolver agora/ }))
  const calc = screen.getByRole('dialog', { name: 'Calculadora' })
  for (const t of ['Limpar', ...teclas]) await user.click(within(calc).getByRole('button', { name: t }))
  await user.click(within(calc).getByRole('button', { name: /^Usar R\$/ }))
}

describe('Restituir', () => {
  it('Restituir.png: o subtítulo, o devolvido, o que falta, o sugerido, o chip e a prévia (837,40 → 887,40)', async () => {
    montar()
    expect(folha()).toHaveTextContent('Farmácia · Saúde · 02/12')
    const quadro = within(folha()).getByTestId('devolvido')
    expect(quadro).toHaveTextContent('Devolvido')
    expect(quadro).toHaveTextContent('R$ 150,00 de R$ 200,00')
    expect(quadro).toHaveTextContent('Falta R$ 50,00')
    expect(within(quadro).getByRole('progressbar', { name: 'Devolvido' })).toHaveAttribute('value', '15000')
    expect(within(folha()).getByRole('button', { name: /Quanto devolver agora/ })).toHaveTextContent('R$ 50,00')
    expect(folha()).toHaveTextContent('Sugerido: o que falta. Pode devolver só uma parte.')
    expect(within(folha()).getByRole('button', { name: 'Tudo · R$ 50,00' })).toHaveAttribute('aria-pressed', 'true')
    expect(await within(folha()).findByTestId('previa-saldo')).toHaveTextContent(/R\$ 837,40.*R\$ 887,40/)
    expect(within(folha()).getByRole('button', { name: 'Restituir R$ 50,00' })).toBeInTheDocument()
  })

  it('restituir tudo manda {id, amount} e devolve o saque', async () => {
    const { user, fetchMock, onFeito } = montar({ 'POST /api/withdrawals/repay': () => json(200, { withdrawal: quitado }) })
    await user.click(within(folha()).getByRole('button', { name: /^Restituir R\$/ }))
    await waitFor(() => expect(onFeito).toHaveBeenCalledWith(quitado))
    expect(corpo(fetchMock)).toEqual({ id: 'farmacia', amount: 5000 })
  })

  it('uma parte pela calculadora; o chip "Tudo" volta para o que falta', async () => {
    const { user, fetchMock, onFeito } = montar({ 'POST /api/withdrawals/repay': () => json(200, { withdrawal: FARMACIA }) })
    await within(folha()).findByTestId('previa-saldo')
    await digitar(user, ['2', '5'])
    expect(within(folha()).getByTestId('previa-saldo')).toHaveTextContent(/R\$ 862,40/)
    expect(within(folha()).getByRole('button', { name: /^Tudo/ })).toHaveAttribute('aria-pressed', 'false')
    await user.click(within(folha()).getByRole('button', { name: /^Tudo/ }))
    expect(within(folha()).getByRole('button', { name: /Quanto devolver agora/ })).toHaveTextContent('R$ 50,00')
    await digitar(user, ['2', '5'])
    await user.click(within(folha()).getByRole('button', { name: 'Restituir R$ 25,00' }))
    await waitFor(() => expect(onFeito).toHaveBeenCalled())
    expect(corpo(fetchMock).amount).toBe(2500)
  })

  it('acima do que falta é recusado antes de mandar', async () => {
    const { user, fetchMock } = montar()
    await digitar(user, ['6', '0'])
    await user.click(within(folha()).getByRole('button', { name: /^Restituir R\$/ }))
    expect(within(folha()).getByRole('alert')).toHaveTextContent('Esse valor passa do que falta devolver (R$ 50,00).')
    expect(corpo(fetchMock)).toBeUndefined()
  })

  it.each([
    [json(409, { error: 'conflict' }), 'Esse saque mudou enquanto você olhava. Feche e abra de novo.', true],
    [json(404, { error: 'not_found' }), 'Esse saque não existe mais.', true],
    [json(400, { error: 'exceeds_remaining' }), 'Esse valor passa do que falta devolver (R$ 50,00).', true],
    [json(403, { error: 'not_responsible' }), 'Só quem fez o saque pode mexer nele.', false],
    [json(500, {}), 'Não deu para restituir. Tente de novo.', false],
  ])('erro %#: avisa na folha', async (resposta, texto, recarrega) => {
    const { user, onFeito, onDesatualizada } = montar({ 'POST /api/withdrawals/repay': () => resposta })
    await user.click(within(folha()).getByRole('button', { name: /^Restituir R\$/ }))
    expect(await within(folha()).findByRole('alert')).toHaveTextContent(texto)
    expect(onFeito).not.toHaveBeenCalled()
    expect(onDesatualizada).toHaveBeenCalledTimes(recarrega ? 1 : 0)
  })
})

import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { DespesaConta } from '../../api/despesas'
import { json, mockApi } from '../../test-api'
import ExcluirDespesa from './ExcluirDespesa'
import { GAS, despesa } from './fixtures-teste'

type Rotas = Parameters<typeof mockApi>[0]

const STREAMING = despesa({
  id: 'streaming@2026-12-18',
  name: 'Streaming',
  date: '2026-12-18',
  frequency: 'fixed',
  amount: 5590,
  effective_amount: 5590,
  overdue: false,
})
const SOFA = despesa({ id: 'sofa', name: 'Sofá', frequency: 'installment', amount: 45000, installment: { n: 3, of: 10 } })

function montar(d: DespesaConta, rotas: Rotas = {}) {
  const fetchMock = mockApi({ 'POST /api/expenses/delete': () => new Response(null, { status: 204 }), ...rotas })
  const onExcluida = vi.fn<() => void>()
  const onDesatualizada = vi.fn<() => void>()
  const onFechar = vi.fn<() => void>()
  render(<ExcluirDespesa despesa={d} onExcluida={onExcluida} onDesatualizada={onDesatualizada} onFechar={onFechar} />)
  return { user: userEvent.setup(), fetchMock, onExcluida, onDesatualizada, onFechar }
}

const corpo = (fetchMock: ReturnType<typeof mockApi>) => JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))

describe('ExcluirDespesa', () => {
  it('fixa (Alcance.png): pergunta o alcance com "Só esta ocorrência" marcada', async () => {
    const { user, fetchMock, onExcluida } = montar(STREAMING)
    const dialogo = screen.getByRole('dialog', { name: 'Excluir “Streaming”?' })
    expect(dialogo).toHaveTextContent('Despesa fixa · R$ 55,90 todo dia 18.')
    expect(within(dialogo).getByRole('radio', { name: /Só esta ocorrência/ })).toBeChecked()
    const proximas = within(dialogo).getByRole('radio', { name: /Esta e todas as próximas não finalizadas/ })
    expect(proximas).not.toBeChecked()
    expect(dialogo).toHaveTextContent('Apaga as próximas que ainda estão pendentes. Separadas e pagas ficam.')

    await user.click(proximas)
    await user.click(within(dialogo).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(onExcluida).toHaveBeenCalledTimes(1))
    expect(corpo(fetchMock)).toEqual({ id: 'streaming@2026-12-18', scope: 'this_and_following' })
  })

  it('única: confirmação simples, sem alcance', async () => {
    const { user, fetchMock, onExcluida } = montar(despesa())
    const dialogo = screen.getByRole('dialog', { name: 'Excluir “Luz”?' })
    expect(dialogo).toHaveTextContent('Despesa única · R$ 210,00.')
    expect(within(dialogo).queryByRole('radio')).not.toBeInTheDocument()
    await user.click(within(dialogo).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(onExcluida).toHaveBeenCalledTimes(1))
    expect(corpo(fetchMock)).toEqual({ id: 'luz' })
  })

  it('parcelada: o subtítulo diz a parcela; o padrão é só esta', async () => {
    const { user, fetchMock } = montar(SOFA)
    const dialogo = screen.getByRole('dialog', { name: 'Excluir “Sofá”?' })
    expect(dialogo).toHaveTextContent('Parcela 3/10 · R$ 450,00.')
    await user.click(within(dialogo).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(corpo(fetchMock)).toEqual({ id: 'sofa', scope: 'only_this' })
  })

  it('separada: avisa que o dinheiro volta para o saldo', () => {
    montar(GAS)
    expect(screen.getByRole('dialog', { name: 'Excluir “Gás”?' })).toHaveTextContent('Ela já foi separada: o que foi separado e pago volta para o saldo.')
  })

  it('pendente: sem o aviso', () => {
    montar(despesa())
    expect(screen.getByRole('dialog')).not.toHaveTextContent('Ela já foi separada')
  })

  it('409 avisa, pede a recarga e não fecha', async () => {
    const { user, onExcluida, onDesatualizada } = montar(despesa(), { 'POST /api/expenses/delete': () => json(409, { error: 'conflict' }) })
    await user.click(screen.getByRole('button', { name: 'Excluir' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Essa despesa mudou enquanto você olhava. Feche e abra de novo.')
    expect(onDesatualizada).toHaveBeenCalledTimes(1)
    expect(onExcluida).not.toHaveBeenCalled()
  })

  it('falha genérica: "Não deu para excluir" e não pede recarga', async () => {
    const { user, onDesatualizada } = montar(despesa(), { 'POST /api/expenses/delete': () => json(500, { error: 'internal' }) })
    await user.click(screen.getByRole('button', { name: 'Excluir' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não deu para excluir. Tente de novo.')
    expect(onDesatualizada).not.toHaveBeenCalled()
  })

  it('enquanto envia, Cancelar e Excluir ficam desabilitados; Cancelar fecha', async () => {
    let soltar: (r: Response) => void = () => {}
    const { user, onFechar } = montar(despesa(), {
      'POST /api/expenses/delete': () => new Promise<Response>((r) => (soltar = r)),
    })
    await user.click(screen.getByRole('button', { name: 'Excluir' }))
    expect(screen.getByRole('button', { name: 'Excluir' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
    soltar(json(500, {}))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancelar' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onFechar).toHaveBeenCalledTimes(1)
  })
})

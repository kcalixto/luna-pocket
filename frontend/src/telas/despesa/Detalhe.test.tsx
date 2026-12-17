import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { DespesaConta } from '../../api/despesas'
import { json, mockApi } from '../../test-api'
import Detalhe from './Detalhe'
import { CONTAS_DA_CASA, GAS, despesa, userA, userB } from './fixtures-teste'

type Rotas = Parameters<typeof mockApi>[0]

function montar(d: DespesaConta, rotas: Rotas = {}) {
  const fetchMock = mockApi({ 'GET /api/balance': () => json(200, { balance: 83740 }), ...rotas })
  const onMudou = vi.fn<() => void>()
  const onFechar = vi.fn<() => void>()
  const onExcluida = vi.fn<() => void>()
  render(
    <Detalhe despesa={d} categoria={CONTAS_DA_CASA} eu={userA} users={[userA, userB]} onMudou={onMudou} onExcluida={onExcluida} onFechar={onFechar} />,
  )
  return { user: userEvent.setup(), fetchMock, onMudou, onFechar, onExcluida }
}

const detalhe = (nome = 'Gás') => screen.getByRole('dialog', { name: nome })
const passo = (nome: string) => screen.getByRole('listitem', { name: nome })
const PAGO = { ...GAS, status: 'paid' as const, overdue: false, effective_amount: 15000, payment: { amount: 15000, date: '2026-12-16' } }
const PENDENTE_GAS = { ...GAS, status: 'pending' as const, effective_user_id: 'userB', reservation: undefined }

describe('Detalhe', () => {
  it('a separada (Gás, Detalhe.png): categoria, valor, venceu, chips e o passo a passo', () => {
    montar(GAS)
    expect(detalhe()).toHaveTextContent('Contas da casa · única')
    expect(within(detalhe()).getByTestId('detalhe-valor')).toHaveTextContent('R$ 130,00')
    expect(detalhe()).toHaveTextContent('Venceu em 14/12')
    expect(detalhe()).toHaveTextContent('Responsável: UserB')
    expect(within(detalhe()).getByText('Conta para: UserA')).toBeInTheDocument()
    expect(passo('Pendente')).toHaveTextContent('Criada em 01/12 com UserB como responsável.')
    expect(passo('Pagamento pendente')).toHaveTextContent('UserA separou R$ 130,00 em 13/12. Separar é o pagamento de fato.')
    expect(passo('Paga')).toHaveTextContent('Registre quando a conta for quitada. Ela sai da lista.')
    expect(within(detalhe()).getByRole('button', { name: 'Pagar R$ 130,00' })).toBeInTheDocument()
    expect(within(detalhe()).getByRole('button', { name: 'Desfazer separação' })).toBeInTheDocument()
    expect(detalhe()).toHaveTextContent('Volta para Pendente e tira R$ 130,00 do saldo.')
    // Detalhe.png: lápis e lixeira no lugar do x
    expect(within(detalhe()).getByRole('button', { name: 'Editar' })).toBeInTheDocument()
    expect(within(detalhe()).getByRole('button', { name: 'Excluir' })).toBeInTheDocument()
    expect(within(detalhe()).queryByRole('button', { name: 'Fechar' })).not.toBeInTheDocument()
  })

  it('a pendente sem data de criação: "é responsável", Separar e sem Desfazer', () => {
    montar(despesa({ overdue: false, date: '2026-12-18' }))
    const d = detalhe('Luz')
    expect(d).not.toHaveTextContent('Venceu em')
    expect(passo('Pendente')).toHaveTextContent('UserA é responsável.')
    expect(passo('Pagamento pendente')).toHaveTextContent('Separe o dinheiro na conta conjunta. Separar é o pagamento de fato.')
    expect(within(d).getByRole('button', { name: 'Separar R$ 210,00' })).toBeInTheDocument()
    expect(within(d).queryByRole('button', { name: /Desfazer/ })).not.toBeInTheDocument()
  })

  it('a frequência no subtítulo: fixa e parcelada', () => {
    montar(despesa({ frequency: 'installment', name: 'Sofá', installment: { n: 3, of: 10 } }))
    expect(detalhe('Sofá · 3/10')).toHaveTextContent('Contas da casa · parcelada')
  })

  it('a paga: "Paga com", Desfazer pagamento e nenhum próximo passo', () => {
    montar(PAGO)
    expect(passo('Paga')).toHaveTextContent('Paga com R$ 150,00 em 16/12.')
    expect(within(detalhe()).getByTestId('detalhe-valor')).toHaveTextContent('R$ 150,00')
    expect(within(detalhe()).getByRole('button', { name: 'Desfazer pagamento' })).toBeInTheDocument()
    expect(detalhe()).toHaveTextContent('Volta para Separada e devolve R$ 150,00 ao saldo.')
    expect(within(detalhe()).queryByRole('button', { name: /^(Separar|Pagar) R\$/ })).not.toBeInTheDocument()
  })

  it('separar pelo Detalhe abre a folha empilhada; o Detalhe continua aberto no estado novo', async () => {
    const { user, onMudou } = montar(PENDENTE_GAS, { 'POST /api/expenses/reserve': () => json(200, { expense: GAS }) })
    await user.click(within(detalhe()).getByRole('button', { name: 'Separar R$ 130,00' }))
    const folha = screen.getByRole('dialog', { name: 'Separar dinheiro' })
    await user.click(within(folha).getByRole('button', { name: /^Separar R\$/ }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Separar dinheiro' })).not.toBeInTheDocument())
    expect(onMudou).toHaveBeenCalledTimes(1)
    expect(within(detalhe()).getByRole('button', { name: 'Desfazer separação' })).toBeInTheDocument()
    expect(within(detalhe()).getByText('Conta para: UserA')).toBeInTheDocument()
  })

  it('pagar pelo Detalhe abre a folha Pagar', async () => {
    const { user, onMudou } = montar(GAS, { 'POST /api/expenses/pay': () => json(200, { expense: PAGO }) })
    await user.click(within(detalhe()).getByRole('button', { name: 'Pagar R$ 130,00' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Pagar conta' })).getByRole('button', { name: /^Pagar R\$/ }))
    expect(await within(detalhe()).findByRole('button', { name: 'Desfazer pagamento' })).toBeInTheDocument()
    expect(onMudou).toHaveBeenCalledTimes(1)
  })

  it('desfazer separação volta a pendente, com o Detalhe aberto', async () => {
    const { user, fetchMock, onMudou } = montar(GAS, { 'POST /api/expenses/undo': () => json(200, { expense: PENDENTE_GAS }) })
    await user.click(within(detalhe()).getByRole('button', { name: 'Desfazer separação' }))
    expect(await within(detalhe()).findByRole('button', { name: 'Separar R$ 130,00' })).toBeInTheDocument()
    expect(within(detalhe()).getByText('Conta para: UserB')).toBeInTheDocument()
    // o botão clicado sumiu: o foco vai para o passo a passo, que diz o estado novo
    expect(within(detalhe()).getByRole('list')).toHaveFocus()
    const chamada = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!
    expect(JSON.parse(String(chamada[1]!.body))).toEqual({ id: 'gas' })
    expect(onMudou).toHaveBeenCalledTimes(1)
  })

  it('409 ao desfazer avisa no Detalhe e recarrega a lista de trás', async () => {
    const { user, onMudou } = montar(GAS, { 'POST /api/expenses/undo': () => json(409, { error: 'conflict' }) })
    await user.click(within(detalhe()).getByRole('button', { name: 'Desfazer separação' }))
    expect(await within(detalhe()).findByRole('alert')).toHaveTextContent('Essa despesa mudou enquanto você olhava. Feche e abra de novo.')
    expect(onMudou).toHaveBeenCalledTimes(1)
  })

  it('o foco volta ao passo a passo depois de separar pela folha empilhada', async () => {
    const { user } = montar(PENDENTE_GAS, { 'POST /api/expenses/reserve': () => json(200, { expense: GAS }) })
    await user.click(within(detalhe()).getByRole('button', { name: 'Separar R$\u00a0130,00' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Separar dinheiro' })).getByRole('button', { name: /^Separar R\$/ }))
    await waitFor(() => expect(within(detalhe()).getByRole('list')).toHaveFocus())
  })

  it('erro genérico ao desfazer', async () => {
    const { user, onMudou } = montar(GAS, { 'POST /api/expenses/undo': () => json(500, {}) })
    await user.click(within(detalhe()).getByRole('button', { name: 'Desfazer separação' }))
    expect(await within(detalhe()).findByRole('alert')).toHaveTextContent('Não deu para desfazer. Tente de novo.')
    expect(onMudou).not.toHaveBeenCalled()
  })

  it('Editar abre o formulário empilhado; salvar mostra a despesa nova (e a categoria nova) e recarrega a lista', async () => {
    const MORADIA = { id: 'moradia', name: 'Moradia', color: '#7C9CFF', icon: 'house', count: 2 }
    const { user, onMudou, fetchMock } = montar(despesa({ overdue: false }), {
      'GET /api/categories': () => json(200, [CONTAS_DA_CASA, MORADIA]),
      'PUT /api/expenses': () => json(200, { expense: despesa({ overdue: false, name: 'Energia', amount: 22000, effective_amount: 22000, category_id: 'moradia' }) }),
    })
    await user.click(within(detalhe('Luz')).getByRole('button', { name: 'Editar' }))
    const form = screen.getByRole('dialog', { name: 'Editar despesa' })
    await user.click(await within(form).findByRole('button', { name: /Categoria.*Contas da casa/ }))
    await user.click(await within(screen.getByRole('dialog', { name: 'Escolher categoria' })).findByRole('button', { name: 'Moradia' }))
    await user.click(within(form).getByRole('button', { name: 'Salvar alterações' }))

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar despesa' })).not.toBeInTheDocument())
    const d = detalhe('Energia')
    expect(within(d).getByTestId('detalhe-valor')).toHaveTextContent('R$ 220,00')
    expect(d).toHaveTextContent('Moradia · única')
    expect(onMudou).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(true)
  })

  it('Excluir abre a confirmação; excluir avisa o pai', async () => {
    const { user, onExcluida } = montar(despesa({ overdue: false }), {
      'POST /api/expenses/delete': () => new Response(null, { status: 204 }),
    })
    await user.click(within(detalhe('Luz')).getByRole('button', { name: 'Excluir' }))
    const confirmar = screen.getByRole('dialog', { name: 'Excluir “Luz”?' })
    await user.click(within(confirmar).getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(onExcluida).toHaveBeenCalledTimes(1))
  })

  it('Cancelar a exclusão volta ao Detalhe', async () => {
    const { user, onExcluida } = montar(despesa({ overdue: false }))
    await user.click(within(detalhe('Luz')).getByRole('button', { name: 'Excluir' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Excluir “Luz”?' })).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog', { name: 'Excluir “Luz”?' })).not.toBeInTheDocument()
    expect(detalhe('Luz')).toBeInTheDocument()
    expect(onExcluida).not.toHaveBeenCalled()
  })
})

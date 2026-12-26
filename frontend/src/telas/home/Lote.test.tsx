import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { json, mockApi } from '../../test-api'
import { userA, userB } from '../gestao/fixtures-teste'
import AcoesLote from './AcoesLote'
import ConfirmarLote from './ConfirmarLote'
import type { AcaoLote } from './lote'

const SEPARAR: AcaoLote = {
  tipo: 'separar',
  itens: [
    { id: 'luz', amount: 21000 },
    { id: 'sofa', amount: 45000 },
    { id: 'streaming@2026-12-18', amount: 5590 },
  ],
  total: 71590,
}
const PAGAR: AcaoLote = {
  tipo: 'pagar',
  itens: [
    { id: 'gas', amount: 13000 },
    { id: 'internet', amount: 12000 },
  ],
  total: 25000,
}
const RESTITUIR: AcaoLote = { tipo: 'restituir', itens: [{ id: 'farmacia', amount: 5000 }], total: 5000 }

describe('a folha "Ações da seleção" (feature 25)', () => {
  function montar(acoes: AcaoLote[], fora = 0) {
    const onEscolher = vi.fn<(a: AcaoLote) => void>()
    render(<AcoesLote acoes={acoes} fora={fora} onEscolher={onEscolher} onFechar={() => {}} />)
    return { user: userEvent.setup(), onEscolher, folha: screen.getByRole('dialog', { name: 'Ações da seleção' }) }
  }

  it('uma linha por ação, com quantas e quanto; tocar escolhe', async () => {
    const { user, onEscolher, folha } = montar([SEPARAR, PAGAR, RESTITUIR])
    const linhas = within(folha)
      .getAllByRole('button')
      .filter((b) => b.classList.contains('acao-lote'))
    expect(linhas.map((l) => l.textContent?.replace(/\s/g, ' '))).toEqual([
      '3 selecionadas Separar R$ 715,90',
      '2 selecionadas Pagar R$ 250,00',
      '1 selecionada Restituir R$ 50,00',
    ])
    expect(folha).not.toHaveTextContent(/de fora/)
    await user.click(linhas[1]!)
    expect(onEscolher).toHaveBeenCalledWith(PAGAR)
  })

  it('explica as que ficam de fora, no singular e no plural', () => {
    expect(montar([PAGAR], 1).folha).toHaveTextContent('1 fica de fora: conta paga ou saque da outra pessoa.')
  })

  it('no plural', () => {
    expect(montar([PAGAR], 2).folha).toHaveTextContent('2 ficam de fora: conta paga ou saque da outra pessoa.')
  })
})

describe('a confirmação do lote (feature 25)', () => {
  type Rotas = Parameters<typeof mockApi>[0]
  function montar(acao: AcaoLote, rotas: Rotas = {}) {
    const fetchMock = mockApi({ 'GET /api/balance': () => json(200, { balance: 83740 }), ...rotas })
    const onFeito = vi.fn<() => void>()
    const onMudou = vi.fn<() => void>()
    const onFechar = vi.fn<() => void>()
    const r = render(<ConfirmarLote acao={acao} eu={userA} users={[userA, userB]} onFeito={onFeito} onMudou={onMudou} onFechar={onFechar} />)
    const corpo = () => {
      const c = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')
      return c ? JSON.parse(String(c[1]!.body)) : undefined
    }
    return { ...r, user: userEvent.setup(), corpo, onFeito, onMudou, onFechar, dialogo: screen.getByRole('dialog') }
  }

  it('Separar 3 contas?: o valor previsto, quem separa, a prévia (837,40 → 1.553,30) e o aviso', async () => {
    const { user, dialogo, corpo, onFeito } = montar(SEPARAR, { 'POST /api/expenses/reserve/batch': () => json(200, { count: 3 }) })
    expect(dialogo).toHaveAccessibleName('Separar 3 contas?')
    expect(dialogo).toHaveTextContent('Cada uma pelo valor previsto.')
    expect(dialogo).toHaveTextContent('Não dá para desfazer em lote, só uma conta de cada vez.')
    const quem = within(dialogo).getByRole('group', { name: 'Quem está separando' })
    expect(within(quem).getByRole('radio', { name: /UserA · você/ })).toBeChecked()
    expect(await within(dialogo).findByTestId('previa-saldo')).toHaveTextContent(/R\$ 837,40.*R\$ 1\.553,30/)
    await user.click(within(dialogo).getByRole('button', { name: /^Separar R\$\s715,90$/ }))
    await waitFor(() => expect(onFeito).toHaveBeenCalledTimes(1))
    expect(corpo()).toEqual({ user_id: 'userA', items: SEPARAR.itens })
  })

  it('separar em nome da outra pessoa vale para o lote todo', async () => {
    const { user, dialogo, corpo, onFeito } = montar(SEPARAR, { 'POST /api/expenses/reserve/batch': () => json(200, { count: 3 }) })
    await user.click(within(dialogo).getByRole('radio', { name: /UserB/ }))
    await user.click(within(dialogo).getByRole('button', { name: /^Separar R\$/ }))
    await waitFor(() => expect(onFeito).toHaveBeenCalled())
    expect(corpo().user_id).toBe('userB')
  })

  it('Pagar 2 contas?: pelo separado, sem perguntar quem; a prévia desce para 587,40', async () => {
    const { user, dialogo, corpo, onFeito } = montar(PAGAR, { 'POST /api/expenses/pay/batch': () => json(200, { count: 2 }) })
    expect(dialogo).toHaveAccessibleName('Pagar 2 contas?')
    expect(dialogo).toHaveTextContent('Cada uma pelo valor separado.')
    expect(within(dialogo).queryByRole('radio')).not.toBeInTheDocument()
    expect(await within(dialogo).findByTestId('previa-saldo')).toHaveTextContent(/R\$ 837,40.*R\$ 587,40/)
    await user.click(within(dialogo).getByRole('button', { name: /^Pagar R\$\s250,00$/ }))
    await waitFor(() => expect(onFeito).toHaveBeenCalled())
    expect(corpo()).toEqual({ items: PAGAR.itens })
  })

  it('Restituir 1 saque?: pelo que falta; a prévia sobe para 887,40', async () => {
    const { user, dialogo, corpo, onFeito } = montar(RESTITUIR, { 'POST /api/withdrawals/repay/batch': () => json(200, { count: 1 }) })
    expect(dialogo).toHaveAccessibleName('Restituir 1 saque?')
    expect(dialogo).toHaveTextContent('Cada um pelo que falta devolver.')
    expect(dialogo).toHaveTextContent('Não dá para desfazer em lote, só um saque de cada vez.')
    expect(await within(dialogo).findByTestId('previa-saldo')).toHaveTextContent(/R\$ 837,40.*R\$ 887,40/)
    await user.click(within(dialogo).getByRole('button', { name: /^Restituir R\$\s50,00$/ }))
    await waitFor(() => expect(onFeito).toHaveBeenCalled())
    expect(corpo()).toEqual({ items: RESTITUIR.itens })
  })

  it('no singular e no plural', () => {
    const um = montar({ ...SEPARAR, itens: SEPARAR.itens.slice(0, 1) })
    expect(um.dialogo).toHaveAccessibleName('Separar 1 conta?')
    um.unmount()
    const dois = montar({ ...RESTITUIR, itens: [...RESTITUIR.itens, { id: 'feira', amount: 100 }] })
    expect(dois.dialogo).toHaveAccessibleName('Restituir 2 saques?')
  })

  it.each([
    [PAGAR, 'POST /api/expenses/pay/batch', 409, 'not_reserved', 'Alguma dessas contas mudou, e nada foi feito. Feche e marque de novo.', true],
    [RESTITUIR, 'POST /api/withdrawals/repay/batch', 400, 'exceeds_remaining', 'Algum desses saques mudou, e nada foi feito. Feche e marque de novo.', true],
    [PAGAR, 'POST /api/expenses/pay/batch', 400, 'invalid_batch', 'Escolha até 30 de cada vez.', false],
    [PAGAR, 'POST /api/expenses/pay/batch', 500, 'internal', 'Não deu para pagar. Tente de novo.', true],
    [RESTITUIR, 'POST /api/withdrawals/repay/batch', 500, 'internal', 'Não deu para restituir. Tente de novo.', true],
  ])('erro %# avisa no diálogo e recarrega por trás (menos no limite: na falha, a resposta pode ter se perdido depois de gravar)', async (acao, rota, status, error, texto, recarrega) => {
    const { user, dialogo, onFeito, onMudou } = montar(acao, { [rota]: () => json(status, { error }) })
    await user.click(within(dialogo).getByRole('button', { name: /R\$/ }))
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(texto)
    expect(onMudou).toHaveBeenCalledTimes(recarrega ? 1 : 0)
    expect(onFeito).not.toHaveBeenCalled()
  })

  it('enquanto envia, os botões travam; fechado antes da resposta, só recarrega', async () => {
    let responder: (r: Response) => void = () => {}
    const resposta = new Promise<Response>((r) => {
      responder = r
    })
    const { user, dialogo, onFeito, onMudou, unmount } = montar(PAGAR, { 'POST /api/expenses/pay/batch': () => resposta })
    await user.click(within(dialogo).getByRole('button', { name: /^Pagar R\$\s250,00$/ }))
    expect(within(dialogo).getByRole('button', { name: /^Pagar R\$\s250,00$/ })).toBeDisabled()
    expect(within(dialogo).getByRole('button', { name: 'Cancelar' })).toBeDisabled()
    unmount() // o Esc ou o voltar fecharam com o pedido em curso
    responder(json(200, { count: 2 }))
    await waitFor(() => expect(onMudou).toHaveBeenCalledTimes(1))
    expect(onFeito).not.toHaveBeenCalled()
  })

  it('sem o saldo a prévia some, e Cancelar fecha', async () => {
    const { user, dialogo, onFechar } = montar(PAGAR, { 'GET /api/balance': () => json(500, {}) })
    expect(within(dialogo).queryByTestId('previa-saldo')).not.toBeInTheDocument()
    await user.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
    expect(onFechar).toHaveBeenCalledTimes(1)
  })
})

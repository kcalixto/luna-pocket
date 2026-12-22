import { afterEach, describe, expect, it, vi } from 'vitest'
import { json, mockApi } from '../test-api'
import { lerMes } from './mes'
import { type Saque, desfazerRestituicao, editarSaque, excluirSaque, lancarSaque, lerSobras, restituir } from './saques'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const FARMACIA: Saque = {
  id: 'farmacia',
  date: '2026-12-02',
  name: 'Farmácia',
  description: '',
  category_id: 'saude',
  amount: 20000,
  responsible_user_id: 'userA',
  repaid: 15000,
  remaining: 5000,
  repayments: [{ amount: 15000, date: '2026-12-09' }],
}

const corpo = (fetchMock: ReturnType<typeof mockApi>, i = 0) => JSON.parse(String(fetchMock.mock.calls[i]![1]!.body))

describe('lancarSaque', () => {
  it('manda o corpo para /withdrawals e devolve o saque', async () => {
    const fetchMock = mockApi({ 'POST /api/withdrawals': () => json(201, { withdrawal: FARMACIA }) })
    const dados = { date: '2026-12-02', name: 'Farmácia', description: 'remédios', category_id: 'saude', amount: 20000, responsible_user_id: 'userA' }
    expect(await lancarSaque(dados)).toEqual({ ok: true, saque: FARMACIA })
    expect(corpo(fetchMock)).toEqual(dados)
  })

  it.each([
    [json(400, { error: 'invalid_name' }), 'invalid_name'],
    [json(400, { error: 'invalid_description' }), 'invalid_description'],
    [json(400, { error: 'invalid_category' }), 'invalid_category'],
    [json(400, { error: 'invalid_amount' }), 'invalid_amount'],
    [json(500, {}), 'falha'],
  ])('traduz %#', async (resposta, erro) => {
    mockApi({ 'POST /api/withdrawals': () => resposta })
    expect(await lancarSaque({ date: '', name: '', description: '', category_id: '', amount: 0, responsible_user_id: 'userA' })).toEqual({ ok: false, erro })
  })
})

describe('editarSaque', () => {
  it('manda PUT com o id e os campos (sem responsável)', async () => {
    const fetchMock = mockApi({ 'PUT /api/withdrawals': () => json(200, { withdrawal: FARMACIA }) })
    const dados = { date: '2026-12-02', name: 'Remédio', description: '', category_id: 'saude', amount: 30000 }
    expect(await editarSaque('farmacia', dados)).toEqual({ ok: true, saque: FARMACIA })
    expect(corpo(fetchMock)).toEqual({ id: 'farmacia', ...dados })
  })

  it.each([
    [json(400, { error: 'below_repaid' }), 'below_repaid'],
    [json(403, { error: 'not_responsible' }), 'not_responsible'],
    [json(404, { error: 'not_found' }), 'not_found'],
    [json(409, { error: 'conflict' }), 'conflito'],
  ])('traduz %#', async (resposta, erro) => {
    mockApi({ 'PUT /api/withdrawals': () => resposta })
    expect(await editarSaque('farmacia', { date: '2026-12-02', name: 'x', description: '', category_id: 'saude', amount: 1 })).toEqual({ ok: false, erro })
  })
})

describe('restituir e desfazer', () => {
  it('restituir manda {id, amount}; desfazer manda {id}', async () => {
    const fetchMock = mockApi({
      'POST /api/withdrawals/repay': () => json(200, { withdrawal: FARMACIA }),
      'POST /api/withdrawals/undo': () => json(200, { withdrawal: FARMACIA }),
    })
    expect(await restituir('farmacia', 2500)).toEqual({ ok: true, saque: FARMACIA })
    expect(corpo(fetchMock, 0)).toEqual({ id: 'farmacia', amount: 2500 })
    expect(await desfazerRestituicao('farmacia')).toEqual({ ok: true, saque: FARMACIA })
    expect(corpo(fetchMock, 1)).toEqual({ id: 'farmacia' })
  })

  it('nada a desfazer é distinto do conflito', async () => {
    mockApi({
      'POST /api/withdrawals/undo': [() => json(409, { error: 'nothing_to_undo' }), () => json(409, { error: 'conflict' })],
      'POST /api/withdrawals/repay': () => json(400, { error: 'exceeds_remaining' }),
    })
    expect(await desfazerRestituicao('farmacia')).toEqual({ ok: false, erro: 'nothing_to_undo' })
    expect(await desfazerRestituicao('farmacia')).toEqual({ ok: false, erro: 'conflito' })
    expect(await restituir('farmacia', 6000)).toEqual({ ok: false, erro: 'exceeds_remaining' })
  })
})

describe('excluirSaque', () => {
  it('204 é ok; 403 é not_responsible', async () => {
    const fetchMock = mockApi({ 'POST /api/withdrawals/delete': [() => new Response(null, { status: 204 }), () => json(403, { error: 'not_responsible' })] })
    expect(await excluirSaque('farmacia')).toEqual({ ok: true })
    expect(corpo(fetchMock)).toEqual({ id: 'farmacia' })
    expect(await excluirSaque('farmacia')).toEqual({ ok: false, erro: 'not_responsible' })
  })
})

describe('lerMes com saques', () => {
  it('traz os saques do mês', async () => {
    mockApi({ 'GET /api/month?month=2026-12': () => json(200, { month: '2026-12', expenses: [], incomes: [], withdrawals: [FARMACIA] }) })
    expect(await lerMes('2026-12')).toMatchObject({ despesas: [], receitas: [], saques: [FARMACIA] })
  })
})

describe('saque sem devolução (feature 20)', () => {
  it('lancarSaque manda from_leftovers; os erros novos são traduzidos', async () => {
    const pizza = { ...FARMACIA, id: 'pizza', amount: 2000, repaid: 0, remaining: 0, repayments: [], from_leftovers: true }
    const fetchMock = mockApi({
      'POST /api/withdrawals': [
        () => json(201, { withdrawal: pizza }),
        () => json(400, { error: 'exceeds_leftovers' }),
        () => json(409, { error: 'conflict' }),
      ],
      'POST /api/withdrawals/repay': () => json(400, { error: 'not_repayable' }),
    })
    const dados = { date: '2026-12-16', name: 'Pizza', description: '', category_id: 'lazer', amount: 2000, responsible_user_id: 'userA', from_leftovers: true }
    expect(await lancarSaque(dados)).toEqual({ ok: true, saque: pizza })
    expect(corpo(fetchMock)).toEqual(dados)
    expect(await lancarSaque(dados)).toEqual({ ok: false, erro: 'exceeds_leftovers' })
    expect(await lancarSaque(dados)).toEqual({ ok: false, erro: 'conflito' })
    expect(await restituir('pizza', 100)).toEqual({ ok: false, erro: 'not_repayable' })
  })

  it('lerSobras: o disponível (pode ser negativo), null na falha', async () => {
    mockApi({ 'GET /api/leftovers': [() => json(200, { available: 3740 }), () => json(200, { available: -500 }), () => json(500, {})] })
    expect(await lerSobras()).toBe(3740)
    expect(await lerSobras()).toBe(-500)
    expect(await lerSobras()).toBeNull()
  })
})

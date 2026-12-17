import { afterEach, describe, expect, it, vi } from 'vitest'
import { json, mockApi } from '../test-api'
import { type NovaDespesa, contasAPagar, desfazer, lancarDespesa, pagar, saldo, separar } from './despesas'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const nova: NovaDespesa = {
  frequency: 'installment',
  amount: 450000,
  date: '2026-12-15',
  name: 'Sofá',
  description: '',
  category_id: 'moveis',
  responsible_user_id: 'userA',
  installments: 10,
}

describe('lancarDespesa', () => {
  it('manda o corpo em JSON e devolve quantos itens foram gravados', async () => {
    const fetchMock = mockApi({ 'POST /api/expenses': () => json(201, { count: 10 }) })
    expect(await lancarDespesa(nova)).toEqual({ ok: true, valor: 10 })
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual(nova)
  })

  it.each(['invalid_amount', 'invalid_name', 'invalid_category', 'invalid_date', 'invalid_installments'])('traduz o erro %s', async (erro) => {
    mockApi({ 'POST /api/expenses': () => json(400, { error: erro }) })
    expect(await lancarDespesa(nova)).toEqual({ ok: false, erro })
  })

  it('erro desconhecido, 500 ou sem conexão vira falha', async () => {
    mockApi({ 'POST /api/expenses': [() => json(400, { error: 'invalid_frequency' }), () => json(500, {}), () => Promise.reject(new TypeError('offline'))] })
    expect(await lancarDespesa(nova)).toEqual({ ok: false, erro: 'falha' })
    expect(await lancarDespesa(nova)).toEqual({ ok: false, erro: 'falha' })
    expect(await lancarDespesa(nova)).toEqual({ ok: false, erro: 'falha' })
  })
})

describe('contasAPagar', () => {
  it('lê a lista do mês', async () => {
    const lista = [{ kind: 'expense', expense: { id: 'luz' } }]
    mockApi({ 'GET /api/bills?month=2026-12': () => json(200, lista) })
    expect(await contasAPagar('2026-12')).toEqual(lista)
  })

  it('null quando falha ou está sem conexão', async () => {
    mockApi({ 'GET /api/bills?month=2026-12': [() => json(500, {}), () => Promise.reject(new TypeError('offline'))] })
    expect(await contasAPagar('2026-12')).toBeNull()
    expect(await contasAPagar('2026-12')).toBeNull()
  })
})

const luzSeparada = { id: 'luz', status: 'reserved', reservation: { user_id: 'userA', amount: 21000, date: '2026-12-16' } }

describe('separar, pagar e desfazer', () => {
  it('separar manda id, valor e quem separa, e devolve a despesa', async () => {
    const fetchMock = mockApi({ 'POST /api/expenses/reserve': () => json(200, { expense: luzSeparada }) })
    expect(await separar('luz', 21000, 'userA')).toEqual({ ok: true, despesa: luzSeparada })
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual({ id: 'luz', amount: 21000, user_id: 'userA' })
  })

  it('pagar manda id e valor', async () => {
    const fetchMock = mockApi({ 'POST /api/expenses/pay': () => json(200, { expense: { id: 'gas', status: 'paid' } }) })
    expect(await pagar('gas', 15000)).toEqual({ ok: true, despesa: { id: 'gas', status: 'paid' } })
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual({ id: 'gas', amount: 15000 })
  })

  it('desfazer manda só o id (a fantasma gravada tem "#", por isso vai no corpo)', async () => {
    const fetchMock = mockApi({ 'POST /api/expenses/undo': () => json(200, { expense: { id: 'occ#s@2026-12-18', status: 'pending' } }) })
    expect(await desfazer('occ#s@2026-12-18')).toEqual({ ok: true, despesa: { id: 'occ#s@2026-12-18', status: 'pending' } })
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual({ id: 'occ#s@2026-12-18' })
  })

  it.each([
    [400, 'invalid_amount', 'invalid_amount'],
    [400, 'invalid_user', 'falha'],
    [404, 'not_found', 'not_found'],
    [409, 'not_pending', 'conflito'],
    [409, 'not_reserved', 'conflito'],
    [409, 'nothing_to_undo', 'conflito'],
    [409, 'conflict', 'conflito'],
    [500, 'internal', 'falha'],
  ])('HTTP %i %s vira %s', async (status, error, erro) => {
    mockApi({ 'POST /api/expenses/pay': () => json(status, { error }) })
    expect(await pagar('gas', 1)).toEqual({ ok: false, erro })
  })

  it('sem conexão vira falha', async () => {
    mockApi({ 'POST /api/expenses/undo': () => Promise.reject(new TypeError('offline')) })
    expect(await desfazer('luz')).toEqual({ ok: false, erro: 'falha' })
  })
})

describe('saldo', () => {
  it('lê o saldo em centavos', async () => {
    mockApi({ 'GET /api/balance': () => json(200, { balance: 83740 }) })
    expect(await saldo()).toBe(83740)
  })

  it('null quando falha ou está sem conexão', async () => {
    mockApi({ 'GET /api/balance': [() => json(500, {}), () => Promise.reject(new TypeError('offline'))] })
    expect(await saldo()).toBeNull()
    expect(await saldo()).toBeNull()
  })
})

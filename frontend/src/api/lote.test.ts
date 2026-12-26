import { describe, expect, it, vi } from 'vitest'
import { json, mockApi } from '../test-api'
import { pagarLote, restituirLote, separarLote } from './lote'

const ITENS = [
  { id: 'luz', amount: 21000 },
  { id: 'streaming@2026-12-18', amount: 5590 },
]
const corpo = (fetchMock: ReturnType<typeof mockApi>) => JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))

describe('ações em lote (feature 25)', () => {
  it('separar manda quem separa e os itens; pagar e restituir, só os itens', async () => {
    let f = mockApi({ 'POST /api/expenses/reserve/batch': () => json(200, { count: 2 }) })
    expect(await separarLote(ITENS, 'userB')).toEqual({ ok: true })
    expect(corpo(f)).toEqual({ user_id: 'userB', items: ITENS })
    f = mockApi({ 'POST /api/expenses/pay/batch': () => json(200, { count: 2 }) })
    expect(await pagarLote(ITENS)).toEqual({ ok: true })
    expect(corpo(f)).toEqual({ items: ITENS })
    f = mockApi({ 'POST /api/withdrawals/repay/batch': () => json(200, { count: 2 }) })
    expect(await restituirLote(ITENS)).toEqual({ ok: true })
    expect(corpo(f)).toEqual({ items: ITENS })
  })

  it.each([
    [409, 'not_pending', 'mudou'],
    [409, 'not_reserved', 'mudou'],
    [409, 'conflict', 'mudou'],
    [404, 'not_found', 'mudou'],
    [403, 'not_responsible', 'mudou'],
    [400, 'exceeds_remaining', 'mudou'],
    [400, 'not_repayable', 'mudou'],
    [400, 'invalid_batch', 'muitas'],
    // o corpo tem 4 KiB: um lote muito acima do limite nem chega a ser lido
    [400, 'invalid_body', 'muitas'],
    [400, 'invalid_amount', 'falha'],
    [401, 'unauthorized', 'falha'],
    [500, 'internal', 'falha'],
  ])('%i %s vira %s', async (status, error, erro) => {
    mockApi({ 'POST /api/expenses/pay/batch': () => json(status, { error }) })
    expect(await pagarLote(ITENS)).toEqual({ ok: false, erro })
  })

  it('sem conexão é falha', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(() => Promise.reject(new TypeError('offline'))))
    expect(await restituirLote(ITENS)).toEqual({ ok: false, erro: 'falha' })
  })
})

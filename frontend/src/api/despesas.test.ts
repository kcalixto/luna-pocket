import { afterEach, describe, expect, it, vi } from 'vitest'
import { json, mockApi } from '../test-api'
import { type NovaDespesa, contasAPagar, lancarDespesa } from './despesas'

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

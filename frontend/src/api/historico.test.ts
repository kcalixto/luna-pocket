import { afterEach, describe, expect, it, vi } from 'vitest'
import { json, mockApi } from '../test-api'
import { ITENS, pagina } from '../telas/historico/fixtures-teste'
import { lerHistorico } from './historico'

afterEach(() => vi.restoreAllMocks())

describe('lerHistorico (GET /api/history)', () => {
  it('sem filtro: só a rota; devolve itens, as vistas e o próximo cursor', async () => {
    mockApi({ 'GET /api/history': () => json(200, pagina(ITENS.slice(0, 3), 'tx-internet-reservation')) })
    const p = await lerHistorico({})
    expect(p?.itens.map((i) => i.id)).toEqual(['rev#tx-condominio-payment', 'tx-gas-reservation', 'tx-internet-reservation'])
    expect(p?.despesas.gas?.status).toBe('reserved')
    expect(p?.saques).toEqual({})
    expect(p?.proximo).toBe('tx-internet-reservation')
  })

  it('tipo, pessoa e cursor viram a query (o # do id é codificado)', async () => {
    const fetchMock = mockApi({ 'GET /api/history?kind=reversal&user=userB&cursor=rev%23tx-x': () => json(200, pagina([])) })
    const p = await lerHistorico({ tipo: 'reversal', pessoa: 'userB', cursor: 'rev#tx-x' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(p).toEqual({ itens: [], despesas: {}, saques: {}, proximo: '' })
  })

  it('erro ou sem conexão: null', async () => {
    mockApi({ 'GET /api/history': () => json(500, {}) })
    expect(await lerHistorico({})).toBeNull()
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => Promise.reject(new TypeError('offline'))),
    )
    expect(await lerHistorico({})).toBeNull()
  })
})

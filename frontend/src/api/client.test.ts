import { afterEach, describe, expect, it } from 'vitest'
import { estaOffline, leituraDoCache } from '../conexao'
import { json, mockApi } from '../test-api'
import { apiGet } from './client'

describe('apiGet e o cache do service worker', () => {
  afterEach(() => leituraDoCache(false))

  it('a resposta marcada x-luna-cache: hit deixa o app offline; a seguinte, da rede, volta a online', async () => {
    const doCache = () => {
      const r = json(200, { balance: 83740 })
      r.headers.set('x-luna-cache', 'hit')
      return r
    }
    mockApi({ 'GET /api/balance': [doCache, () => json(200, { balance: 83740 })] })
    await apiGet('/balance')
    expect(estaOffline()).toBe(true)
    await apiGet('/balance')
    expect(estaOffline()).toBe(false)
  })
})

import { afterEach, describe, expect, it, vi } from 'vitest'
import { MES_API } from '../telas/gestao/fixtures-teste'
import { json, mockApi } from '../test-api'
import { lerMes } from './mes'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('lerMes', () => {
  it('traz o saldo, a composição e o separado por pessoa (Gestão)', async () => {
    mockApi({ 'GET /api/month?month=2026-12': () => json(200, MES_API) })
    const m = await lerMes('2026-12')
    expect(m?.despesas).toHaveLength(10)
    expect(m?.saldo).toEqual({
      saldo: 83740,
      separadoAguardando: 115000,
      saquesARestituir: 35000,
      sobras: 3740,
      porPessoa: { userA: 25000, userB: 90000 },
    })
  })

  it('sem os campos do saldo (resposta antiga), zeros', async () => {
    mockApi({ 'GET /api/month?month=2026-12': () => json(200, { month: '2026-12', expenses: [], incomes: [] }) })
    expect((await lerMes('2026-12'))?.saldo).toEqual({ saldo: 0, separadoAguardando: 0, saquesARestituir: 0, sobras: 0, porPessoa: {} })
  })
})

import { describe, expect, it } from 'vitest'
import { mesDe, mesAnterior, proximoMes, rotuloMes, nomeMes } from './mes'

describe('mês (AAAA-MM)', () => {
  it('tira o mês de uma data AAAA-MM-DD', () => {
    expect(mesDe('2026-12-16')).toBe('2026-12')
  })

  it.each([
    ['2026-12', '2026-11', '2027-01'],
    ['2027-01', '2026-12', '2027-02'],
    ['2026-02', '2026-01', '2026-03'],
  ])('%s: anterior %s, próximo %s', (mes, anterior, proximo) => {
    expect(mesAnterior(mes)).toBe(anterior)
    expect(proximoMes(mes)).toBe(proximo)
  })

  it('rótulo em pt-BR com a inicial maiúscula', () => {
    expect(rotuloMes('2026-12')).toBe('Dezembro 2026')
    expect(rotuloMes('2027-03')).toBe('Março 2027')
    expect(nomeMes('2026-01')).toBe('janeiro')
  })
})

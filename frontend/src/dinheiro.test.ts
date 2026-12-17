import { describe, expect, it } from 'vitest'
import { dataCurta, formatarReais } from './dinheiro'

describe('formatarReais', () => {
  it.each([
    [450000, 'R$ 4.500,00'],
    [3334, 'R$ 33,34'],
    [0, 'R$ 0,00'],
    [5, 'R$ 0,05'],
  ])('%i centavos → %s', (centavos, texto) => {
    expect(formatarReais(centavos).replace(/\s/g, ' ')).toBe(texto)
  })
})

describe('dataCurta', () => {
  it('AAAA-MM-DD → dd/mm', () => {
    expect(dataCurta('2026-12-08')).toBe('08/12')
  })
})

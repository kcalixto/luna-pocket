import { describe, expect, it } from 'vitest'
import { calcular, deCentavos, formatarExpressao, pressionar, resultadoEmCentavos } from './calculadora'

const teclar = (teclas: string[], inicio = '') => teclas.reduce(pressionar, inicio)

describe('calculadora', () => {
  it('1200 + 3300 dá R$ 4.500,00 e mostra "1.200 + 3.300"', () => {
    const expr = teclar(['1', '2', '00', '+', '3', '3', '00'])
    expect(expr).toBe('1200+3300')
    expect(formatarExpressao(expr)).toBe('1.200 + 3.300')
    expect(resultadoEmCentavos(expr)).toBe(450000)
  })

  it('respeita a precedência (× ÷ antes de + −)', () => {
    expect(calcular('2+3*4')).toBe(14)
    expect(calcular('10-6/2')).toBe(7)
    expect(formatarExpressao('10-6/2*3')).toBe('10 − 6 ÷ 2 × 3')
  })

  it('ignora operador pendurado no fim', () => {
    expect(calcular('12+')).toBe(12)
    expect(resultadoEmCentavos('12+')).toBe(1200)
  })

  it('operador repetido substitui o anterior; operador no começo é ignorado', () => {
    expect(teclar(['5', '+', '*'])).toBe('5*')
    expect(teclar(['+'])).toBe('')
  })

  it('no máximo 2 casas decimais por número', () => {
    expect(teclar(['1', '.', '2', '3', '4'])).toBe('1.23')
    expect(teclar(['1', '.', '2', '3', '+', '4', '.', '5', '6'])).toBe('1.23+4.56')
    expect(formatarExpressao('1234.5')).toBe('1.234,5')
  })

  it('a vírgula sem número vira "0,"; a segunda vírgula é ignorada', () => {
    expect(teclar(['.'])).toBe('0.')
    expect(teclar(['3', '.', '.'])).toBe('3.')
  })

  it('00 não entra no começo, depois de 0 nem depois de uma casa decimal', () => {
    expect(teclar(['00'])).toBe('')
    expect(teclar(['0', '00'])).toBe('0')
    expect(teclar(['1', '.', '00'])).toBe('1.00')
    expect(teclar(['1', '.', '5', '00'])).toBe('1.5')
    expect(teclar(['5', '00'])).toBe('500')
  })

  it('zero à esquerda é trocado pelo dígito', () => {
    expect(teclar(['0', '7'])).toBe('7')
  })

  it('C limpa, apagar tira o último caractere e = resolve', () => {
    expect(teclar(['1', '2', 'C'])).toBe('')
    expect(teclar(['1', '2', 'apagar'])).toBe('1')
    expect(teclar(['1', '0', '/', '3', '='])).toBe('3.33')
  })

  it('÷ 0 é inválido', () => {
    expect(resultadoEmCentavos('5/0')).toBeNull()
    expect(teclar(['5', '/', '0', '='])).toBe('')
  })

  it('expressão vazia mostra 0', () => {
    expect(formatarExpressao('')).toBe('0')
    expect(resultadoEmCentavos('')).toBe(0)
  })

  it('arredonda para centavos', () => {
    expect(resultadoEmCentavos('0.1+0.2')).toBe(30)
  })

  it('deCentavos abre a calculadora com o valor atual', () => {
    expect(deCentavos(0)).toBe('')
    expect(deCentavos(450000)).toBe('4500')
    expect(deCentavos(12345)).toBe('123.45')
    expect(deCentavos(12340)).toBe('123.4')
    expect(deCentavos(5)).toBe('0.05')
  })
})

import { describe, expect, it } from 'vitest'
import { DESPESAS } from '../gestao/fixtures-teste'
import { limitesDoMes, noPeriodo, rotuloPeriodo } from './periodo'

describe('período nos Gráficos (feature 19)', () => {
  it.each([
    ['2026-12', '2026-12-01', '2026-12-31'],
    ['2027-02', '2027-02-01', '2027-02-28'],
    ['2028-02', '2028-02-01', '2028-02-29'],
    ['2026-11', '2026-11-01', '2026-11-30'],
  ])('limitesDoMes(%s) vai de %s a %s', (mes, de, ate) => {
    expect(limitesDoMes(mes)).toEqual({ de, ate })
  })

  it.each([
    ['sem período: tudo', null, ['luz', 'sofa', 'gas', 'streaming', 'internet', 'agua', 'pet', 'mercado', 'condominio', 'aluguel']],
    ['1 a 15, limites inclusivos', { de: '2026-12-01', ate: '2026-12-15' }, ['luz', 'sofa', 'gas', 'condominio', 'aluguel']],
    ['10 a 15', { de: '2026-12-10', ate: '2026-12-15' }, ['luz', 'sofa', 'gas']],
    ['um dia', { de: '2026-12-05', ate: '2026-12-05' }, ['aluguel']],
    ['nada', { de: '2026-12-16', ate: '2026-12-17' }, []],
  ])('noPeriodo: %s', (_, periodo, ids) => {
    expect(noPeriodo(DESPESAS, periodo).map((d) => d.id)).toEqual(ids)
  })

  it.each([
    [null, 'Mês inteiro'],
    [{ de: '2026-12-01', ate: '2026-12-15' }, '1 a 15 de dez.'],
    [{ de: '2026-12-06', ate: '2026-12-06' }, '6 de dez.'],
    [{ de: '2027-05-10', ate: '2027-05-31' }, '10 a 31 de mai.'],
  ])('rotuloPeriodo(%o) = %s', (periodo, rotulo) => {
    expect(rotuloPeriodo(periodo)).toBe(rotulo)
  })
})

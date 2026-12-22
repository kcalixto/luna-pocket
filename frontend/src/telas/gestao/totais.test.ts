import { describe, expect, it } from 'vitest'
import { DESPESAS, FARMACIA, PRESENTE, RECEITAS, saque } from './fixtures-teste'
import { pagasDoMes, restituidosDoMes, semDevolucaoDoMes, totaisGestao } from './totais'

const MES = { despesas: DESPESAS, receitas: RECEITAS, saques: [FARMACIA, PRESENTE] }

describe('totaisGestao (07-aceite, Gestão)', () => {
  it('receitas, despesas e saques do mês, dos dois', () => {
    expect(totaisGestao(MES)).toEqual({
      receitas: 1250000,
      receitasPor: { userA: 650000, userB: 600000 },
      despesas: 512990,
      pagas: 308000,
      abertas: 204990,
      separado: 115000,
      esperando: 89990,
      saques: 50000,
      restituido: 15000,
      falta: 35000,
      semDevolucao: 0,
    })
  })

  it('rodapé (feature 17): separado, esperando e pagas somam as despesas', () => {
    const t = totaisGestao(MES)
    expect(t.separado + t.esperando + t.pagas).toBe(t.despesas)
    expect(t.separado + t.esperando).toBe(t.abertas)
  })

  it('mês vazio: zeros', () => {
    expect(totaisGestao({ despesas: [], receitas: [], saques: [] })).toEqual({
      receitas: 0,
      receitasPor: {},
      despesas: 0,
      pagas: 0,
      abertas: 0,
      separado: 0,
      esperando: 0,
      saques: 0,
      restituido: 0,
      falta: 0,
      semDevolucao: 0,
    })
  })
})

describe('as linhas recolhíveis', () => {
  it('as pagas do mês, por data', () => {
    expect(pagasDoMes(MES).map((d) => d.name)).toEqual(['Aluguel', 'Condomínio'])
  })

  it('os saques do mês restituídos por inteiro, por data', () => {
    const quitado = saque('cinema', 'Cinema', '2026-12-04', 'lazer', 4000, 'userB', 4000)
    expect(restituidosDoMes({ ...MES, saques: [FARMACIA, quitado, PRESENTE] }).map((s) => s.name)).toEqual(['Cinema'])
    expect(restituidosDoMes(MES)).toEqual([])
  })

  it('os sem devolução do mês (feature 20) ficam fora dos restituídos e numa lista própria, por data', () => {
    const pizza = { ...saque('pizza', 'Pizza', '2026-12-16', 'lazer', 2000, 'userA', 0), remaining: 0, from_leftovers: true }
    const lanche = { ...saque('lanche', 'Lanche', '2026-12-03', 'lazer', 1000, 'userB', 0), remaining: 0, from_leftovers: true }
    const quitado = saque('cinema', 'Cinema', '2026-12-04', 'lazer', 4000, 'userB', 4000)
    const mes = { ...MES, saques: [FARMACIA, pizza, quitado, lanche, PRESENTE] }
    expect(restituidosDoMes(mes).map((s) => s.name)).toEqual(['Cinema'])
    expect(semDevolucaoDoMes(mes).map((s) => s.name)).toEqual(['Lanche', 'Pizza'])
    expect(semDevolucaoDoMes(MES)).toEqual([])
  })
})

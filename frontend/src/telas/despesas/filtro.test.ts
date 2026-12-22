import { describe, expect, it } from 'vitest'
import type { Conta } from '../../api/despesas'
import { DESPESAS, FARMACIA, PRESENTE, saque } from '../gestao/fixtures-teste'
import { estadoSaque, lancamentosDoMes, totalLancamentos } from './filtro'

// dezembro do seed (hoje 16/12/2026): 10 despesas e 2 saques
const MES = { despesas: DESPESAS, saques: [FARMACIA, PRESENTE] }
const CINEMA = saque('cinema', 'Cinema', '2026-12-04', 'lazer', 4000, 'userB', 4000) // restituído por inteiro
const PIZZA = { ...saque('pizza', 'Pizza', '2026-12-03', 'lazer', 6000, 'userA', 0), from_leftovers: true, remaining: 0 } // sem devolução
const COM_EXTRAS = { despesas: DESPESAS, saques: [FARMACIA, PRESENTE, CINEMA, PIZZA] }

const nomes = (cs: Conta[]) => cs.map((c) => (c.kind === 'expense' ? c.expense.name : c.withdrawal.name))

describe('estadoSaque (feature 23)', () => {
  it('um estado só: Pendente se falta algo, Restituído se não falta nada', () => {
    expect(estadoSaque(FARMACIA)).toBe('pendente') // restituído em parte
    expect(estadoSaque(PRESENTE)).toBe('pendente')
    expect(estadoSaque(CINEMA)).toBe('restituido')
  })
})

describe('lancamentosDoMes (feature 23)', () => {
  it('Tudo, sem filtros: as 10 despesas e os 2 saques, por data', () => {
    const l = lancamentosDoMes(MES, { tipo: 'tudo' })
    expect(nomes(l)).toEqual([
      'Farmácia',
      'Aluguel',
      'Presente da mãe',
      'Condomínio',
      'Luz',
      'Gás',
      'Sofá',
      'Streaming',
      'Internet',
      'Água',
      'Plano pet',
      'Mercado',
    ])
    expect(totalLancamentos(l)).toBe(562990)
  })

  it('o saque sem devolução nunca entra', () => {
    expect(nomes(lancamentosDoMes(COM_EXTRAS, { tipo: 'tudo' }))).not.toContain('Pizza')
    expect(nomes(lancamentosDoMes(COM_EXTRAS, { tipo: 'saques' }))).toEqual(['Farmácia', 'Cinema', 'Presente da mãe'])
    expect(nomes(lancamentosDoMes(COM_EXTRAS, { tipo: 'tudo', status: 'paid' }))).not.toContain('Pizza')
  })

  it('Tipo Despesas e Tipo Saques', () => {
    const d = lancamentosDoMes(MES, { tipo: 'despesas' })
    expect(d).toHaveLength(10)
    expect(totalLancamentos(d)).toBe(512990)
    const s = lancamentosDoMes(MES, { tipo: 'saques' })
    expect(nomes(s)).toEqual(['Farmácia', 'Presente da mãe'])
    expect(totalLancamentos(s)).toBe(50000) // o saque conta inteiro
  })

  it('Status com Tipo Tudo: Pendente traz os saques a restituir; Paga, os restituídos; Separada, nenhum saque', () => {
    const pendente = lancamentosDoMes(MES, { tipo: 'tudo', status: 'pending' })
    expect(nomes(pendente)).toEqual(['Farmácia', 'Presente da mãe', 'Luz', 'Sofá', 'Streaming', 'Água', 'Plano pet'])
    expect(totalLancamentos(pendente)).toBe(139990)
    const separada = lancamentosDoMes(COM_EXTRAS, { tipo: 'tudo', status: 'reserved' })
    expect(nomes(separada)).toEqual(['Gás', 'Internet', 'Mercado'])
    expect(totalLancamentos(separada)).toBe(115000)
    expect(totalLancamentos(lancamentosDoMes(MES, { tipo: 'tudo', status: 'paid' }))).toBe(308000)
    expect(nomes(lancamentosDoMes(COM_EXTRAS, { tipo: 'tudo', status: 'paid' }))).toEqual(['Cinema', 'Aluguel', 'Condomínio'])
  })

  it('Status com Tipo Despesas não traz saque', () => {
    expect(nomes(lancamentosDoMes(MES, { tipo: 'despesas', status: 'pending' }))).toEqual(['Luz', 'Sofá', 'Streaming', 'Água', 'Plano pet'])
  })

  it('Estado com Tipo Saques: Pendente e Restituído', () => {
    expect(nomes(lancamentosDoMes(COM_EXTRAS, { tipo: 'saques', estado: 'pendente' }))).toEqual(['Farmácia', 'Presente da mãe'])
    expect(nomes(lancamentosDoMes(COM_EXTRAS, { tipo: 'saques', estado: 'restituido' }))).toEqual(['Cinema'])
    expect(lancamentosDoMes(MES, { tipo: 'saques', estado: 'restituido' })).toEqual([])
  })

  it('Pessoa: a efetiva na despesa, o responsável no saque', () => {
    const b = lancamentosDoMes(MES, { tipo: 'tudo', pessoa: 'userB' })
    expect(nomes(b)).toEqual(['Presente da mãe', 'Condomínio', 'Água', 'Plano pet', 'Mercado'])
    expect(totalLancamentos(b)).toBe(206400)
    const a = lancamentosDoMes(MES, { tipo: 'tudo', pessoa: 'userA' })
    expect(nomes(a)).toEqual(['Farmácia', 'Aluguel', 'Luz', 'Gás', 'Sofá', 'Streaming', 'Internet']) // o Gás, da UserB, foi separado pela UserA
    expect(totalLancamentos(a)).toBe(356590)
    expect(totalLancamentos(lancamentosDoMes(MES, { tipo: 'despesas', pessoa: 'userA' }))).toBe(336590) // o "A pagar"
  })

  it('Categoria e Período', () => {
    const contas = lancamentosDoMes(MES, { tipo: 'tudo', categoria: 'contas' })
    expect(nomes(contas)).toEqual(['Luz', 'Gás', 'Internet', 'Água'])
    expect(totalLancamentos(contas)).toBe(55500)
    const quinzena = lancamentosDoMes(MES, { tipo: 'tudo', periodo: { de: '2026-12-01', ate: '2026-12-15' } })
    expect(quinzena).toHaveLength(7)
    expect(totalLancamentos(quinzena)).toBe(437000)
  })
})

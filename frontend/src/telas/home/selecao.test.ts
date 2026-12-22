import { describe, expect, it } from 'vitest'
import type { Conta } from '../../api/despesas'
import { CONTAS_TODOS, DESPESAS, saque } from '../gestao/fixtures-teste'
import { chaveConta, podeMarcar, somaSelecao } from './selecao'

describe('seleção de contas a pagar (feature 22)', () => {
  it('a chave separa despesa de saque', () => {
    expect(chaveConta(CONTAS_TODOS[0]!)).toBe('expense:luz')
    expect(chaveConta(CONTAS_TODOS[8]!)).toBe('saque:farmacia')
  })

  it('a despesa soma o valor efetivo; o saque, o que falta', () => {
    expect(somaSelecao(CONTAS_TODOS, new Set(['expense:luz']))).toEqual({ quantidade: 1, total: 21000 })
    expect(somaSelecao(CONTAS_TODOS, new Set(['expense:luz', 'expense:gas']))).toEqual({ quantidade: 2, total: 34000 })
    expect(somaSelecao(CONTAS_TODOS, new Set(['expense:luz', 'expense:gas', 'saque:farmacia']))).toEqual({ quantidade: 3, total: 39000 })
  })

  it('o que sumiu da lista não conta', () => {
    expect(somaSelecao(CONTAS_TODOS, new Set(['expense:sumiu', 'saque:farmacia']))).toEqual({ quantidade: 1, total: 5000 })
    expect(somaSelecao([], new Set(['expense:luz']))).toEqual({ quantidade: 0, total: 0 })
  })
})

describe('o que pode ser marcado (feature 23)', () => {
  const aluguel: Conta = { kind: 'expense', expense: DESPESAS.find((d) => d.id === 'aluguel')! }
  const cinema: Conta = { kind: 'withdrawal', withdrawal: saque('cinema', 'Cinema', '2026-12-04', 'lazer', 4000, 'userB', 4000) }

  it('a despesa em qualquer estado, até paga; o saque só se falta algo', () => {
    expect(podeMarcar(aluguel)).toBe(true)
    expect(podeMarcar(CONTAS_TODOS[0]!)).toBe(true)
    expect(podeMarcar(CONTAS_TODOS[8]!)).toBe(true) // a Farmácia, restituída em parte
    expect(podeMarcar(cinema)).toBe(false)
  })

  it('a paga soma o valor pago; o restituído não entra na soma nem marcado', () => {
    const contas = [aluguel, CONTAS_TODOS[8]!, cinema]
    expect(somaSelecao(contas, new Set(['expense:aluguel', 'saque:farmacia', 'saque:cinema']))).toEqual({ quantidade: 2, total: 245000 })
  })
})

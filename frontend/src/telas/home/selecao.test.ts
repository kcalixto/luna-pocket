import { describe, expect, it } from 'vitest'
import { CONTAS_TODOS } from '../gestao/fixtures-teste'
import { chaveConta, somaSelecao } from './selecao'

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

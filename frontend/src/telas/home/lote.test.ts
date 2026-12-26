import { describe, expect, it } from 'vitest'
import type { Conta } from '../../api/despesas'
import { CONTAS_TODOS, DESPESAS } from '../gestao/fixtures-teste'
import { acoesLote } from './lote'
import { chaveConta } from './selecao'

// as ações que as marcadas permitem (feature 25), com os números do seed
const todas = (contas: Conta[]) => new Set(contas.map(chaveConta))
const daUserA = CONTAS_TODOS.filter((c) => (c.kind === 'expense' ? c.expense.effective_user_id : c.withdrawal.responsible_user_id) === 'userA')
const aluguel: Conta = { kind: 'expense', expense: DESPESAS.find((d) => d.id === 'aluguel')! }
const presente = CONTAS_TODOS.find((c) => chaveConta(c) === 'saque:presente')!

describe('acoesLote (feature 25)', () => {
  it('a home de UserA com tudo marcado: Separar R$ 715,90, Pagar R$ 250,00 e Restituir R$ 50,00', () => {
    expect(acoesLote(daUserA, todas(daUserA), 'userA')).toEqual({
      acoes: [
        {
          tipo: 'separar',
          itens: [
            { id: 'luz', amount: 21000 },
            { id: 'sofa', amount: 45000 },
            { id: 'streaming', amount: 5590 },
          ],
          total: 71590,
        },
        {
          tipo: 'pagar',
          itens: [
            { id: 'gas', amount: 13000 },
            { id: 'internet', amount: 12000 },
          ],
          total: 25000,
        },
        { tipo: 'restituir', itens: [{ id: 'farmacia', amount: 5000 }], total: 5000 },
      ],
      fora: 0,
    })
  })

  it('só pendentes marcadas: só Separar; as desmarcadas não contam', () => {
    const { acoes, fora } = acoesLote(CONTAS_TODOS, new Set(['expense:luz', 'expense:agua']), 'userA')
    expect(acoes).toEqual([
      {
        tipo: 'separar',
        itens: [
          { id: 'luz', amount: 21000 },
          { id: 'agua', amount: 9500 },
        ],
        total: 30500,
      },
    ])
    expect(fora).toBe(0)
  })

  it('separar e pagar valem para a despesa da outra pessoa; o saque dela fica de fora, como a paga', () => {
    const contas = [...CONTAS_TODOS, aluguel]
    const { acoes, fora } = acoesLote(contas, new Set(['expense:mercado', 'saque:presente', 'expense:aluguel']), 'userA')
    expect(acoes).toEqual([{ tipo: 'pagar', itens: [{ id: 'mercado', amount: 90000 }], total: 90000 }])
    expect(fora).toBe(2)
  })

  it('só paga e saque da outra pessoa: nenhuma ação', () => {
    expect(acoesLote([aluguel, presente], todas([aluguel, presente]), 'userA')).toEqual({ acoes: [], fora: 2 })
    expect(acoesLote([], new Set(), 'userA')).toEqual({ acoes: [], fora: 0 })
  })

  it('paga pelo separado, não pelo previsto, e o que saiu da lista não entra', () => {
    const gas: Conta = {
      kind: 'expense',
      expense: { ...DESPESAS.find((d) => d.id === 'gas')!, effective_amount: 12500, reservation: { user_id: 'userA', amount: 12500, date: '2026-12-13' } },
    }
    expect(acoesLote([gas], new Set(['expense:gas', 'expense:sumiu']), 'userA')).toEqual({
      acoes: [{ tipo: 'pagar', itens: [{ id: 'gas', amount: 12500 }], total: 12500 }],
      fora: 0,
    })
  })
})

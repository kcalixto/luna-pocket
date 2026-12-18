import { describe, expect, it } from 'vitest'
import type { DespesaConta } from '../../api/despesas'
import type { Receita } from '../../api/receitas'
import { formatarPct, resumoHome } from './resumo'

function despesa(id: string, efetiva: string, valor: number, status: DespesaConta['status']): DespesaConta {
  return {
    id,
    name: id,
    description: '',
    date: '2026-12-10',
    frequency: 'single',
    category_id: 'contas',
    amount: valor,
    responsible_user_id: efetiva,
    status,
    overdue: false,
    effective_user_id: efetiva,
    effective_amount: valor,
  }
}
function receita(id: string, quem: string, valor: number): Receita {
  return { id, name: id, description: '', date: '2026-12-05', frequency: 'single', category_id: 'salario', amount: valor, responsible_user_id: quem }
}

// O mês de dezembro do seed como o /api/month devolve: estado e valor efetivo prontos
const DEZEMBRO = {
  despesas: [
    despesa('luz', 'userA', 21000, 'pending'),
    despesa('gas', 'userA', 13000, 'reserved'), // de UserB, separada por UserA
    despesa('sofa', 'userA', 45000, 'pending'),
    despesa('streaming', 'userA', 5590, 'pending'),
    despesa('internet', 'userA', 12000, 'reserved'),
    despesa('aluguel', 'userA', 200000, 'paid'),
    despesa('condominio', 'userA', 40000, 'paid'),
    despesa('agua', 'userB', 9500, 'pending'),
    despesa('pet', 'userB', 8900, 'pending'),
    despesa('mercado', 'userB', 90000, 'reserved'),
    despesa('pago-b', 'userB', 68000, 'paid'),
  ],
  receitas: [receita('sal-A', 'userA', 650000), receita('sal-B', 'userB', 520000), receita('freela', 'userB', 80000)],
}

describe('resumoHome (dominio.mjs resumoHome; 07-aceite.md Homes)', () => {
  it('UserA: A pagar 3.365,90 · A receber 6.500,00 · Sobra 3.134,10 · 51,8%; rodapé 250,00 · 715,90 · 2.400,00', () => {
    const r = resumoHome(DEZEMBRO, 'userA')
    expect(r).toEqual({ aPagar: 336590, aReceber: 650000, sobra: 313410, pct: 336590 / 650000, separado: 25000, esperando: 71590, pago: 240000 })
    expect(r.separado + r.esperando + r.pago).toBe(r.aPagar)
    expect(formatarPct(r.pct)).toBe('51,8%')
  })

  it('UserB: A pagar 1.764,00 · A receber 6.000,00 · Sobra 4.236,00 · 29,4%; rodapé 900,00 · 184,00 · 680,00', () => {
    const r = resumoHome(DEZEMBRO, 'userB')
    expect(r).toMatchObject({ aPagar: 176400, aReceber: 600000, sobra: 423600, separado: 90000, esperando: 18400, pago: 68000 })
    expect(formatarPct(r.pct)).toBe('29,4%')
  })

  it('sem receita no mês, o % é "—"', () => {
    const r = resumoHome({ despesas: DEZEMBRO.despesas, receitas: [] }, 'userA')
    expect(r.pct).toBeNull()
    expect(formatarPct(r.pct)).toBe('—')
  })
})

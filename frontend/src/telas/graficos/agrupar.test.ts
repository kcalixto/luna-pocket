import { describe, expect, it } from 'vitest'
import { DESPESAS, FARMACIA, PRESENTE, RECEITAS, saque } from '../gestao/fixtures-teste'
import {
  type Lancamento,
  type Recorte,
  categoriasDoMes,
  lancamentosDaCategoria,
  porCategoriaDespesas,
  porCategoriaReceitas,
  porCategoriaSaques,
  saquesFiltrados,
} from './agrupar'
import { noPeriodo } from './periodo'

const SAQUES = [FARMACIA, PRESENTE]
const pares = (xs: { categoriaId: string; valor: number }[]) => xs.map((x) => [x.categoriaId, x.valor])

describe('despesas por categoria (07-aceite, Gráficos)', () => {
  it('sem filtro: o valor efetivo, do maior para o menor', () => {
    expect(pares(porCategoriaDespesas(DESPESAS, {}))).toEqual([
      ['moradia', 308000],
      ['mercado', 90000],
      ['contas', 55500],
      ['moveis', 45000],
      ['pets', 8900],
      ['lazer', 5590],
    ])
  })

  it('filtros: status, pessoa efetiva e categoria', () => {
    expect(pares(porCategoriaDespesas(DESPESAS, { status: 'paid' }))).toEqual([['moradia', 308000]])
    // o Gás é de UserB mas foi separado por UserA: conta para UserA
    expect(pares(porCategoriaDespesas(DESPESAS, { pessoa: 'userB', categoria: 'contas' }))).toEqual([['contas', 9500]])
    expect(pares(porCategoriaDespesas(DESPESAS, { pessoa: 'userA', categoria: 'contas' }))).toEqual([['contas', 46000]])
  })
})

describe('saques por categoria', () => {
  it('Pendente soma o que falta; Restituído, o que voltou; sem filtro, o valor', () => {
    expect(pares(porCategoriaSaques(SAQUES, { estado: 'pendente' }))).toEqual([
      ['presentes', 30000],
      ['saude', 5000],
    ])
    expect(pares(porCategoriaSaques(SAQUES, { estado: 'restituido' }))).toEqual([['saude', 15000]])
    expect(pares(porCategoriaSaques(SAQUES, {}))).toEqual([
      ['presentes', 30000],
      ['saude', 20000],
    ])
    expect(pares(porCategoriaSaques(SAQUES, { pessoa: 'userA' }))).toEqual([['saude', 20000]])
  })

  it('cada saque, dividido: por data, com os filtros (Pendente só os que faltam; Restituído só os que voltaram)', () => {
    const quitado = saque('cinema', 'Cinema', '2026-12-01', 'lazer', 4000, 'userB', 4000)
    const todos = [PRESENTE, FARMACIA, quitado]
    expect(saquesFiltrados(todos, {}).map((s) => s.id)).toEqual(['cinema', 'farmacia', 'presente'])
    expect(saquesFiltrados(todos, { estado: 'pendente' }).map((s) => s.id)).toEqual(['farmacia', 'presente'])
    expect(saquesFiltrados(todos, { estado: 'restituido' }).map((s) => s.id)).toEqual(['cinema', 'farmacia'])
    expect(saquesFiltrados(todos, { pessoa: 'userB', categoria: 'presentes' }).map((s) => s.id)).toEqual(['presente'])
  })
})

describe('receitas por categoria', () => {
  it('o valor, por responsável', () => {
    expect(pares(porCategoriaReceitas(RECEITAS, {}))).toEqual([['salario', 1250000]])
    expect(pares(porCategoriaReceitas(RECEITAS, { pessoa: 'userB' }))).toEqual([['salario', 600000]])
  })
})

describe('categoriasDoMes', () => {
  it('as categorias com lançamento, sem repetir', () => {
    expect(categoriasDoMes(SAQUES)).toEqual(['saude', 'presentes'])
    expect(categoriasDoMes(DESPESAS).sort()).toEqual(['contas', 'lazer', 'mercado', 'moradia', 'moveis', 'pets'])
  })
})

describe('saque sem devolução (feature 20)', () => {
  const pizza = { ...saque('pizza', 'Pizza', '2026-12-16', 'lazer', 2000, 'userA', 0), remaining: 0, from_leftovers: true }
  const todos = [FARMACIA, PRESENTE, pizza]

  it('entra no total pelo valor, fica fora de Pendente e de Restituído, e tem o seu Estado', () => {
    expect(pares(porCategoriaSaques(todos, {}))).toEqual([
      ['presentes', 30000],
      ['saude', 20000],
      ['lazer', 2000],
    ])
    expect(pares(porCategoriaSaques(todos, { estado: 'pendente' }))).toEqual([
      ['presentes', 30000],
      ['saude', 5000],
    ])
    expect(pares(porCategoriaSaques(todos, { estado: 'restituido' }))).toEqual([['saude', 15000]])
    expect(pares(porCategoriaSaques(todos, { estado: 'sem-devolucao' }))).toEqual([['lazer', 2000]])
  })

  it('cada saque: Sem devolução só ele; Pendente e Restituído sem ele', () => {
    expect(saquesFiltrados(todos, { estado: 'sem-devolucao' }).map((s) => s.id)).toEqual(['pizza'])
    expect(saquesFiltrados(todos, { estado: 'pendente' }).map((s) => s.id)).toEqual(['farmacia', 'presente'])
    expect(saquesFiltrados(todos, { estado: 'restituido' }).map((s) => s.id)).toEqual(['farmacia'])
    expect(saquesFiltrados(todos, {}).map((s) => s.id)).toEqual(['farmacia', 'presente', 'pizza'])
  })
})

describe('lançamentos da categoria (feature 21)', () => {
  const pizza = { ...saque('pizza', 'Pizza', '2026-12-16', 'lazer', 2000, 'userA', 0), remaining: 0, from_leftovers: true }
  const dados = { despesas: DESPESAS, saques: [FARMACIA, PRESENTE, pizza], receitas: RECEITAS }
  const ids = (xs: Lancamento[]) => xs.map((x) => [x.item.id, x.valor])
  const soma = (xs: Lancamento[]) => xs.reduce((t, x) => t + x.valor, 0)

  it('despesas: os da categoria que passam nos filtros, por data, com o valor efetivo', () => {
    expect(ids(lancamentosDaCategoria(dados, { aba: 'despesas', filtro: {} }, 'contas'))).toEqual([
      ['luz', 21000],
      ['gas', 13000],
      ['internet', 12000],
      ['agua', 9500],
    ])
    // o Gás conta para UserA, que separou
    expect(ids(lancamentosDaCategoria(dados, { aba: 'despesas', filtro: { pessoa: 'userB' } }, 'contas'))).toEqual([['agua', 9500]])
    expect(ids(lancamentosDaCategoria(dados, { aba: 'despesas', filtro: { status: 'pending' } }, 'contas'))).toEqual([
      ['luz', 21000],
      ['agua', 9500],
    ])
    expect(ids(lancamentosDaCategoria(dados, { aba: 'despesas', filtro: {} }, 'moradia'))).toEqual([
      ['aluguel', 240000],
      ['condominio', 68000],
    ])
    expect(lancamentosDaCategoria(dados, { aba: 'despesas', filtro: {} }, 'contas').every((x) => x.tipo === 'despesa')).toBe(true)
  })

  it('com o período: só o que tem data nele', () => {
    const noRecorte = { ...dados, despesas: noPeriodo(DESPESAS, { de: '2026-12-01', ate: '2026-12-15' }) }
    expect(ids(lancamentosDaCategoria(noRecorte, { aba: 'despesas', filtro: { pessoa: 'userA' } }, 'contas'))).toEqual([
      ['luz', 21000],
      ['gas', 13000],
    ])
  })

  it('saques: o valor do estado (o que falta, o que voltou); zero fica de fora', () => {
    expect(ids(lancamentosDaCategoria(dados, { aba: 'saques', filtro: {} }, 'saude'))).toEqual([['farmacia', 20000]])
    expect(ids(lancamentosDaCategoria(dados, { aba: 'saques', filtro: { estado: 'pendente' } }, 'saude'))).toEqual([['farmacia', 5000]])
    expect(ids(lancamentosDaCategoria(dados, { aba: 'saques', filtro: { estado: 'restituido' } }, 'saude'))).toEqual([['farmacia', 15000]])
    expect(ids(lancamentosDaCategoria(dados, { aba: 'saques', filtro: { estado: 'restituido' } }, 'presentes'))).toEqual([])
    expect(ids(lancamentosDaCategoria(dados, { aba: 'saques', filtro: { estado: 'sem-devolucao' } }, 'lazer'))).toEqual([['pizza', 2000]])
    expect(ids(lancamentosDaCategoria(dados, { aba: 'saques', filtro: { estado: 'pendente' } }, 'lazer'))).toEqual([])
  })

  it('receitas: pelo responsável', () => {
    expect(ids(lancamentosDaCategoria(dados, { aba: 'receitas', filtro: {} }, 'salario'))).toEqual([
      ['rec-0', 650000],
      ['rec-1', 520000],
      ['rec-2', 80000],
    ])
    expect(ids(lancamentosDaCategoria(dados, { aba: 'receitas', filtro: { pessoa: 'userB' } }, 'salario'))).toEqual([
      ['rec-1', 520000],
      ['rec-2', 80000],
    ])
  })

  it('a soma de cada lista é a fatia da legenda', () => {
    const casos = [
      { aba: 'despesas' as const, filtro: {}, fatias: porCategoriaDespesas(DESPESAS, {}) },
      { aba: 'despesas' as const, filtro: { pessoa: 'userA' }, fatias: porCategoriaDespesas(DESPESAS, { pessoa: 'userA' }) },
      { aba: 'saques' as const, filtro: { estado: 'pendente' as const }, fatias: porCategoriaSaques(dados.saques, { estado: 'pendente' }) },
      { aba: 'saques' as const, filtro: {}, fatias: porCategoriaSaques(dados.saques, {}) },
      { aba: 'receitas' as const, filtro: { pessoa: 'userB' }, fatias: porCategoriaReceitas(RECEITAS, { pessoa: 'userB' }) },
    ]
    for (const c of casos) {
      for (const f of c.fatias) {
        expect(soma(lancamentosDaCategoria(dados, { aba: c.aba, filtro: c.filtro } as Recorte, f.categoriaId))).toBe(f.valor)
      }
    }
  })
})

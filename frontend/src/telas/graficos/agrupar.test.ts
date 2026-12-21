import { describe, expect, it } from 'vitest'
import { DESPESAS, FARMACIA, PRESENTE, RECEITAS, saque } from '../gestao/fixtures-teste'
import { categoriasDoMes, porCategoriaDespesas, porCategoriaReceitas, porCategoriaSaques, saquesFiltrados } from './agrupar'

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

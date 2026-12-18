import { afterEach, describe, expect, it, vi } from 'vitest'
import { json, mockApi } from '../test-api'
import type { NovaDespesa } from './despesas'
import { lerMes } from './mes'
import { type Receita, editarReceita, excluirReceita, lancarReceita } from './receitas'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const SALARIO: Receita = {
  id: 'sal-A@2026-12-05',
  name: 'Salário',
  description: '',
  date: '2026-12-05',
  frequency: 'fixed',
  category_id: 'salario',
  amount: 650000,
  responsible_user_id: 'userA',
}

const nova: NovaDespesa = {
  frequency: 'single',
  amount: 30000,
  date: '2026-12-20',
  name: 'Bico',
  description: '',
  category_id: 'freela',
  responsible_user_id: 'userA',
}

describe('lancarReceita', () => {
  it('manda o corpo para /incomes e devolve quantos itens foram gravados', async () => {
    const fetchMock = mockApi({ 'POST /api/incomes': () => json(201, { count: 1 }) })
    expect(await lancarReceita(nova)).toEqual({ ok: true, valor: 1 })
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual(nova)
  })

  it('traduz os erros de campo; o resto é falha', async () => {
    mockApi({ 'POST /api/incomes': [() => json(400, { error: 'invalid_category' }), () => json(500, {})] })
    expect(await lancarReceita(nova)).toEqual({ ok: false, erro: 'invalid_category' })
    expect(await lancarReceita(nova)).toEqual({ ok: false, erro: 'falha' })
  })
})

describe('editarReceita', () => {
  it('manda PUT com o id, o alcance e os campos, e devolve a receita', async () => {
    const editada = { ...SALARIO, id: 'novo@2027-01-05', amount: 700000 }
    const fetchMock = mockApi({ 'PUT /api/incomes': () => json(200, { income: editada }) })
    const dados = { amount: 700000, date: '2027-01-05', name: 'Salário', description: '', category_id: 'salario', responsible_user_id: 'userA' }
    expect(await editarReceita('sal-A@2027-01-05', 'this_and_following', dados)).toEqual({ ok: true, receita: editada })
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual({ id: 'sal-A@2027-01-05', scope: 'this_and_following', ...dados })
  })

  it.each([
    [json(400, { error: 'date_outside_month' }), 'date_outside_month'],
    [json(409, { error: 'conflict' }), 'conflito'],
    [json(404, { error: 'not_found' }), 'not_found'],
    [json(500, {}), 'falha'],
  ])('traduz %#', async (resposta, erro) => {
    mockApi({ 'PUT /api/incomes': () => resposta })
    const dados = { amount: 1, date: '2026-12-05', name: 'S', description: '', category_id: 'salario', responsible_user_id: 'userA' }
    expect(await editarReceita('x', 'only_this', dados)).toEqual({ ok: false, erro })
  })
})

describe('excluirReceita', () => {
  it('manda o id e o alcance; 204 é ok', async () => {
    const fetchMock = mockApi({ 'POST /api/incomes/delete': () => new Response(null, { status: 204 }) })
    expect(await excluirReceita('rec-2')).toEqual({ ok: true })
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual({ id: 'rec-2' })
  })

  it('409 vira conflito, 404 not_found', async () => {
    mockApi({ 'POST /api/incomes/delete': [() => json(409, {}), () => json(404, {})] })
    expect(await excluirReceita('x', 'only_this')).toEqual({ ok: false, erro: 'conflito' })
    expect(await excluirReceita('x', 'only_this')).toEqual({ ok: false, erro: 'not_found' })
  })
})

describe('lerMes', () => {
  it('lê as despesas e as receitas do mês', async () => {
    const fetchMock = mockApi({
      'GET /api/month?month=2026-12': () => json(200, { month: '2026-12', expenses: [], incomes: [SALARIO] }),
    })
    expect(await lerMes('2026-12')).toMatchObject({ despesas: [], receitas: [SALARIO], saques: [] })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('null quando falha ou está sem conexão', async () => {
    mockApi({ 'GET /api/month?month=2026-12': [() => json(500, {}), () => Promise.reject(new TypeError('offline'))] })
    expect(await lerMes('2026-12')).toBeNull()
    expect(await lerMes('2026-12')).toBeNull()
  })
})

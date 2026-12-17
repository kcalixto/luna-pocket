import { describe, expect, it } from 'vitest'
import { json, mockApi } from '../test-api'
import { criarCategoria, editarCategoria, excluirCategoria, listarCategorias, moverCategoria } from './categorias'

const moveis = { id: 'moveis', name: 'Móveis', color: '#C79BFF', icon: 'sofa', count: 12 }
const entrada = { name: 'Carro', color: '#7C9CFF', icon: 'car' }

describe('api de categorias', () => {
  it('lista com a contagem', async () => {
    mockApi({ 'GET /api/categories': () => json(200, [moveis]) })
    expect(await listarCategorias()).toEqual([moveis])
  })

  it('lista devolve null quando falha ou está sem conexão', async () => {
    mockApi({ 'GET /api/categories': () => json(500, { error: 'internal' }) })
    expect(await listarCategorias()).toBeNull()
    mockApi({ 'GET /api/categories': () => Promise.reject(new TypeError('offline')) })
    expect(await listarCategorias()).toBeNull()
  })

  it('cria e edita mandando JSON com o método certo', async () => {
    const fetchMock = mockApi({
      'POST /api/categories': () => json(201, { category: { id: 'cat_x', ...entrada } }),
      'PUT /api/categories/cat_x': () => json(200, { category: { id: 'cat_x', ...entrada, name: 'Carros' } }),
    })
    expect(await criarCategoria(entrada)).toEqual({ ok: true, valor: { id: 'cat_x', ...entrada } })
    expect(await editarCategoria('cat_x', { ...entrada, name: 'Carros' })).toEqual({
      ok: true,
      valor: { id: 'cat_x', ...entrada, name: 'Carros' },
    })
    const [, init] = fetchMock.mock.calls[1]!
    expect(init?.headers).toMatchObject({ 'content-type': 'application/json' })
    expect(JSON.parse(String(init?.body))).toEqual({ ...entrada, name: 'Carros' })
  })

  it.each([
    [400, 'invalid_name', 'invalid_name'],
    [409, 'name_taken', 'name_taken'],
    [409, 'conflict', 'conflict'],
    [404, 'not_found', 'not_found'],
    [500, 'internal', 'falha'],
  ])('traduz %i %s', async (status, error, erro) => {
    mockApi({ 'POST /api/categories': () => json(status, { error }) })
    expect(await criarCategoria(entrada)).toEqual({ ok: false, erro })
  })

  it('sem conexão é falha', async () => {
    mockApi({ 'POST /api/categories': () => Promise.reject(new TypeError('offline')) })
    expect(await criarCategoria(entrada)).toEqual({ ok: false, erro: 'falha' })
  })

  it('move e devolve quantos foram', async () => {
    const fetchMock = mockApi({ 'POST /api/categories/moveis/move': () => json(200, { moved: 12 }) })
    expect(await moverCategoria('moveis', 'moradia')).toEqual({ ok: true, valor: 12 })
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]?.body))).toEqual({ to: 'moradia' })
  })

  it('exclui; com lançamentos devolve em_uso com a contagem nova', async () => {
    mockApi({ 'DELETE /api/categories/moveis': [() => json(409, { error: 'category_in_use', count: 3 }), () => new Response(null, { status: 204 })] })
    expect(await excluirCategoria('moveis')).toEqual({ ok: false, erro: 'em_uso', count: 3 })
    expect(await excluirCategoria('moveis')).toEqual({ ok: true, valor: undefined })
  })
})

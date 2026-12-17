import { describe, expect, it } from 'vitest'
import { json, mockApi } from '../test-api'
import { salvarPerfil } from './auth'

const lua = { id: 'userA', name: 'Lua', color: '#5FD4C4' }

describe('api do perfil', () => {
  it('salva com PUT /api/me em JSON e devolve o usuário', async () => {
    const fetchMock = mockApi({ 'PUT /api/me': () => json(200, { user: lua }) })
    expect(await salvarPerfil({ name: 'Lua', color: '#5FD4C4' })).toEqual({ ok: true, user: lua })
    const [, init] = fetchMock.mock.calls[0]!
    expect(init?.headers).toMatchObject({ 'content-type': 'application/json' })
    expect(JSON.parse(String(init?.body))).toEqual({ name: 'Lua', color: '#5FD4C4' })
  })

  it.each([
    [400, 'invalid_name', 'invalid_name'],
    [409, 'name_taken', 'name_taken'],
    [400, 'invalid_color', 'falha'],
    [500, 'internal', 'falha'],
  ])('traduz %i %s', async (status, error, erro) => {
    mockApi({ 'PUT /api/me': () => json(status, { error }) })
    expect(await salvarPerfil({ name: 'Lua', color: '#5FD4C4' })).toEqual({ ok: false, erro })
  })

  it('sem conexão ou 200 sem usuário é falha', async () => {
    mockApi({ 'PUT /api/me': () => Promise.reject(new TypeError('offline')) })
    expect(await salvarPerfil({ name: 'Lua', color: '#5FD4C4' })).toEqual({ ok: false, erro: 'falha' })
    mockApi({ 'PUT /api/me': () => new Response('<html>', { status: 200 }) })
    expect(await salvarPerfil({ name: 'Lua', color: '#5FD4C4' })).toEqual({ ok: false, erro: 'falha' })
  })
})

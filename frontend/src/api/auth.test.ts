import { describe, expect, it, vi } from 'vitest'
import { json, mockApi } from '../test-api'
import { limparCache, logout, me, salvarPerfil } from './auth'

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

const meA = { user: lua, users: [lua], today: '2026-12-16' }
const cacheFalso = () => {
  const apagar = vi.fn<(nome: string) => Promise<boolean>>(() => Promise.resolve(true))
  vi.stubGlobal('caches', { delete: apagar })
  return apagar
}

describe('me: quem está dentro', () => {
  it('com sessão, devolve quem está dentro', async () => {
    mockApi({ 'GET /api/me': () => json(200, meA) })
    expect(await me()).toEqual({ tipo: 'dentro', me: meA })
  })

  it('401: sem sessão, e apaga o último estado salvo (luna-api)', async () => {
    const apagar = cacheFalso()
    mockApi({ 'GET /api/me': () => json(401, { error: 'unauthorized' }) })
    expect(await me()).toEqual({ tipo: 'sem-sessao' })
    expect(apagar).toHaveBeenCalledWith('luna-api')
  })

  it('outro erro do servidor: sem sessão, sem apagar o cache', async () => {
    const apagar = cacheFalso()
    mockApi({ 'GET /api/me': () => json(500, {}) })
    expect(await me()).toEqual({ tipo: 'sem-sessao' })
    expect(apagar).not.toHaveBeenCalled()
  })

  it('sem conexão (e nada no cache do service worker): offline', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => Promise.reject(new TypeError('Failed to fetch'))),
    )
    expect(await me()).toEqual({ tipo: 'offline' })
  })
})

describe('sair apaga o cache', () => {
  it('logout que deu certo apaga o luna-api', async () => {
    const apagar = cacheFalso()
    mockApi({ 'POST /api/logout': () => new Response(null, { status: 204 }) })
    expect(await logout()).toBe(true)
    expect(apagar).toHaveBeenCalledWith('luna-api')
  })

  it('logout que falhou não apaga (a tela avisa e continua dentro)', async () => {
    const apagar = cacheFalso()
    mockApi({ 'POST /api/logout': () => json(500, {}) })
    expect(await logout()).toBe(false)
    expect(apagar).not.toHaveBeenCalled()
  })

  it('limparCache sem Cache Storage (navegador antigo, teste) não quebra', async () => {
    await expect(limparCache()).resolves.toBeUndefined()
  })
})

import html from '../index.html?raw'
import { describe, expect, it } from 'vitest'
import { CACHE_API, manifest, marcarDoCache, regraDaApi } from './pwa-config'

const pedido = (metodo: string, caminho: string) => ({
  url: new URL(caminho, 'https://luna.test'),
  request: new Request(new URL(caminho, 'https://luna.test'), { method: metodo }),
})

describe('manifest do PWA', () => {
  it('tem o nome, as cores e abre na raiz', () => {
    expect(manifest).toMatchObject({
      name: 'Luna',
      short_name: 'Luna',
      id: '/',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      orientation: 'portrait',
      theme_color: '#0B1020',
      background_color: '#0B1020',
      lang: 'pt-BR',
    })
  })

  it('tem o ícone da lua em SVG e os PNG (192, 512 e o maskable)', () => {
    expect(manifest.icons).toEqual([
      { src: '/lua.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: '/icones/icone-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icones/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icones/icone-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ])
  })
})

describe('instalável no celular', () => {
  it('os PNG dos ícones existem em public/', () => {
    const arquivos = Object.keys(import.meta.glob('/public/**/*.{png,svg}')).map((a) => a.replace('/public', ''))
    for (const i of manifest.icons.filter((i) => i.type === 'image/png')) expect(arquivos).toContain(i.src)
    expect(arquivos).toContain('/lua.svg')
    expect(arquivos).toContain('/icones/apple-touch-icon.png')
  })

  it('o index.html tem o ícone do iPhone e as tags de app', () => {
    expect(html).toContain('<link rel="apple-touch-icon" href="/icones/apple-touch-icon.png" />')
    expect(html).toContain('<meta name="apple-mobile-web-app-capable" content="yes" />')
    expect(html).toContain('<meta name="mobile-web-app-capable" content="yes" />')
    expect(html).toContain('<meta name="apple-mobile-web-app-title" content="Luna" />')
    expect(html).toContain('<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />')
  })
})

describe('cache de leitura da API', () => {
  it('guarda só as leituras da API, menos o health', () => {
    const casa = regraDaApi.urlPattern
    expect(casa(pedido('GET', '/api/month?month=2026-12'))).toBe(true)
    expect(casa(pedido('GET', '/api/me'))).toBe(true)
    expect(casa(pedido('GET', '/api/categories'))).toBe(true)
    expect(casa(pedido('POST', '/api/expenses'))).toBe(false)
    expect(casa(pedido('PUT', '/api/me'))).toBe(false)
    expect(casa(pedido('DELETE', '/api/expenses/x'))).toBe(false)
    expect(casa(pedido('GET', '/api/health'))).toBe(false)
    expect(casa(pedido('GET', '/'))).toBe(false)
    expect(casa(pedido('GET', '/fonts/manrope-latin-400-normal.woff2'))).toBe(false)
  })

  it('rede primeiro, no cache luna-api, só respostas 200, esperando a rede 5 s', () => {
    expect(CACHE_API).toBe('luna-api')
    expect(regraDaApi.handler).toBe('NetworkFirst')
    expect(regraDaApi.options).toMatchObject({ cacheName: 'luna-api', networkTimeoutSeconds: 5, cacheableResponse: { statuses: [200] } })
    expect(regraDaApi.options.plugins).toEqual([{ cachedResponseWillBeUsed: marcarDoCache }])
  })

  it('a resposta lida do cache volta marcada com x-luna-cache: hit, com o mesmo corpo e status', async () => {
    const guardada = new Response('{"balance":83740}', { status: 200, headers: { 'content-type': 'application/json' } })
    const marcada = await marcarDoCache({ cachedResponse: guardada })
    expect(marcada!.headers.get('x-luna-cache')).toBe('hit')
    expect(marcada!.headers.get('content-type')).toBe('application/json')
    expect(marcada!.status).toBe(200)
    expect(await marcada!.json()).toEqual({ balance: 83740 })
    expect(await marcarDoCache({ cachedResponse: undefined })).toBeUndefined()
  })
})

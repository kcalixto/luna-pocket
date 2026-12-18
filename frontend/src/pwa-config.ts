// Manifest e cache de leitura do PWA (feature 16), fora do vite.config.ts para
// serem testados. ATENÇÃO: o urlPattern e o marcarDoCache viram texto dentro do
// sw.js gerado (o workbox-build serializa as funções): não podem usar import
// nem nada de fora do próprio corpo.

export const CACHE_API = 'luna-api'

export const manifest = {
  name: 'Luna',
  short_name: 'Luna',
  description: 'A conta conjunta da casa, em paz.',
  lang: 'pt-BR',
  id: '/',
  start_url: '/',
  scope: '/',
  display: 'standalone' as const,
  orientation: 'portrait' as const,
  background_color: '#0B1020',
  theme_color: '#0B1020',
  icons: [
    { src: '/lua.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    { src: '/icones/icone-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icones/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icones/icone-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}

// A resposta que sai do cache volta com x-luna-cache: hit, para a tela saber
// que está sem conexão e mostrando o último estado salvo (src/conexao.ts).
export const marcarDoCache = async ({ cachedResponse }: { cachedResponse?: Response }): Promise<Response | undefined> => {
  if (!cachedResponse) return undefined
  const headers = new Headers(cachedResponse.headers)
  headers.set('x-luna-cache', 'hit')
  const corpo = await cachedResponse.arrayBuffer()
  return new Response(corpo, { status: cachedResponse.status, statusText: cachedResponse.statusText, headers })
}

// Só as leituras da API (menos o health) passam pelo cache, com a rede
// primeiro: com rede, a resposta é a do servidor e atualiza o cache; sem rede
// (ou sem resposta em 5 s), vem a última guardada. Escrita e erro nunca entram.
export const regraDaApi = {
  urlPattern: ({ url, request }: { url: URL; request: Request }) =>
    request.method === 'GET' && url.pathname.startsWith('/api/') && url.pathname !== '/api/health',
  handler: 'NetworkFirst' as const,
  options: {
    cacheName: CACHE_API,
    networkTimeoutSeconds: 5,
    cacheableResponse: { statuses: [200] },
    plugins: [{ cachedResponseWillBeUsed: marcarDoCache }],
  },
}

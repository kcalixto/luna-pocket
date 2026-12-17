import { vi } from 'vitest'

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

// responde por rota (uma lista vira sequência: cada chamada pega a próxima
// resposta, e a última se repete); o que não estiver aqui falha o teste
type Resposta = () => Response | Promise<Response>
export function mockApi(routes: Record<string, Resposta | Resposta[]>) {
  const chamadas: Record<string, number> = {}
  const fetchMock = vi.fn<typeof fetch>((input, init) => {
    const key = `${init?.method ?? 'GET'} ${String(input)}`
    const route = routes[key]
    if (!route) throw new Error(`rota não esperada: ${key}`)
    const lista = Array.isArray(route) ? route : [route]
    const i = chamadas[key] ?? 0
    chamadas[key] = i + 1
    return Promise.resolve(lista[Math.min(i, lista.length - 1)]!())
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

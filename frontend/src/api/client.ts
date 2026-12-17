// Cliente único da API. A sessão é cookie httpOnly na mesma origem: o JS
// nunca vê token, só manda as credenciais da origem.
export async function apiGet(path: string): Promise<Response> {
  return fetch(`/api${path}`, { credentials: 'same-origin', headers: { accept: 'application/json' } })
}

export async function apiPost(path: string, body?: unknown): Promise<Response> {
  return apiSend('POST', path, body)
}

export async function apiSend(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<Response> {
  return fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    // JSON sempre: a API recusa outro tipo nas escritas (proteção contra CSRF)
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

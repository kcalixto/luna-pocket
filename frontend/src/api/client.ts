// Cliente único da API. A sessão (feature 03) é cookie httpOnly na mesma
// origem: o JS nunca vê token, só manda as credenciais da origem.
export async function apiGet(path: string): Promise<Response> {
  return fetch(`/api${path}`, { credentials: 'same-origin', headers: { accept: 'application/json' } })
}

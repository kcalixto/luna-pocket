import { apiGet, apiPost } from './client'

export type User = { id: string; name: string; color: string }

export type Me = { user: User; users: User[] }

export type LoginFailure = 'wrong_password' | 'too_many_attempts' | 'offline' | 'server'

export type LoginResult = { ok: true; user: User } | { ok: false; reason: LoginFailure }

export async function login(password: string): Promise<LoginResult> {
  let res: Response
  try {
    res = await apiPost('/login', { password })
  } catch {
    return { ok: false, reason: 'offline' }
  }
  if (res.ok) {
    const body = (await res.json()) as { user: User }
    return { ok: true, user: body.user }
  }
  if (res.status === 401) return { ok: false, reason: 'wrong_password' }
  if (res.status === 429) return { ok: false, reason: 'too_many_attempts' }
  return { ok: false, reason: 'server' }
}

// Quem está dentro; null sem sessão (ou sem conexão: o login avisa).
export async function me(): Promise<Me | null> {
  try {
    const res = await apiGet('/me')
    if (!res.ok) return null
    return (await res.json()) as Me
  } catch {
    return null
  }
}

export async function logout(): Promise<void> {
  try {
    await apiPost('/logout')
  } catch {
    // sem conexão: a tela volta ao login do mesmo jeito; o cookie vence sozinho
  }
}

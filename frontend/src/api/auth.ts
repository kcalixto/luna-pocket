import { apiGet, apiPost } from './client'

export type User = { id: string; name: string; color: string }

// today: o "hoje" do app (AAAA-MM-DD em São Paulo), calculado no backend
export type Me = { user: User; users: User[]; today: string }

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
    try {
      const body = (await res.json()) as { user?: User }
      if (body.user) return { ok: true, user: body.user }
    } catch {
      // 200 sem JSON (página de erro de um proxy): cai no erro genérico
    }
    return { ok: false, reason: 'server' }
  }
  if (res.status === 401) return { ok: false, reason: 'wrong_password' }
  // o backend hoje não limita tentativas (ADR 0006); o 429 fica tratado
  // caso um limite (ou o throttling do API Gateway) volte a existir
  if (res.status === 429) return { ok: false, reason: 'too_many_attempts' }
  return { ok: false, reason: 'server' }
}

// Quem está dentro; null sem sessão (ou sem conexão: o login avisa).
// A feature 16 (cache de leitura) vai precisar separar "sem conexão" de
// "sem sessão" para abrir o último estado offline.
export async function me(): Promise<Me | null> {
  try {
    const res = await apiGet('/me')
    if (!res.ok) return null
    return (await res.json()) as Me
  } catch {
    return null
  }
}

// true quando a sessão foi encerrada no servidor. O servidor apaga o cookie
// mesmo se falhar ao encerrar, mas aí a tela avisa em vez de fingir que saiu.
export async function logout(): Promise<boolean> {
  try {
    const res = await apiPost('/logout')
    return res.ok || res.status === 401
  } catch {
    return false
  }
}

import { CACHE_API } from '../pwa-config'
import { apiGet, apiPost, apiSend } from './client'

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

// Quem está dentro. Sem conexão (e sem nada guardado pelo service worker) é
// diferente de sem sessão: o Login avisa que falta internet. Com o cache de
// leitura (feature 16), offline o /api/me costuma vir do cache e o app abre
// no último estado salvo. Um 401 apaga esse cache: a sessão acabou.
export type Sessao = { tipo: 'dentro'; me: Me } | { tipo: 'sem-sessao' } | { tipo: 'offline' }

export async function me(): Promise<Sessao> {
  let res: Response
  try {
    res = await apiGet('/me')
  } catch {
    return { tipo: 'offline' }
  }
  if (res.status === 401) {
    await limparCache()
    return { tipo: 'sem-sessao' }
  }
  if (!res.ok) return { tipo: 'sem-sessao' }
  try {
    return { tipo: 'dentro', me: (await res.json()) as Me }
  } catch {
    return { tipo: 'sem-sessao' }
  }
}

// Apaga o último estado salvo no aparelho (as leituras guardadas pelo service
// worker): ao sair, os dados da conta não ficam no celular.
export async function limparCache(): Promise<void> {
  if (typeof caches === 'undefined') return
  try {
    await caches.delete(CACHE_API)
  } catch {
    // sem Cache Storage disponível: nada a apagar
  }
}

// true quando a sessão foi encerrada no servidor. O servidor apaga o cookie
// mesmo se falhar ao encerrar, mas aí a tela avisa em vez de fingir que saiu.
export async function logout(): Promise<boolean> {
  try {
    const res = await apiPost('/logout')
    const saiu = res.ok || res.status === 401
    if (saiu) await limparCache()
    return saiu
  } catch {
    return false
  }
}

export type DadosPerfil = { name: string; color: string }

// invalid_color não tem tela: a interface só oferece as cores da paleta
export type ResultadoPerfil = { ok: true; user: User } | { ok: false; erro: 'invalid_name' | 'name_taken' | 'falha' }

// Grava nome e cor de quem está logado (a rota não recebe id).
export async function salvarPerfil(dados: DadosPerfil): Promise<ResultadoPerfil> {
  try {
    const res = await apiSend('PUT', '/me', dados)
    const body = (await res.json().catch(() => ({}))) as { user?: User; error?: string }
    if (res.ok && body.user) return { ok: true, user: body.user }
    if (body.error === 'invalid_name' || body.error === 'name_taken') return { ok: false, erro: body.error }
  } catch {
    // sem conexão
  }
  return { ok: false, erro: 'falha' }
}

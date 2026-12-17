import { apiGet, apiSend } from './client'

// count: lançamentos da categoria, calculado no backend (ADR 0004)
export type Categoria = { id: string; name: string; color: string; icon: string; count: number }

export type DadosCategoria = { name: string; color: string; icon: string }

export type ErroCategoria = 'invalid_name' | 'name_taken' | 'conflict' | 'not_found' | 'same_category' | 'falha'

export type Resultado<T> = { ok: true; valor: T } | { ok: false; erro: ErroCategoria }

const CONHECIDOS: readonly string[] = ['invalid_name', 'name_taken', 'conflict', 'not_found', 'same_category']

async function erroDe(res: Response): Promise<ErroCategoria> {
  try {
    const { error } = (await res.json()) as { error?: string }
    if (error && CONHECIDOS.includes(error)) return error as ErroCategoria
  } catch {
    // corpo sem JSON (página de erro de um proxy)
  }
  return 'falha'
}

async function enviar<T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body: unknown, ler: (res: Response) => Promise<T>): Promise<Resultado<T>> {
  try {
    const res = await apiSend(method, path, body)
    if (!res.ok) return { ok: false, erro: await erroDe(res) }
    return { ok: true, valor: await ler(res) }
  } catch {
    return { ok: false, erro: 'falha' }
  }
}

const categoria = async (res: Response) => ((await res.json()) as { category: Omit<Categoria, 'count'> }).category

// null quando falha ou está sem conexão: a tela avisa e oferece tentar de novo
export async function listarCategorias(): Promise<Categoria[] | null> {
  try {
    const res = await apiGet('/categories')
    if (!res.ok) return null
    return (await res.json()) as Categoria[]
  } catch {
    return null
  }
}

export function criarCategoria(dados: DadosCategoria) {
  return enviar('POST', '/categories', dados, categoria)
}

export function editarCategoria(id: string, dados: DadosCategoria) {
  return enviar('PUT', `/categories/${encodeURIComponent(id)}`, dados, categoria)
}

export function moverCategoria(id: string, para: string) {
  return enviar('POST', `/categories/${encodeURIComponent(id)}/move`, { to: para }, async (res) => ((await res.json()) as { moved: number }).moved)
}

export type ResultadoExcluir = { ok: true; valor: undefined } | { ok: false; erro: 'em_uso'; count: number } | { ok: false; erro: ErroCategoria }

// em_uso: alguém lançou na categoria depois que a tela carregou; count é o novo número
export async function excluirCategoria(id: string): Promise<ResultadoExcluir> {
  try {
    const res = await apiSend('DELETE', `/categories/${encodeURIComponent(id)}`)
    if (res.ok) return { ok: true, valor: undefined }
    if (res.status === 409) {
      const body = (await res.clone().json().catch(() => ({}))) as { error?: string; count?: number }
      if (body.error === 'category_in_use') return { ok: false, erro: 'em_uso', count: body.count ?? 0 }
    }
    return { ok: false, erro: await erroDe(res) }
  } catch {
    return { ok: false, erro: 'falha' }
  }
}

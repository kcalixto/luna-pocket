import {
  type Alcance,
  type EdicaoDespesa,
  type ErroEdicao,
  type Frequencia,
  type NovaDespesa,
  type ResultadoDespesa,
  type ResultadoExclusao,
  editarEm,
  excluirEm,
  lancarEm,
} from './despesas'

// Receita (feature 10): os campos da despesa, sem estado nem separação.
// Referência da renda; nunca mexe no saldo.
export type Receita = {
  id: string // fantasma: "<modelo>@<data>"
  name: string
  description: string
  date: string
  frequency: Frequencia
  category_id: string
  amount: number
  responsible_user_id: string
  installment?: { n: number; of: number }
  created_at?: string
}

export function lancarReceita(dados: NovaDespesa): Promise<ResultadoDespesa> {
  return lancarEm('/incomes', dados)
}

export type ResultadoEdicaoReceita = { ok: true; receita: Receita } | { ok: false; erro: ErroEdicao }

// Devolve a receita editada (com o ID novo, se era fantasma).
export async function editarReceita(id: string, alcance: Alcance | undefined, dados: EdicaoDespesa): Promise<ResultadoEdicaoReceita> {
  const r = await editarEm<Receita>('/incomes', 'income', id, alcance, dados)
  return r.ok ? { ok: true, receita: r.valor } : r
}

export function excluirReceita(id: string, alcance?: Alcance): Promise<ResultadoExclusao> {
  return excluirEm('/incomes/delete', id, alcance)
}

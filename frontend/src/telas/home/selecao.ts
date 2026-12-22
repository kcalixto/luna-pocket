import type { Conta } from '../../api/despesas'

// A seleção de contas a pagar da Home (feature 22). Só soma o que a linha
// mostra (ADR 0004): a despesa, o valor efetivo; o saque, o que falta.
export function chaveConta(c: Conta): string {
  return c.kind === 'expense' ? `expense:${c.expense.id}` : `saque:${c.withdrawal.id}`
}

// as marcadas que ainda estão na lista, e quanto somam
export function somaSelecao(contas: Conta[], marcadas: ReadonlySet<string>): { quantidade: number; total: number } {
  let quantidade = 0
  let total = 0
  for (const c of contas) {
    if (!marcadas.has(chaveConta(c))) continue
    quantidade++
    total += c.kind === 'expense' ? c.expense.effective_amount : c.withdrawal.remaining
  }
  return { quantidade, total }
}

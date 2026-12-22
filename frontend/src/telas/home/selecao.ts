import type { Conta } from '../../api/despesas'

// A seleção de contas (features 22 e 23). Só soma o que a linha mostra
// (ADR 0004): a despesa, o valor efetivo; o saque, o que falta.
export function chaveConta(c: Conta): string {
  return c.kind === 'expense' ? `expense:${c.expense.id}` : `saque:${c.withdrawal.id}`
}

// a despesa em qualquer estado (na tela de Despesas, até paga); o saque só
// enquanto falta restituir: o restituído não tem o que somar (feature 23)
export function podeMarcar(c: Conta): boolean {
  return c.kind === 'expense' || c.withdrawal.remaining > 0
}

// as marcadas que ainda estão na lista e podem ser marcadas, e quanto somam
export function somaSelecao(contas: Conta[], marcadas: ReadonlySet<string>): { quantidade: number; total: number } {
  let quantidade = 0
  let total = 0
  for (const c of contas) {
    if (!marcadas.has(chaveConta(c)) || !podeMarcar(c)) continue
    quantidade++
    total += c.kind === 'expense' ? c.expense.effective_amount : c.withdrawal.remaining
  }
  return { quantidade, total }
}

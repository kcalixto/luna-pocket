// "12 lançamentos" / "1 lançamento" / "Nenhum lançamento"
export function contagem(n: number): string {
  if (n === 0) return 'Nenhum lançamento'
  return n === 1 ? '1 lançamento' : `${n} lançamentos`
}

// "12 lançamentos" / "1 lançamento" (sem o "Nenhum", para frases)
export function lancamentos(n: number): string {
  return n === 1 ? '1 lançamento' : `${n} lançamentos`
}

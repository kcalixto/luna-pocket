// Formatação na borda: o dinheiro anda em centavos inteiros até aqui.
const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function formatarReais(centavos: number): string {
  return REAIS.format(centavos / 100)
}

// '2026-12-08' → '08/12' (sem Date: a data já vem certa do backend)
export function dataCurta(data: string): string {
  const [, m, d] = data.split('-')
  return `${d}/${m}`
}

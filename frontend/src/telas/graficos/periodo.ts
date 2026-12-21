// O período dos Gráficos (feature 19): um recorte de dias dentro do mês do
// seletor, pela data do lançamento ("mês de um lançamento = mês da data
// dele"). Só filtra o que o /api/month já mandou (ADR 0004). null = o mês
// inteiro.
export type Periodo = { de: string; ate: string }

// o primeiro e o último dia do mês AAAA-MM
export function limitesDoMes(mes: string): Periodo {
  const [a, m] = mes.split('-').map(Number) as [number, number]
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate()
  return { de: `${mes}-01`, ate: `${mes}-${String(ultimo).padStart(2, '0')}` }
}

// os lançamentos com data entre De e Até, inclusive
export function noPeriodo<T extends { date: string }>(xs: T[], p: Periodo | null): T[] {
  return p ? xs.filter((x) => x.date >= p.de && x.date <= p.ate) : xs
}

const DIA_MES = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const utc = (data: string) => new Date(`${data}T00:00:00Z`)

// "Mês inteiro", "1 a 15 de dez." ou, num dia só, "6 de dez."
export function rotuloPeriodo(p: Periodo | null): string {
  if (!p) return 'Mês inteiro'
  const ate = DIA_MES.format(utc(p.ate))
  return p.de === p.ate ? ate : `${Number(p.de.slice(8))} a ${ate}`
}

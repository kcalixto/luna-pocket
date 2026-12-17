// Mês no formato AAAA-MM. O "hoje" vem pronto do backend (/api/me, ADR 0004);
// aqui só se anda de mês em mês e se escreve o nome, sem Date nem fuso.

const NOMES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
]

function partes(mes: string): [ano: number, mes: number] {
  const [a, m] = mes.split('-')
  return [Number(a), Number(m)]
}

function montar(ano: number, mes: number): string {
  return `${ano}-${String(mes).padStart(2, '0')}`
}

export function mesDe(data: string): string {
  return data.slice(0, 7)
}

export function mesAnterior(mes: string): string {
  const [a, m] = partes(mes)
  return m === 1 ? montar(a - 1, 12) : montar(a, m - 1)
}

export function proximoMes(mes: string): string {
  const [a, m] = partes(mes)
  return m === 12 ? montar(a + 1, 1) : montar(a, m + 1)
}

export function nomeMes(mes: string): string {
  return NOMES[partes(mes)[1] - 1] ?? ''
}

export function rotuloMes(mes: string): string {
  const nome = nomeMes(mes)
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} ${partes(mes)[0]}`
}

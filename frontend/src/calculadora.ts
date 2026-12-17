// Calculadora do campo de valor (porta de docs/handoff/reference/logica/
// calculadora.mjs). É ajuda de digitação, não regra de negócio: o valor que
// vale é o que a API recebe e valida. A expressão é texto com '.' decimal e
// operadores + - * /. Ex.: '1200+3300' aparece como '1.200 + 3.300'.

export const OPERADORES = ['+', '-', '*', '/'] as const

export type Tecla = string // '0'–'9', '00', '.', '+', '-', '*', '/', 'C', 'apagar', '='

const ehOp = (c: string) => (OPERADORES as readonly string[]).includes(c)

export function tokens(expr: string): string[] {
  return expr.match(/(\d+\.?\d*|[+\-*/])/g) ?? []
}

/** Calcula com a precedência usual (× ÷ antes de + −); ignora operador no fim. */
export function calcular(expr: string): number {
  const t = tokens(expr)
  while (t.length && ehOp(t[t.length - 1] ?? '')) t.pop()
  if (!t.length) return 0
  // primeiro × e ÷: termos que depois só se somam (o − vira sinal do termo)
  const termos = [parseFloat(t[0] ?? '0')]
  for (let i = 1; i < t.length; i += 2) {
    const op = t[i]
    const n = parseFloat(t[i + 1] ?? '0')
    const ultimo = termos.length - 1
    if (op === '*') termos[ultimo] = (termos[ultimo] ?? 0) * n
    else if (op === '/') termos[ultimo] = (termos[ultimo] ?? 0) / n
    else termos.push(op === '-' ? -n : n)
  }
  return termos.reduce((a, b) => a + b, 0)
}

const numeroAtual = (expr: string) => expr.match(/(\d+\.?\d*)$/)?.[1] ?? ''

/** Aplica uma tecla e devolve a expressão nova. */
export function pressionar(expr: string, tecla: Tecla): string {
  const ultimo = expr.slice(-1)
  const atual = numeroAtual(expr)
  if (tecla === 'C') return ''
  if (tecla === 'apagar') return expr.slice(0, -1)
  if (tecla === '=') {
    const v = calcular(expr)
    return Number.isFinite(v) ? String(Math.round(v * 100) / 100) : ''
  }
  if (ehOp(tecla)) {
    if (expr === '') return expr
    return ehOp(ultimo) ? expr.slice(0, -1) + tecla : expr + tecla
  }
  if (tecla === '.') {
    if (atual.includes('.')) return expr
    return expr + (atual === '' ? '0.' : '.')
  }
  const casas = atual.includes('.') ? (atual.split('.')[1] ?? '').length : -1
  if (tecla === '00') {
    if (atual === '' || atual === '0' || casas >= 1) return expr
    return expr + '00'
  }
  if (casas >= 2) return expr // no máximo 2 casas decimais
  return atual === '0' ? expr.slice(0, -1) + tecla : expr + tecla
}

const milhar = (s: string) => s.replace(/\B(?=(\d{3})+(?!\d))/g, '.')

const SIMBOLOS: Record<string, string> = { '+': ' + ', '-': ' − ', '*': ' × ', '/': ' ÷ ' }

/** '1200+3300' → '1.200 + 3.300' (com − × ÷ na tela). */
export function formatarExpressao(expr: string): string {
  const out = tokens(expr)
    .map((t) => {
      if (SIMBOLOS[t]) return SIMBOLOS[t]
      if (!t.includes('.')) return milhar(t)
      const [inteiro = '', decimal = ''] = t.split('.')
      return `${milhar(inteiro)},${decimal}`
    })
    .join('')
  return out || '0'
}

// Teto de um lançamento (R$ 10.000.000,00), o mesmo de domain.MaxAmount: a
// API confere de novo; aqui é só para o Usar não aceitar um valor que ela recusaria.
export const VALOR_MAXIMO = 1_000_000_000

/** Resultado em centavos (arredondado); null se inválido (÷ 0). */
export function resultadoEmCentavos(expr: string): number | null {
  const v = calcular(expr)
  return Number.isFinite(v) ? Math.round(v * 100) : null
}

/** Expressão inicial a partir dos centavos do campo (0 abre vazia). */
export function deCentavos(centavos: number): string {
  if (centavos <= 0) return ''
  const inteiro = Math.floor(centavos / 100)
  const resto = centavos % 100
  if (resto === 0) return String(inteiro)
  return `${inteiro}.${String(resto).padStart(2, '0').replace(/0$/, '')}`
}

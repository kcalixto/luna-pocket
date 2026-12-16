// Luna — lógica da calculadora do campo de valor (formulário de despesa e de receita).
// A expressão é uma string interna com '.' decimal e operadores + - * /.
// Ex.: '1200+3300' é exibido como '1.200 + 3.300' e resulta em R$ 4.500,00.

export const OPERADORES = ['+', '-', '*', '/'];
const ehOp = (c) => OPERADORES.includes(c);

export function tokens(expr) {
  return expr.match(/(\d+\.?\d*|[+\-*/])/g) || [];
}

/** Calcula respeitando precedência (× ÷ antes de + −). Ignora operador pendurado no fim. */
export function calcular(expr) {
  const t = tokens(expr);
  while (t.length && ehOp(t[t.length - 1])) t.pop();
  if (!t.length) return 0;
  const md = [parseFloat(t[0])];
  for (let i = 1; i < t.length; i += 2) {
    const op = t[i], n = parseFloat(t[i + 1]);
    if (op === '*') md[md.length - 1] *= n;
    else if (op === '/') md[md.length - 1] /= n;
    else md.push(op, n);
  }
  let v = md[0];
  for (let i = 1; i < md.length; i += 2) v = md[i] === '+' ? v + md[i + 1] : v - md[i + 1];
  return v;
}

const numeroAtual = (expr) => (expr.match(/(\d+\.?\d*)$/) || [, ''])[1];

/**
 * Aplica uma tecla e devolve a nova expressão.
 * Teclas: '0'–'9', '00', '.', '+', '-', '*', '/', 'C' (limpar), 'apagar', '='.
 */
export function pressionar(expr, tecla) {
  const ultimo = expr.slice(-1);
  const atual = numeroAtual(expr);
  if (tecla === 'C') return '';
  if (tecla === 'apagar') return expr.slice(0, -1);
  if (tecla === '=') {
    const v = calcular(expr);
    return Number.isFinite(v) ? String(Math.round(v * 100) / 100) : '';
  }
  if (ehOp(tecla)) {
    if (expr === '') return expr;
    return ehOp(ultimo) ? expr.slice(0, -1) + tecla : expr + tecla;
  }
  if (tecla === '.') {
    if (atual.includes('.')) return expr;
    return expr + (atual === '' ? '0.' : '.');
  }
  const casas = atual.includes('.') ? atual.split('.')[1].length : -1;
  if (tecla === '00') {
    if (atual === '' || atual === '0' || casas >= 1) return expr;
    return expr + '00';
  }
  if (casas >= 2) return expr; // no máximo 2 casas decimais
  return atual === '0' ? expr.slice(0, -1) + tecla : expr + tecla;
}

const milhar = (s) => s.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** '1200+3300' → '1.200 + 3.300' (símbolos − × ÷ na tela). */
export function formatarExpressao(expr) {
  const sim = { '+': ' + ', '-': ' − ', '*': ' × ', '/': ' ÷ ' };
  const out = tokens(expr).map((t) => sim[t] || (t.includes('.') ? milhar(t.split('.')[0]) + ',' + t.split('.')[1] : milhar(t))).join('');
  return out || '0';
}

/** Resultado em centavos para gravar no campo (arredondado). null se inválido (ex.: ÷ 0). */
export function resultadoEmCentavos(expr) {
  const v = calcular(expr);
  return Number.isFinite(v) ? Math.round(v * 100) : null;
}

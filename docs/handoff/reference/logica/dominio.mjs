// Luna — regras de domínio em JavaScript puro (referência executável).
// Valores em CENTAVOS (inteiros). Datas como 'AAAA-MM-DD'. Mês como 'AAAA-MM'.
// Este arquivo é a especificação viva das regras: os testes em dominio.test.mjs
// conferem os números que aparecem nas telas de referência.

/** @typedef {{ id: string, nome: string, cor: string }} Usuario */
/** @typedef {{ id: string, nome: string, cor: string, icone: string }} Categoria */
/** @typedef {{ porId: string, valor: number, em: string }} Separacao */
/** @typedef {{ valor: number, em: string }} Pagamento */
/**
 * @typedef {{
 *   id: string, serieId?: string|null, data: string, nome: string, descricao?: string,
 *   frequencia: 'unica'|'fixa'|'parcelada', parcela?: { n: number, de: number }|null,
 *   categoriaId: string, valor: number, responsavelId: string,
 *   separacao?: Separacao|null, pagamento?: Pagamento|null
 * }} Despesa
 */
/**
 * @typedef {{
 *   id: string, serieId?: string|null, data: string, nome: string, descricao?: string,
 *   frequencia: 'unica'|'fixa'|'parcelada', parcela?: { n: number, de: number }|null,
 *   categoriaId: string, valor: number, responsavelId: string
 * }} Receita
 */
/** @typedef {{ valor: number, em: string }} Restituicao */
/**
 * @typedef {{
 *   id: string, data: string, descricao: string, categoriaId: string, valor: number,
 *   responsavelId: string, restituicoes: Restituicao[]
 * }} Saque
 */
/** @typedef {{ usuarios: Usuario[], categorias: Categoria[], despesas: Despesa[], receitas: Receita[], saques: Saque[] }} Base */

// ---------------------------------------------------------------- despesa

/** Estado da despesa. "Atrasada" NÃO é estado: é aviso (ver atrasada()). */
export function status(d) {
  if (d.pagamento) return 'paga';
  if (d.separacao) return 'separada'; // "Pagamento pendente" na interface
  return 'pendente';
}

/** Aviso de atraso: qualquer despesa não paga com vencimento antes de hoje. */
export function atrasada(d, hoje) {
  return status(d) !== 'paga' && d.data < hoje;
}

/** Quem separou; se ninguém separou, o responsável. O avatar da linha mostra esta pessoa. */
export function pessoaEfetiva(d) {
  return d.separacao ? d.separacao.porId : d.responsavelId;
}

/** Valor que conta nos totais: pago > separado > cadastrado (estimativa). */
export function valorEfetivo(d) {
  if (d.pagamento) return d.pagamento.valor;
  if (d.separacao) return d.separacao.valor;
  return d.valor;
}

export const doMes = (mes) => (x) => x.data.slice(0, 7) === mes;

// ---------------------------------------------------------------- saque

export const devolvido = (s) => s.restituicoes.reduce((a, r) => a + r.valor, 0);
export const falta = (s) => s.valor - devolvido(s);
/** Saque nunca atrasa: fica pendente até falta === 0. */
export const saquePendente = (s) => falta(s) > 0;

// ---------------------------------------------------------------- saldo

/**
 * Saldo = dinheiro RESERVADO na conta conjunta (não o saldo do banco).
 * Sobe ao separar e ao restituir; desce ao pagar e ao sacar. Receitas não entram.
 * É acumulado desde o início (não filtra mês). Pode ficar negativo.
 * @param {Base} db  @param {string} [ate] data limite inclusiva (AAAA-MM-DD)
 */
export function saldo(db, ate = '9999-12-31') {
  let v = 0;
  for (const d of db.despesas) {
    if (d.separacao && d.separacao.em <= ate) v += d.separacao.valor;
    if (d.pagamento && d.pagamento.em <= ate) v -= d.pagamento.valor;
  }
  for (const s of db.saques) {
    if (s.data <= ate) v -= s.valor;
    for (const r of s.restituicoes) if (r.em <= ate) v += r.valor;
  }
  return v;
}

/** As três parcelas mostradas sob o saldo na Gestão. Somam o saldo. */
export function composicaoSaldo(db) {
  const separadoAguardando = db.despesas
    .filter((d) => status(d) === 'separada')
    .reduce((a, d) => a + d.separacao.valor, 0);
  const saquesARestituir = db.saques.reduce((a, s) => a + falta(s), 0);
  const sobrasDeContasPagas = db.despesas
    .filter((d) => status(d) === 'paga' && d.separacao)
    .reduce((a, d) => a + d.separacao.valor - d.pagamento.valor, 0);
  return { separadoAguardando, saquesARestituir, sobrasDeContasPagas };
}

// ---------------------------------------------------------------- home

/** Números do card principal e do rodapé de "Contas a pagar" da Home. */
export function resumoHome(db, userId, mes) {
  const minhas = db.despesas.filter(doMes(mes)).filter((d) => pessoaEfetiva(d) === userId);
  const soma = (xs) => xs.reduce((a, d) => a + valorEfetivo(d), 0);
  const separado = soma(minhas.filter((d) => status(d) === 'separada'));
  const esperandoSeparacao = soma(minhas.filter((d) => status(d) === 'pendente'));
  const pago = soma(minhas.filter((d) => status(d) === 'paga'));
  const aPagar = separado + esperandoSeparacao + pago;
  const aReceber = db.receitas.filter(doMes(mes)).filter((r) => r.responsavelId === userId)
    .reduce((a, r) => a + r.valor, 0);
  return {
    aPagar, aReceber,
    sobraDoMes: aReceber - aPagar,
    pctRenda: aReceber > 0 ? aPagar / aReceber : null,
    separado, esperandoSeparacao, pago,
  };
}

/**
 * Lista "Contas a pagar" da Home: despesas não pagas cuja pessoa efetiva é userId,
 * atrasadas primeiro e depois por vencimento; em seguida os saques pendentes dela.
 * Despesas atrasadas de meses anteriores entram no mês atual (decisão D3 em docs).
 */
export function contasAPagar(db, userId, mes, hoje) {
  const mesAtual = hoje.slice(0, 7);
  const despesas = db.despesas
    .filter((d) => status(d) !== 'paga' && pessoaEfetiva(d) === userId)
    .filter((d) => doMes(mes)(d) || (mes === mesAtual && d.data.slice(0, 7) < mes))
    .sort((a, b) => (atrasada(b, hoje) - atrasada(a, hoje)) || a.data.localeCompare(b.data))
    .map((d) => ({ tipo: 'despesa', item: d, atrasada: atrasada(d, hoje) }));
  const saques = db.saques
    .filter((s) => s.responsavelId === userId && saquePendente(s))
    .filter((s) => mes === mesAtual ? s.data.slice(0, 7) <= mes : doMes(mes)(s))
    .map((s) => ({ tipo: 'saque', item: s }));
  return [...despesas, ...saques];
}

// ---------------------------------------------------------------- gestão

export function totaisGestao(db, mes) {
  const desp = db.despesas.filter(doMes(mes));
  const saq = db.saques.filter(doMes(mes));
  const pagas = desp.filter((d) => status(d) === 'paga').reduce((a, d) => a + valorEfetivo(d), 0);
  const despesas = desp.reduce((a, d) => a + valorEfetivo(d), 0);
  return {
    receitas: db.receitas.filter(doMes(mes)).reduce((a, r) => a + r.valor, 0),
    despesas, despesasPagas: pagas, despesasAbertas: despesas - pagas,
    saques: saq.reduce((a, s) => a + s.valor, 0),
    saquesRestituido: saq.reduce((a, s) => a + devolvido(s), 0),
    saquesFalta: saq.reduce((a, s) => a + falta(s), 0),
  };
}

/** Separado aguardando pagamento, por pessoa efetiva (linha movida da Home para a Gestão). */
export function separadoPorPessoa(db) {
  const out = {};
  for (const u of db.usuarios) out[u.id] = 0;
  for (const d of db.despesas) if (status(d) === 'separada') out[pessoaEfetiva(d)] += d.separacao.valor;
  return out;
}

// ---------------------------------------------------------------- gráficos

const agrupar = (pares) => {
  const m = new Map();
  for (const [k, v] of pares) if (v) m.set(k, (m.get(k) || 0) + v);
  return [...m.entries()].map(([categoriaId, valor]) => ({ categoriaId, valor })).sort((a, b) => b.valor - a.valor);
};

/** filtros: { pessoaId?, categoriaId?, status?: 'pendente'|'separada'|'paga' } — pessoa = efetiva */
export function graficoDespesas(db, mes, f = {}) {
  return agrupar(db.despesas.filter(doMes(mes))
    .filter((d) => !f.pessoaId || pessoaEfetiva(d) === f.pessoaId)
    .filter((d) => !f.categoriaId || d.categoriaId === f.categoriaId)
    .filter((d) => !f.status || status(d) === f.status)
    .map((d) => [d.categoriaId, valorEfetivo(d)]));
}

/** filtros: { pessoaId?, categoriaId?, estado?: 'pendente'|'restituido' }
 *  pendente soma o que FALTA; restituido soma o que JÁ VOLTOU; sem estado soma o valor. */
export function graficoSaques(db, mes, f = {}) {
  const val = (s) => f.estado === 'pendente' ? falta(s) : f.estado === 'restituido' ? devolvido(s) : s.valor;
  return agrupar(db.saques.filter(doMes(mes))
    .filter((s) => !f.pessoaId || s.responsavelId === f.pessoaId)
    .filter((s) => !f.categoriaId || s.categoriaId === f.categoriaId)
    .map((s) => [s.categoriaId, val(s)]));
}

export function graficoReceitas(db, mes, f = {}) {
  return agrupar(db.receitas.filter(doMes(mes))
    .filter((r) => !f.pessoaId || r.responsavelId === f.pessoaId)
    .filter((r) => !f.categoriaId || r.categoriaId === f.categoriaId)
    .map((r) => [r.categoriaId, r.valor]));
}

/** % da renda por pessoa: despesas (pessoa efetiva) ÷ receitas do mês. */
export function pctRenda(db, mes) {
  return db.usuarios.map((u) => {
    const r = resumoHome(db, u.id, mes);
    return { userId: u.id, despesas: r.aPagar, receitas: r.aReceber, pct: r.pctRenda };
  });
}

// ---------------------------------------------------------------- ações (imutáveis)

/** Separar: valor sugerido = d.valor (editável). Passa a contar para quem separou. */
export function separar(d, porId, valor, em) {
  if (status(d) !== 'pendente') throw new Error('Só despesa pendente pode ser separada');
  if (!(valor > 0)) throw new Error('Valor deve ser maior que zero');
  return { ...d, separacao: { porId, valor, em } };
}

/** Pagar: valor sugerido = valor separado (editável). Pode ser maior: saldo fica negativo. */
export function pagar(d, valor, em) {
  if (status(d) !== 'separada') throw new Error('Separe antes de pagar');
  if (!(valor > 0)) throw new Error('Valor deve ser maior que zero');
  return { ...d, pagamento: { valor, em } };
}

/** Desfazer volta um passo: paga → separada → pendente. */
export function desfazer(d) {
  if (status(d) === 'paga') return { ...d, pagamento: null };
  if (status(d) === 'separada') return { ...d, separacao: null };
  throw new Error('Nada a desfazer');
}

/** Restituir: valor sugerido = falta (editável, para restituir parte). */
export function restituir(s, valor, em) {
  if (!(valor > 0)) throw new Error('Valor deve ser maior que zero');
  if (valor > falta(s)) throw new Error('Valor maior que o que falta restituir');
  return { ...s, restituicoes: [...s.restituicoes, { valor, em }] };
}

/** Parcelada: o valor informado é o TOTAL. Centavos que sobram vão para a ÚLTIMA parcela (decisão D4). */
export function parcelar(total, n) {
  const base = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? total - base * (n - 1) : base));
}

/** "Não finalizada" = pendente (nem separada nem paga). */
export const naoFinalizada = (d) => status(d) === 'pendente';

/**
 * Excluir ocorrência de série recorrente.
 * alcance 'esta': remove só esta (pode estar separada/paga: o saldo se ajusta sozinho).
 * alcance 'proximas': remove esta e as próximas da série que ainda estão pendentes.
 */
export function excluirDespesa(despesas, alvo, alcance) {
  if (alcance === 'esta' || !alvo.serieId) return despesas.filter((d) => d.id !== alvo.id);
  return despesas.filter((d) => !(d.id === alvo.id ||
    (d.serieId === alvo.serieId && d.data > alvo.data && naoFinalizada(d))));
}

// ---------------------------------------------------------------- categorias

export function lancamentosDaCategoria(db, categoriaId) {
  return [...db.despesas, ...db.receitas, ...db.saques].filter((x) => x.categoriaId === categoriaId).length;
}
export const podeExcluirCategoria = (db, categoriaId) => lancamentosDaCategoria(db, categoriaId) === 0;

/** Move TODOS os lançamentos (despesas, receitas e saques) de uma categoria para outra. */
export function moverLancamentos(db, de, para) {
  if (de === para) throw new Error('Escolha outra categoria');
  const mv = (x) => (x.categoriaId === de ? { ...x, categoriaId: para } : x);
  return { ...db, despesas: db.despesas.map(mv), receitas: db.receitas.map(mv), saques: db.saques.map(mv) };
}

// ---------------------------------------------------------------- formatação

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const formatarReais = (centavos) => brl.format(centavos / 100);
export const formatarPct = (p) => (p == null ? '—' : (p * 100).toFixed(1).replace('.', ',') + '%');

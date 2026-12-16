// Rode com: node --test reference/logica/dominio.test.mjs
// Os números esperados são os das telas de referência (dezembro/2026, hoje = 16/12).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from './dominio.mjs';
import * as K from './calculadora.mjs';

const db = JSON.parse(readFileSync(new URL('../../mock/seed.json', import.meta.url)));
const MES = '2026-12', HOJE = db.hoje;
const d = (id) => db.despesas.find((x) => x.id === id);
const s = (id) => db.saques.find((x) => x.id === id);

test('saldo reservado e sua composição', () => {
  assert.equal(L.saldo(db), 83740); // R$ 837,40
  const c = L.composicaoSaldo(db);
  assert.deepEqual(c, { separadoAguardando: 115000, saquesARestituir: 35000, sobrasDeContasPagas: 3740 });
  assert.equal(c.separadoAguardando - c.saquesARestituir + c.sobrasDeContasPagas, L.saldo(db));
});

test('estado, atraso e pessoa efetiva', () => {
  assert.equal(L.status(d('luz')), 'pendente');
  assert.equal(L.status(d('gas')), 'separada');
  assert.equal(L.status(d('aluguel')), 'paga');
  assert.equal(L.atrasada(d('luz'), HOJE), true);
  assert.equal(L.atrasada(d('gas'), HOJE), true); // separada e vencida
  assert.equal(L.atrasada(d('streaming'), HOJE), false);
  assert.equal(L.atrasada(d('aluguel'), HOJE), false); // paga nunca atrasa
  assert.equal(L.pessoaEfetiva(d('gas')), 'userA'); // responsável UserB, separado por UserA
  assert.equal(L.pessoaEfetiva(d('agua')), 'userB');
});

test('card principal e rodapé da Home de UserA', () => {
  const r = L.resumoHome(db, 'userA', MES);
  assert.equal(r.aPagar, 336590);
  assert.equal(r.aReceber, 650000);
  assert.equal(r.sobraDoMes, 313410);
  assert.equal(L.formatarPct(r.pctRenda), '51,8%');
  assert.equal(r.separado, 25000);
  assert.equal(r.esperandoSeparacao, 71590);
  assert.equal(r.pago, 240000);
  assert.equal(r.separado + r.esperandoSeparacao + r.pago, r.aPagar);
});

test('card principal da Home de UserB', () => {
  const r = L.resumoHome(db, 'userB', MES);
  assert.deepEqual([r.aPagar, r.aReceber, r.separado, r.esperandoSeparacao, r.pago], [176400, 600000, 90000, 18400, 68000]);
  assert.equal(L.formatarPct(r.pctRenda), '29,4%');
});

test('lista Contas a pagar: atrasadas primeiro, depois vencimento, saques no fim', () => {
  const ids = L.contasAPagar(db, 'userA', MES, HOJE).map((x) => x.item.id);
  assert.deepEqual(ids, ['luz', 'gas', 'sofa', 'streaming', 'internet', 'farmacia']);
  const idsB = L.contasAPagar(db, 'userB', MES, HOJE).map((x) => x.item.id);
  assert.deepEqual(idsB, ['agua', 'pet', 'mercado', 'presente']);
});

test('totais da Gestão e separado por pessoa', () => {
  assert.deepEqual(L.totaisGestao(db, MES), {
    receitas: 1250000, despesas: 512990, despesasPagas: 308000, despesasAbertas: 204990,
    saques: 50000, saquesRestituido: 15000, saquesFalta: 35000,
  });
  assert.deepEqual(L.separadoPorPessoa(db), { userA: 25000, userB: 90000 });
});

test('gráficos por categoria e filtros de saque', () => {
  assert.deepEqual(L.graficoDespesas(db, MES).map((x) => [x.categoriaId, x.valor]),
    [['moradia', 308000], ['mercado', 90000], ['contas', 55500], ['moveis', 45000], ['pets', 8900], ['lazer', 5590]]);
  assert.deepEqual(L.graficoSaques(db, MES, { estado: 'pendente' }), [{ categoriaId: 'presentes', valor: 30000 }, { categoriaId: 'saude', valor: 5000 }]);
  assert.deepEqual(L.graficoSaques(db, MES, { estado: 'restituido' }), [{ categoriaId: 'saude', valor: 15000 }]);
  assert.equal(L.graficoDespesas(db, MES, { status: 'paga' }).length, 1);
  assert.deepEqual(L.pctRenda(db, MES).map((p) => L.formatarPct(p.pct)), ['51,8%', '29,4%']);
});

test('ações mexem no saldo como esperado', () => {
  const base = L.saldo(db);
  const com = (despesas = db.despesas, saques = db.saques) => L.saldo({ ...db, despesas, saques });
  const troca = (lista, novo) => lista.map((x) => (x.id === novo.id ? novo : x));
  // separar Luz (estimativa R$ 210,00): saldo sobe
  assert.equal(com(troca(db.despesas, L.separar(d('luz'), 'userA', 21000, HOJE))), base + 21000);
  // separar R$ 120 e pagar R$ 115 deixa R$ 5
  assert.equal(com(troca(db.despesas, L.pagar(d('internet'), 11500, HOJE))), base - 11500);
  assert.equal(L.composicaoSaldo({ ...db, despesas: troca(db.despesas, L.pagar(d('internet'), 11500, HOJE)) }).sobrasDeContasPagas, 3740 + 500);
  // pagar mais do que separou é permitido (saldo pode ficar negativo)
  assert.doesNotThrow(() => L.pagar(d('gas'), 999999, HOJE));
  // desfazer volta um passo por vez
  assert.equal(L.status(L.desfazer(d('aluguel'))), 'separada');
  assert.equal(L.status(L.desfazer(d('gas'))), 'pendente');
  assert.equal(L.pessoaEfetiva(L.desfazer(d('gas'))), 'userB');
  assert.throws(() => L.desfazer(d('luz')));
  assert.throws(() => L.pagar(d('luz'), 100, HOJE)); // precisa separar antes
  // restituição parcial
  const r = L.restituir(s('farmacia'), 2500, HOJE);
  assert.equal(L.falta(r), 2500);
  assert.equal(com(undefined, troca(db.saques, r)), base + 2500);
  assert.throws(() => L.restituir(s('farmacia'), 6000, HOJE));
});

test('parcelas e exclusão com alcance', () => {
  assert.deepEqual(L.parcelar(450000, 10), Array(10).fill(45000));
  assert.deepEqual(L.parcelar(10000, 3), [3333, 3333, 3334]);
  const so = L.excluirDespesa(db.despesas, d('streaming'), 'esta');
  assert.ok(so.find((x) => x.id === 'streaming-jan'));
  const prox = L.excluirDespesa(db.despesas, d('streaming'), 'proximas');
  assert.ok(!prox.find((x) => x.id === 'streaming') && !prox.find((x) => x.id === 'streaming-jan'));
  // excluir uma despesa paga é permitido e o saldo se ajusta sozinho
  const semAluguel = L.excluirDespesa(db.despesas, d('aluguel'), 'esta');
  assert.equal(L.saldo({ ...db, despesas: semAluguel }), L.saldo(db)); // separou 2400 e pagou 2400
});

test('excluir categoria exige mover os lançamentos antes', () => {
  assert.equal(L.podeExcluirCategoria(db, 'moveis'), false);
  const movido = L.moverLancamentos(db, 'moveis', 'moradia');
  assert.equal(L.podeExcluirCategoria(movido, 'moveis'), true);
  assert.equal(L.lancamentosDaCategoria(movido, 'moradia'), L.lancamentosDaCategoria(db, 'moradia') + L.lancamentosDaCategoria(db, 'moveis'));
});

test('calculadora do valor', () => {
  assert.equal(K.formatarExpressao('1200+3300'), '1.200 + 3.300');
  assert.equal(K.resultadoEmCentavos('1200+3300'), 450000);
  assert.equal(K.calcular('100+20*3'), 160);
  let e = '';
  for (const t of ['4', '5', '0', '.', '9', '9', '9', '*', '2', '=']) e = K.pressionar(e, t);
  assert.equal(e, '901.98'); // 450,99 × 2 (a terceira casa decimal é ignorada)
  assert.equal(K.pressionar('12+', '*'), '12*'); // troca operador
  assert.equal(K.pressionar('', '+'), '');
  assert.equal(K.resultadoEmCentavos('10/0'), null);
  assert.equal(K.formatarExpressao('1234.5-34'), '1.234,5 − 34');
});

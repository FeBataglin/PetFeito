import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dashboard, matches, status } from '../src/app/features/master/master-overview.ts';

const today = '2026-01-03';
const base = {
  slug: 'amigo',
  nome: 'Amigo',
  ativa: true,
  suspensa: false,
  configurada: true,
  email: 'teste@example.invalid',
  pets: 3,
  tutores: 2,
  movimento: [],
};

for (const n of [7, 30, 90]) {
  test('Janela de ' + n + ' dias inclui hoje, exclui o futuro e compara períodos disjuntos', () => {
    const loja = {
      ...base,
      movimento: [
        [-1, 0, 0, 9],
        [0, 1, 2, 1],
        [n - 1, 2, 0, 2],
        [n, 1, 1, 1],
        [n * 2 - 1, 4, 0, 0],
        [n * 2, 12, 0, 0],
      ],
    };
    const p = dashboard([loja], today, n, false);
    assert.deepEqual(p.current, { total: 8, done: 3, cancelled: 2, open: 3 });
    assert.deepEqual(p.previous, { total: 7, done: 5, cancelled: 1, open: 1 });
    assert.equal(p.chart.length, n === 90 ? 15 : n);
    assert.equal(
      p.chart.reduce((a, c) => a + c.total, 0),
      p.current.total,
    );
    assert.equal(p.chart[0].total, 4);
    assert.equal(p.chart.at(-1).total, 4);
    assert.equal(p.portfolio[0].overdue, 2);
    if (n === 7) assert.equal(p.range, '28/12 a 03/01');
  });
}

test('Demonstração respeita a seleção em indicadores, lojas e atividade', () => {
  const lojas = [base, { ...base, slug: 'petfeito-demo', movimento: [[2, 4, 0, 0]] }];
  const real = dashboard(lojas, today, 30, false),
    all = dashboard(lojas, today, 30, true);
  assert.equal(real.active, 1);
  assert.equal(real.top.length, 0);
  assert.equal(real.tutores, 2);
  assert.equal(real.pets, 3);
  assert.equal(all.active, 2);
  assert.equal(all.top[0].slug, 'petfeito-demo');
  assert.equal(all.current.total, 4);
  assert.equal(dashboard([], today, 7, false).current.total, 0);
});
test('Indicadores de atenção e filtros do diretório retornam as mesmas lojas', () => {
  const lojas = [
    base,
    { ...base, ativa: false, email: null },
    { ...base, configurada: false },
    { ...base, suspensa: true },
    { ...base, ativa: false, expira: '2020-01-01' },
    { ...base, movimento: [[0, 1, 1, 0]] },
    { ...base, movimento: [[3, 0, 3, 1]] },
  ];
  const p = dashboard(lojas, today, 7, false);
  assert.equal(
    p.counts.reduce((n, c) => n + c.count, 0),
    lojas.length,
  );
  assert.equal(status(lojas[3]), 'Suspensa');
  assert.equal(status(lojas[4]), 'Convite expirado');
  assert.equal(p.actions.length, 6);
  for (const a of p.actions) {
    assert.equal(a.count, 1, a.label);
    assert.equal(a.count, p.portfolio.filter((s) => matches(s, a.label)).length);
  }
  assert.equal(p.top[0].cancelled, 3);
});

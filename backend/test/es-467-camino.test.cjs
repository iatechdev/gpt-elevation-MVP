// ES-467 · cálculo puro del estado de los 4 pasos (sin base de datos).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSteps } = require('../utils/camino');

const run = (resume, talk, map, delivery = 'none') => buildSteps({ resume, talk, map, delivery });
const states = (out) => out.steps.map((s) => s.state);

test('primera vez: el paso 1 en curso y los demás pendientes, cada uno con el paso del que depende', () => {
  const out = run('none', 'none', 'none');
  assert.deepEqual(out, { next: 'resume', steps: [
    { key: 'resume', state: 'now', reason: null },
    { key: 'talk', state: 'pending', reason: 'waits_for_resume' },
    { key: 'map', state: 'pending', reason: 'waits_for_talk' },
    { key: 'delivery', state: 'pending', reason: 'waits_for_map' },
  ] });
});

test('con hoja: sigue Hablar; con hoja y conversación: sigue Mapa; con mapa: sigue Entrega', () => {
  assert.deepEqual(states(run('done', 'none', 'none')), ['done', 'now', 'pending', 'pending']);
  assert.deepEqual(states(run('done', 'done', 'none')), ['done', 'done', 'now', 'pending']);
  assert.deepEqual(states(run('done', 'done', 'done')), ['done', 'done', 'done', 'now']);
  assert.equal(run('done', 'done', 'done').next, 'delivery');
});

test('hoja sin nada confirmado: el paso 1 sigue en curso con motivo y Hablar queda bloqueado con motivo', () => {
  const out = run('nothing_confirmed', 'none', 'none');
  assert.deepEqual(states(out), ['now', 'blocked', 'pending', 'pending']);
  assert.equal(out.steps[0].reason, 'nothing_confirmed');
  assert.equal(out.steps[1].reason, 'nothing_confirmed');
  assert.equal(out.next, 'resume');
});

test('cuentas anteriores al camino: un paso posterior listo se muestra listo y el actual es el primero que falta', () => {
  const out = run('none', 'done', 'done');
  assert.deepEqual(states(out), ['now', 'done', 'done', 'pending']);
  assert.equal(out.next, 'resume');
});

test('camino terminado: todo listo y no hay siguiente paso', () => {
  const out = run('done', 'done', 'done', 'done');
  assert.deepEqual(states(out), ['done', 'done', 'done', 'done']);
  assert.equal(out.next, null);
});

test('nunca hay más de un paso en curso', () => {
  for (const a of ['none', 'nothing_confirmed', 'done']) for (const b of ['none', 'done']) for (const c of ['none', 'done']) for (const d of ['none', 'done']) {
    assert.ok(states(run(a, b, c, d)).filter((s) => s === 'now').length <= 1);
  }
});

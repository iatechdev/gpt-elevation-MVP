// ES-467 · cálculo puro del estado de los pasos del camino (sin base de datos). ES-513: ahora son 5 (Hoja de vida, Hablar, Mapa, Dirección, Entrega).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSteps, KEYS } = require('../utils/camino');

const run = (resume, talk, map, direction = 'none', delivery = 'none') => buildSteps({ resume, talk, map, direction, delivery });
const states = (out) => out.steps.map((s) => s.state);

test('el camino tiene 5 pasos y «Dirección» va entre Mapa y Entrega', () => {
  assert.deepEqual(KEYS, ['resume', 'talk', 'map', 'direction', 'delivery']);
});

test('primera vez: el paso 1 en curso y los demás pendientes, cada uno con el paso del que depende', () => {
  const out = run('none', 'none', 'none');
  assert.deepEqual(out, { next: 'resume', steps: [
    { key: 'resume', state: 'now', reason: null },
    { key: 'talk', state: 'pending', reason: 'waits_for_resume' },
    { key: 'map', state: 'pending', reason: 'waits_for_talk' },
    { key: 'direction', state: 'pending', reason: 'waits_for_map' },
    { key: 'delivery', state: 'pending', reason: 'waits_for_direction' },
  ] });
});

test('con hoja: sigue Hablar; con hoja y conversación: sigue Mapa; con mapa: sigue Dirección; decidida la dirección: sigue Entrega', () => {
  assert.deepEqual(states(run('done', 'none', 'none')), ['done', 'now', 'pending', 'pending', 'pending']);
  assert.deepEqual(states(run('done', 'done', 'none')), ['done', 'done', 'now', 'pending', 'pending']);
  assert.deepEqual(states(run('done', 'done', 'done')), ['done', 'done', 'done', 'now', 'pending']);
  assert.equal(run('done', 'done', 'done').next, 'direction');
  assert.deepEqual(states(run('done', 'done', 'done', 'done')), ['done', 'done', 'done', 'done', 'now']);
  assert.equal(run('done', 'done', 'done', 'done').next, 'delivery');
});

test('Entrega espera a «Dirección»: sin decidir queda pendiente, con el motivo waits_for_direction', () => {
  const out = run('done', 'done', 'done', 'none');
  assert.equal(out.steps[4].state, 'pending'); assert.equal(out.steps[4].reason, 'waits_for_direction');
});

test('hoja sin nada confirmado: el paso 1 sigue en curso con motivo y Hablar queda bloqueado con motivo', () => {
  const out = run('nothing_confirmed', 'none', 'none');
  assert.deepEqual(states(out), ['now', 'blocked', 'pending', 'pending', 'pending']);
  assert.equal(out.steps[0].reason, 'nothing_confirmed');
  assert.equal(out.steps[1].reason, 'nothing_confirmed');
  assert.equal(out.next, 'resume');
});

test('cuentas anteriores al camino: un paso posterior listo se muestra listo y el actual es el primero que falta', () => {
  const out = run('none', 'done', 'done');
  assert.deepEqual(states(out), ['now', 'done', 'done', 'pending', 'pending']);
  assert.equal(out.next, 'resume');
  // quien ya descargó su hoja antes de existir «Dirección» sigue viendo la entrega lista (no se le quita nada)
  const old = run('done', 'done', 'done', 'none', 'done');
  assert.deepEqual(states(old), ['done', 'done', 'done', 'now', 'done']);
  assert.equal(old.next, 'direction');
});

test('camino terminado: todo listo y no hay siguiente paso', () => {
  const out = run('done', 'done', 'done', 'done', 'done');
  assert.deepEqual(states(out), ['done', 'done', 'done', 'done', 'done']);
  assert.equal(out.next, null);
});

test('nunca hay más de un paso en curso', () => {
  for (const a of ['none', 'nothing_confirmed', 'done']) for (const b of ['none', 'done']) for (const c of ['none', 'done']) for (const d of ['none', 'done']) for (const e of ['none', 'done']) {
    assert.ok(states(run(a, b, c, d, e)).filter((s) => s === 'now').length <= 1);
  }
});

// ES-552 · buildSteps: la dirección «por revisar» no es un paso hecho (pura, sin base).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSteps, gateDirection } = require('../utils/camino');

test('direction for_review: el paso es el actual, con motivo, y nunca «done»', () => {
  const { steps, next } = buildSteps(gateDirection({ resume: 'done', talk: 'done', map: 'done', direction: 'for_review', delivery: 'none' }));
  assert.deepEqual(steps[3], { key: 'direction', state: 'now', reason: 'for_review' });
  assert.equal(next, 'direction');
  assert.equal(steps[4].state, 'pending');
});
test('direction for_review con un paso anterior sin hacer: tampoco aparece hecho', () => {
  const { steps } = buildSteps(gateDirection({ resume: 'done', talk: 'done', map: 'none', direction: 'for_review', delivery: 'none' }));
  assert.notEqual(steps[3].state, 'done');
});
test('un PDF ya generado sigue «hecho» en Entrega', () => {
  const { steps } = buildSteps({ resume: 'done', talk: 'done', map: 'done', direction: 'for_review', delivery: 'done' });
  assert.equal(steps[4].state, 'done'); assert.equal(steps[3].reason, 'for_review');
});

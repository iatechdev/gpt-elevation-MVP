// ES-552 · buildSteps: la dirección «por revisar» no es un paso hecho (pura, sin base).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSteps, gateDirection, gateDelivery } = require('../utils/camino');

test('direction for_review: el paso es el actual, con motivo, y nunca «done»', () => {
  const { steps, next } = buildSteps(gateDirection({ resume: 'done', talk: 'done', map: 'done', direction: 'for_review', delivery: 'none' }));
  assert.deepEqual(steps[3], { key: 'direction', state: 'review', reason: 'for_review' }); // ES-558: estado propio
  assert.equal(next, 'direction');
  assert.equal(steps[4].state, 'pending');
});
test('direction for_review con un paso anterior sin hacer: tampoco aparece hecho', () => {
  const { steps } = buildSteps(gateDirection({ resume: 'done', talk: 'done', map: 'none', direction: 'for_review', delivery: 'none' }));
  assert.notEqual(steps[3].state, 'done');
});
test('ES-558: con la dirección por revisar, un PDF ya generado NO deja Entrega «hecha»; al resolver vuelve', () => {
  const sig = { resume: 'done', talk: 'done', map: 'done', direction: 'for_review', delivery: 'done' };
  const { steps, next } = buildSteps(gateDelivery(gateDirection(sig)));
  assert.deepEqual(steps[4], { key: 'delivery', state: 'review', reason: 'for_review' }); assert.equal(next, 'direction'); // el actual es el primero sin hacer
  assert.equal(buildSteps(gateDelivery(gateDirection({ ...sig, direction: 'done' }))).steps[4].state, 'done');
  assert.equal(buildSteps(gateDelivery(gateDirection({ ...sig, delivery: 'none' }))).steps[4].state, 'pending'); // sin PDF no hay nada que revisar
});
test('buildSteps sin pasar por gateDelivery no cambia Entrega (la regla vive en una sola función)', () => {
  const { steps } = buildSteps({ resume: 'done', talk: 'done', map: 'done', direction: 'for_review', delivery: 'done' });
  assert.equal(steps[4].state, 'done'); assert.equal(steps[3].reason, 'for_review');
});

// ES-470 · techo de nivel por respaldos (función pura). Valores del piloto SIN validar con datos: ver LEVEL_RULES en utils/skillMap.js.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'x'.repeat(48);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ceilingFrom, LEVEL_RULES } = require('../utils/skillMap');

const card = (evidenceId, over = {}) => ({ evidenceId, version: 1, payload: { responsibility: { text: 'mío' }, actions: [{ text: 'hice' }], ...over } });
const groups = (pairs = []) => new Map(pairs);
const max = (cited, g) => ceilingFrom(cited, g).max;

test('sin respaldos no hay nivel; un respaldo con lo que hizo ella llega a 2; sin acciones propias, a 1', () => {
  assert.equal(max([], groups()), 0);
  assert.equal(max([card(1)], groups()), 2);
  assert.equal(max([card(1, { actions: undefined })], groups()), 1);
  assert.equal(max([card(1, { responsibility: undefined })], groups()), 1);
});

test('dos experiencias distintas llegan a 3; dos del mismo grupo cuentan como una', () => {
  assert.equal(max([card(1), card(2)], groups()), 3);
  assert.equal(max([card(1), card(2)], groups([[1, 1], [2, 1]])), 2);
  assert.equal(max([card(1), card(2), card(3)], groups([[1, 1], [2, 1], [3, 3]])), 3);
});

test('el 4 pide tres experiencias distintas Y una declaración de que lidera o enseña; sin ella el tope es 3', () => {
  assert.equal(max([card(1), card(2), card(3)], groups()), 3);
  assert.equal(max([card(1), card(2), card(3, { autonomy: 'leads' })], groups()), 4);
  assert.equal(max([card(1), card(2, { autonomy: 'leads' })], groups()), 3); // lidera, pero solo dos experiencias
  assert.equal(max([card(1), card(2), card(3, { autonomy: 'autonomous' })], groups()), 3);
  assert.equal(max([card(1), card(2), card(3, { autonomy: 'leads' })], groups([[1, 1], [2, 1], [3, 3]])), 3); // tres tarjetas, dos experiencias
});

test('las cifras del piloto están en una sola constante congelada', () => {
  assert.deepEqual(LEVEL_RULES, { distinctForLevel3: 2, distinctForLevel4: 3 });
  assert.ok(Object.isFrozen(LEVEL_RULES));
});

// ES-526 · «Hablar»: tope de respuestas, rotación del foco por experiencia (servidor) y piso de presupuesto. Piezas puras; el flujo HTTP real está en integration/es-526-postgres.cjs.
process.env.JWT_SECRET ??= 'x'.repeat(40); process.env.DATA_ENCRYPTION_KEY ??= 'a'.repeat(64);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { MAX_TALK_ANSWERS, FOCUS_EVERY, LIMIT_REPLY, talkReserveTokens, focusExperience, READY_ANSWERS } = require('../utils/guidedTalk');

const job = (id, role) => ({ id, kind: 'experience', value: { role, organization: `Org ${id}` } });
const facts = [{ id: 9, kind: 'skill', value: { name: 'Excel' } }, job(5, 'B'), job(2, 'A'), job(8, 'C')];

test('constantes: tope 12, foco cada 3, y el tope no baja del avance que marca «listo para el mapa»', () => {
  assert.equal(MAX_TALK_ANSWERS, 12); assert.equal(FOCUS_EVERY, 3); assert.ok(MAX_TALK_ANSWERS > READY_ANSWERS);
});

test('rotación: cada 3 respuestas toca la siguiente experiencia confirmada, en orden estable de id; da la vuelta; sin experiencias no hay foco', () => {
  const roles = [0, 1, 2, 3, 4, 5, 6, 8, 9, 11].map((n) => focusExperience(facts, n).value.role);
  assert.deepEqual(roles, ['A', 'A', 'A', 'B', 'B', 'B', 'C', 'C', 'A', 'A']);
  assert.equal(focusExperience([{ id: 1, kind: 'skill', value: {} }], 4), null);
  assert.equal(focusExperience([job(1, 'Única')], 7).value.role, 'Única');
});

test('piso: AI_TALK_RESERVE_TOKENS configurable (60.000 por defecto; valores inválidos vuelven al defecto)', () => {
  assert.equal(talkReserveTokens({}), 60000); assert.equal(talkReserveTokens({ AI_TALK_RESERVE_TOKENS: '90000' }), 90000);
  assert.equal(talkReserveTokens({ AI_TALK_RESERVE_TOKENS: '0' }), 0);
  for (const bad of ['-1', 'abc', '', '1e99']) assert.equal(talkReserveTokens({ AI_TALK_RESERVE_TOKENS: bad }), 60000, bad);
});

test('mensajes fijos ES/EN: salida al Mapa, sin prometer empleo ni cifras', () => {
  for (const kind of ['cap', 'reserved']) for (const lang of ['es', 'en']) {
    const text = LIMIT_REPLY[kind][lang];
    assert.match(text, /mapa|map/i); assert.equal(/\d/.test(text), false); assert.equal(/empleo|job offer|garant|guarantee/i.test(text), false);
  }
});

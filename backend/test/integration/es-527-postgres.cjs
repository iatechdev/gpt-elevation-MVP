// ES-527 · el paso 4 «Dirección» no aparece hecho sin los pasos 1–3 (PostgreSQL REAL + server.js REAL + IA doble; 0 IA real).
//   ES527_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54513/postgres node --test test/integration/es-527-postgres.cjs
// @pg-env ES527_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54513/postgres
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startRealApi } = require('../support/realApi.cjs');

test('ES-527 camino: «Seguir sin dirección» no completa el paso 4 sin 1–3 (PostgreSQL + HTTP)', { timeout: 300000 }, async (t) => {
  const { http, mkUser } = await startRealApi(t, { envVar: 'ES527_TEST_DATABASE_URL', prefix: 'es527' });
  const facts = require('../../utils/resumeFacts');
  const states = async (who) => (await http(who, 'GET', '/api/user/camino')).body.steps.map((s) => `${s.key}:${s.state}`);

  await t.test('caso 1 (reproducido): persona nueva decide «sin dirección» → el 4 NO sale hecho, la decisión se conserva y Entrega sigue pendiente (no bloqueada)', async () => {
    const who = await mkUser('user');
    assert.deepEqual(await states(who), ['resume:now', 'talk:pending', 'map:pending', 'direction:pending', 'delivery:pending']);
    const skip = await http(who, 'POST', '/api/skill-map/directions/skip', {});
    assert.equal(skip.status, 200); assert.equal(skip.body.decided, true);
    assert.deepEqual(await states(who), ['resume:now', 'talk:pending', 'map:pending', 'direction:pending', 'delivery:pending']);
    const again = await http(who, 'POST', '/api/skill-map/directions/skip', {}); assert.equal(again.status, 200, 'skip sigue permitido');
  });

  await t.test('con la hoja confirmada pero sin Hablar ni Mapa tampoco se completa el 4', async () => {
    const who = await mkUser('user');
    await facts.addFact(who.id, { requestId: `es527-fact-${who.id}`, kind: 'experience', value: { role: 'Cargo', organization: 'Empresa', startYear: 2015, endYear: 2018 } });
    await http(who, 'POST', '/api/skill-map/directions/skip', {});
    assert.deepEqual(await states(who), ['resume:done', 'talk:now', 'map:pending', 'direction:pending', 'delivery:pending']);
  });

  await t.test('la decisión de una persona no afecta a otra (la entrega ya hecha se conserva: prueba unitaria)', async () => {
    const a = await mkUser('user'); const b = await mkUser('user');
    await http(a, 'POST', '/api/skill-map/directions/skip', {});
    assert.equal((await states(b))[3], 'direction:pending');
  });
});

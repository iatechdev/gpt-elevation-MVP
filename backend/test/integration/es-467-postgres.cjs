// ES-467 · GET /api/user/camino: el estado sale de los datos de la persona dueña y de nadie más (A/B), solo rol persona, solo lectura. PostgreSQL REAL + server.js REAL, datos sintéticos.
//   ES467_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54467/postgres node --test test/integration/es-467-postgres.cjs
// @pg-env ES467_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54467/postgres
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startRealApi } = require('../support/realApi.cjs');

test('ES-467 PostgreSQL + HTTP: estado del camino por propietario', { timeout: 600000 }, async (t) => {
  const { http, mkUser } = await startRealApi(t, { envVar: 'ES467_TEST_DATABASE_URL', prefix: 'es467' });
  const a = await mkUser('user'); const b = await mkUser('user');
  const ParticipantResume = require('../../ParticipantResume'); const ChatTurn = require('../../ChatTurn'); const SkillAssessment = require('../../SkillAssessment');
  const get = async (who) => { const out = await http(who, 'GET', '/api/user/camino'); assert.equal(out.status, 200, JSON.stringify(out.body)); return out.body; };
  const states = async (who) => (await get(who)).steps.map((s) => s.state);
  const idOf = (who) => who.id;
  const { encriptarV2 } = require('../../utils/crypto');
  const turn = (who, requestId, status, mode = 'guided') => ChatTurn.create({ UserId: idOf(who), requestId, status, mode, userContent: encriptarV2(`respuesta sintética ${requestId}`) });
  const talked = async (who, prefix) => { for (let i = 0; i < require('../../utils/guidedTalk').READY_ANSWERS; i += 1) await turn(who, `${prefix}-${i}`, 'completed'); };
  const Evidence = require('../../Evidence'); const EvidenceVersion = require('../../EvidenceVersion');
  // ES-470: el paso 3 pide una capacidad CON NIVEL cuyo respaldo sigue vigente; cada evaluación sintética cita una evidencia confirmada propia.
  const backing = async (who, requestId) => { const ev = await Evidence.create({ UserId: idOf(who), currentVersion: 1 }); await EvidenceVersion.create({ EvidenceId: ev.id, UserId: idOf(who), version: 1, status: 'confirmed', authoring: 'person', payload: encriptarV2(JSON.stringify({ title: 'Respaldo sintético' })), origins: [], hasChatOrigin: false, requestId: 'ev-' + requestId }); return [{ evidenceId: ev.id, version: 1 }]; };
  const assessment = async (who, requestId, status) => SkillAssessment.create({ UserId: idOf(who), skillKey: 'sintetica', track: 'self', level: 1, state: 'initial', catalogVersion: 1, rubricHash: 'x'.repeat(64), evidenceRefs: await backing(who, requestId), confidence: 'low', confidenceReasonCode: 'x', confidenceRuleVersion: 1, status, requestId });

  await t.test('sin sesión: 401', async () => {
    assert.equal((await http(null, 'GET', '/api/user/camino')).status, 401);
  });

  await t.test('roles que no son persona: 403', async () => {
    for (const role of ['therapist', 'admin', 'board']) assert.equal((await http(await mkUser(role), 'GET', '/api/user/camino')).status, 403, role);
  });

  await t.test('persona nueva: paso 1 en curso', async () => {
    const out = await get(a);
    assert.deepEqual(out.steps.map((s) => s.state), ['now', 'pending', 'pending', 'pending', 'pending']);
    assert.equal(out.next, 'resume');
  });

  await t.test('ES-468: con hoja y nada confirmado el paso 1 sigue en curso y Hablar queda bloqueado', async () => {
    await ParticipantResume.create({ UserId: idOf(a), version: 1, size: 1, sha256: 'a'.repeat(64), data: Buffer.from('x') });
    assert.deepEqual((await get(a)).steps.slice(0, 2), [{ key: 'resume', state: 'now', reason: 'nothing_confirmed' }, { key: 'talk', state: 'blocked', reason: 'nothing_confirmed' }]);
    const facts = require('../../utils/resumeFacts');
    await facts.recordSuggestions(idOf(a), { declaredSkills: [{ name: 'Capacidad sintética' }] }, 1);
    assert.deepEqual(await states(a), ['now', 'blocked', 'pending', 'pending', 'pending'], 'lo sugerido no cuenta');
  });

  await t.test('un dato confirmado de A hace avanzar a A y a nadie más; si lo quita, vuelve a bloquearse', async () => {
    const facts = require('../../utils/resumeFacts');
    const [fact] = (await facts.listFacts(idOf(a))).facts;
    const confirmed = await facts.changeFact(idOf(a), fact.id, { action: 'confirm', expectedVersion: fact.version });
    assert.deepEqual(await states(a), ['done', 'now', 'pending', 'pending', 'pending']);
    assert.deepEqual(await states(b), ['now', 'pending', 'pending', 'pending', 'pending']);
    await facts.changeFact(idOf(a), fact.id, { action: 'remove', expectedVersion: confirmed.fact.version });
    assert.deepEqual(await states(a), ['now', 'blocked', 'pending', 'pending', 'pending']);
    await facts.addFact(idOf(a), { requestId: 'sintetico-467', kind: 'achievement', value: { text: 'Logro sintético' } });
    assert.deepEqual(await states(a), ['done', 'now', 'pending', 'pending', 'pending']);
  });

  await t.test('ES-469: solo cuentan las respuestas de la conversación guiada, respondidas y suficientes, y solo para su dueña', async () => {
    await turn(a, 'p1', 'pending'); await turn(a, 'f1', 'failed'); await turn(a, 'libre', 'completed', null); await turn(a, 'c0', 'completed'); await talked(b, 'c-b');
    assert.deepEqual(await states(a), ['done', 'now', 'pending', 'pending', 'pending']);
    assert.deepEqual(await states(b), ['now', 'done', 'pending', 'pending', 'pending']);
    await talked(a, 'c1');
    assert.deepEqual(await states(a), ['done', 'done', 'now', 'pending', 'pending']);
  });

  await t.test('solo una evaluación vigente completa el mapa', async () => {
    await assessment(a, 's-old', 'superseded');
    assert.deepEqual(await states(a), ['done', 'done', 'now', 'pending', 'pending']);
    await assessment(a, 's-now', 'current');
    assert.deepEqual(await states(a), ['done', 'done', 'done', 'now', 'pending']);
    assert.equal((await get(a)).next, 'direction'); // ES-513: tras el Mapa sigue «Dirección»
    assert.deepEqual(await states(b), ['now', 'done', 'pending', 'pending', 'pending']);
  });

  await t.test('un id ajeno en la consulta no cambia de quién se lee', async () => {
    const out = await http(b, 'GET', `/api/user/camino?userId=${idOf(a)}&UserId=${idOf(a)}`);
    assert.equal(out.status, 200);
    assert.deepEqual(out.body.steps.map((s) => s.state), ['now', 'done', 'pending', 'pending', 'pending']);
  });

  await t.test('solo lectura: no hay escritura en esta ruta', async () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.ok([404, 405].includes((await http(a, method, '/api/user/camino', {})).status), method);
  });
});

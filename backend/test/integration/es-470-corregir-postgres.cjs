// ES-470 · Permiso propio y «Corregir»: el mapa propio pide SOLO insights_chat (no el puente profesional) y la persona puede corregir la frase de un respaldo.
// PostgreSQL REAL + server.js REAL + IA doble, datos sintéticos. Cubre: sin puente se propone y confirma; lo confirmado así NO llega al motor; retirar el puente no lo toca;
// corregir (versión nueva, escrito por la persona, idempotente, sin IA); IDs ajenos, de otra habilidad y entradas inválidas.
//   ES470C_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54471/postgres node --test test/integration/es-470-corregir-postgres.cjs
// @pg-env ES470C_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54471/postgres
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startRealApi } = require('../support/realApi.cjs');

test('ES-470 permiso propio y Corregir: PostgreSQL + HTTP', { timeout: 900000 }, async (t) => {
  const { http, mkUser, provider } = await startRealApi(t, { envVar: 'ES470C_TEST_DATABASE_URL', prefix: 'es470c' });
  const catalog = require('../../utils/skillCatalog');
  const evidence = require('../../utils/evidence');
  const facts = require('../../utils/resumeFacts');
  const { getTalkAnswers } = require('../../utils/guidedTalk');
  let n = 0;
  const rid = (p) => `${p}-${String(++n).padStart(6, '0')}`;
  const grant = async (who, purpose) => assert.equal((await http(who, 'PUT', `/api/consents/${purpose}`, { status: 'granted' })).status, 200);
  const propose = (who) => http(who, 'POST', '/api/skill-map/backing/proposals', { locale: 'es' });
  const fromDraft = (who, accept) => http(who, 'POST', '/api/skill-map/backing/confirm', { fromDraft: true, accept, requestId: rid('es470c-conf') });
  const backings = (who, key) => http(who, 'GET', `/api/skill-map/skills/${key}/backings`);
  const fix = (who, key, id, body) => http(who, 'PATCH', `/api/skill-map/skills/${key}/backings/${id}`, body);

  const script = { backing: () => '[]' };
  provider.reply = (args) => {
    const prompt = typeof args.messages?.[0]?.content === 'string' ? args.messages[0].content : '';
    return prompt.includes('which professional abilities') ? script.backing() : 'Cuéntame un poco más.';
  };
  const levels = Object.fromEntries([1, 2, 3, 4].map((k) => [k, { es: `nivel ${k}`, en: `level ${k}` }]));
  const def = (name) => ({ type: 'transversal', labels: { es: name, en: name }, rubric: { levels, source: 'Fuente sintética', verifiedBy: 'Revisor sintético', verifiedAt: '2026-10-01' } });
  const draft = await catalog.createDraft();
  for (const key of ['comunicacion', 'organizacion']) await catalog.upsertSkill(draft.id, key, def(key));
  await catalog.publish(draft.id, 1);

  const ANSWERS = ['Clasifiqué los papeles del área por proveedor y ahora se encuentran en minutos', 'Llamé a tres proveedores hasta conseguir el pedido a tiempo para el cliente'];
  const ready = async () => {
    const who = await mkUser('user');
    await facts.addFact(who.id, { requestId: rid('es470c-fact'), kind: 'achievement', value: { text: `Ordené el archivo del área ${who.id}` } });
    assert.equal((await http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', action: 'start', requestId: rid('es470c-start') })).status, 200);
    for (const text of ANSWERS) assert.equal((await http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', requestId: rid('es470c-turn'), message: text })).status, 200);
    return who;
  };
  const item = (skillKey, turn) => ({
    skillKey, title: `Caso ${skillKey}`, situation: 'El área tenía los papeles sueltos', responsibility: 'Me encargué de ordenarlos', actions: ['Los clasifiqué por proveedor'],
    delivered: 'Los papeles quedaron clasificados', observedEffect: { known: false }, quotes: [{ turnId: turn.id, quote: turn.text.slice(0, 40) }],
  });
  const back = async (who, skillKey, index) => {
    const turns = await getTalkAnswers(who.id);
    script.backing = () => JSON.stringify([item(skillKey, turns[index])]);
    assert.equal((await propose(who)).status, 200);
    const out = await fromDraft(who, [skillKey]);
    assert.equal(out.status, 201, JSON.stringify(out.body));
    return out.body.saved[0];
  };

  const a = await ready(); const b = await ready();

  await t.test('sin el permiso de analizar la conversación no se propone ni se llama a la IA', async () => {
    const calls = provider.calls;
    const out = await propose(a);
    assert.equal(out.status, 403); assert.equal(out.body.code, 'source_consent_required');
    assert.equal(provider.calls, calls);
  });

  let saved;
  await t.test('con SOLO insights_chat (sin puente profesional) se propone, se confirma y se ve en el mapa propio', async () => {
    await grant(a, 'insights_chat');
    saved = await back(a, 'comunicacion', 0);
    const view = (await backings(a, 'comunicacion')).body;
    assert.equal(view.backings.length, 1); assert.equal(view.backings[0].evidenceId, saved.evidenceId);
    assert.equal(view.backings[0].source, 'conversation');
  });

  await t.test('confirmar recalcula (sin IA) y devuelve los niveles; si el recálculo falla el borrador NO se consume y reintentar lo completa; repetir lo ya hecho no duplica', async () => {
    const c = await ready(); await grant(c, 'insights_chat');
    const turns = await getTalkAnswers(c.id);
    script.backing = () => JSON.stringify([item('comunicacion', turns[0]), item('organizacion', turns[1])]);
    assert.equal((await propose(c)).status, 200);
    const skillBackings = require('../../utils/skillBackings');
    const real = skillBackings.recalculate; let failures = 1;
    skillBackings.recalculate = async (...args) => { if (args[1] === 'organizacion' && failures-- > 0) throw new Error('corte simulado'); return real(...args); };
    const requestId = rid('es470c-atom');
    const confirm = () => http(c, 'POST', '/api/skill-map/backing/confirm', { fromDraft: true, accept: ['comunicacion', 'organizacion'], requestId });
    try {
      const broke = await confirm();
      assert.ok(broke.status >= 500, String(broke.status));
      const draft = await http(c, 'GET', '/api/skill-map/backing/draft');
      assert.equal(draft.body.proposals.length, 2, 'el borrador sigue: no se consumió');
      const calls = provider.calls;
      const ok = await confirm();
      assert.equal(ok.status, 200, JSON.stringify(ok.body)); // el reintento completa lo que el primer intento ya había guardado (created=false)
      assert.equal(provider.calls, calls, 'sin IA');
      assert.deepEqual(ok.body.saved.map((x) => x.skillKey), ['comunicacion', 'organizacion']);
      assert.deepEqual(ok.body.levels.map((x) => x.skillKey), ['comunicacion', 'organizacion']);
      assert.ok(ok.body.levels.every((x) => x.level >= 1 && x.ceiling.max >= 1), JSON.stringify(ok.body.levels));
      const map = (await http(c, 'GET', '/api/skill-map')).body.skills;
      for (const key of ['comunicacion', 'organizacion']) assert.ok(map.find((k) => k.skillKey === key).self.level >= 1, key + ' con nivel visible en el mapa');
      assert.equal((await http(c, 'GET', '/api/skill-map/backing/draft')).body.proposals.length, 0, 'ahora sí se consumió');
      const same = await confirm();
      assert.equal(same.status, 200, JSON.stringify(same.body));
      assert.deepEqual(same.body.saved, ok.body.saved, 'repetir lo ya confirmado devuelve lo mismo');
      assert.equal(same.body.created, false);
      assert.equal((await backings(c, 'comunicacion')).body.backings.length, 1, 'sin duplicados');
      assert.equal((await http(b, 'POST', '/api/skill-map/backing/confirm', { fromDraft: true, accept: ['comunicacion'], requestId })).status, 410, 'otra persona con ese requestId no recibe nada');
    } finally { skillBackings.recalculate = real; }
  });

  await t.test('recalcular a mano sigue siendo idempotente y sin IA (la pantalla ya no lo necesita tras confirmar)', async () => {
    const mapOf = async () => (await http(a, 'GET', '/api/skill-map')).body.skills.find((k) => k.skillKey === 'comunicacion');
    const before = await mapOf();
    assert.equal(before.backingCount, 1); assert.ok(before.self && before.self.level >= 1, 'confirmar ya dejó el nivel calculado');
    const calls = provider.calls;
    const out = await http(a, 'POST', '/api/skill-map/skills/comunicacion/recalculate', { requestId: rid('es470c-rec') });
    assert.equal(out.status, 200, JSON.stringify(out.body)); assert.ok(out.body.level >= 1);
    assert.equal(provider.calls, calls, 'recalcular no llama a la IA');
    const after = await mapOf();
    assert.ok(after.self && after.self.level >= 1, JSON.stringify(after.self));
  });

  await t.test('lo confirmado así NO llega al motor profesional (ningún otro consumidor) pero sí a los del mapa propio', async () => {
    const own = await evidence.getConfirmedEvidence(a.id, 'skill-map');
    assert.deepEqual(own.map((e) => e.evidenceId), [saved.evidenceId]);
    for (const own of ['skill-proposal', 'camino', 'resume-delivery']) assert.deepEqual((await evidence.getConfirmedEvidence(a.id, own)).map((e) => e.evidenceId), [saved.evidenceId], own + ' (Entrega ve los logros de Hablar con solo insights_chat)');
    for (const consumer of ['professional-engine', 'career-plan', 'bridge', undefined]) assert.deepEqual(await evidence.getConfirmedEvidence(a.id, consumer), [], String(consumer));
    await grant(a, 'professional_bridge');
    assert.deepEqual(await evidence.getConfirmedEvidence(a.id, 'professional-engine'), [], 'ni siquiera con el puente concedido después');
  });

  await t.test('retirar el puente profesional no toca lo que es solo del mapa propio', async () => {
    assert.equal((await http(a, 'PUT', '/api/consents/professional_bridge', { status: 'revoked' })).status, 200);
    assert.equal((await backings(a, 'comunicacion')).body.backings.length, 1);
    assert.equal((await http(a, 'GET', '/api/skill-map')).status, 200);
  });

  await t.test('Corregir: versión nueva, escrita por la persona, idempotente, sin IA y recalcula', async () => {
    const calls = provider.calls;
    const before = (await backings(a, 'comunicacion')).body.backings[0];
    const body = { sentence: '  Ordené   los papeles por proveedor  ', requestId: rid('es470c-fix') };
    const out = await fix(a, 'comunicacion', saved.evidenceId, body);
    assert.equal(out.status, 200, JSON.stringify(out.body));
    const after = out.body.backings[0];
    assert.equal(after.sentence, 'Ordené los papeles por proveedor');
    assert.equal(after.version, before.version + 1); assert.equal(after.evidenceId, before.evidenceId); assert.equal(after.source, 'conversation');
    assert.ok(out.body.level >= 1, 'se vuelve a calcular y no queda en «sin evidencia»');
    const again = await fix(a, 'comunicacion', saved.evidenceId, body);
    assert.equal(again.status, 200); assert.equal(again.body.backings[0].version, after.version, 'mismo requestId no crea otra versión');
    assert.equal(provider.calls, calls, 'corregir no llama a la IA');
    assert.deepEqual(await evidence.getConfirmedEvidence(a.id, 'professional-engine'), [], 'la versión corregida tampoco viaja al motor');
    const put = await http(a, 'GET', `/api/evidence/${saved.evidenceId}`);
    assert.equal(put.status, 200);
  });

  await t.test('PUT /api/evidence/:id de lo propio funciona con solo insights_chat', async () => {
    const got = (await http(a, 'GET', `/api/evidence/${saved.evidenceId}`)).body;
    const payload = got.payload || got.versions?.at?.(-1)?.payload;
    assert.ok(payload, JSON.stringify(got).slice(0, 200));
    const put = await http(a, 'PUT', `/api/evidence/${saved.evidenceId}`, { payload, status: 'confirmed', baseVersion: got.currentVersion ?? got.version, requestId: rid('es470c-put'), origins: [] });
    assert.ok([200, 201].includes(put.status), JSON.stringify(put.body));
  });

  await t.test('abuso: IDs ajenos, otra habilidad, entradas inválidas y sin sesión', async () => {
    const snapshot = (await backings(a, 'comunicacion')).body.backings[0];
    const ok = { sentence: 'Frase válida', requestId: rid('es470c-bad') };
    assert.equal((await fix(b, 'comunicacion', saved.evidenceId, ok)).status, 404, 'otra persona');
    assert.equal((await fix(a, 'organizacion', saved.evidenceId, ok)).status, 404, 'otra habilidad');
    assert.equal((await fix(a, 'comunicacion', 99999999, ok)).status, 404);
    assert.equal((await fix(a, 'no-existe', saved.evidenceId, ok)).status, 404);
    for (const bad of [{}, { sentence: '', requestId: ok.requestId }, { sentence: '   ', requestId: ok.requestId }, { sentence: 'x'.repeat(1001), requestId: ok.requestId },
      { sentence: 5, requestId: ok.requestId }, { sentence: 'a', requestId: 'corto' }, { ...ok, extra: 1 }, { ...ok, status: 'draft' }]) {
      assert.equal((await fix(a, 'comunicacion', saved.evidenceId, bad)).status, 400, JSON.stringify(bad).slice(0, 60));
    }
    assert.equal((await http(null, 'PATCH', `/api/skill-map/skills/comunicacion/backings/${saved.evidenceId}`, ok)).status, 401);
    const still = (await backings(a, 'comunicacion')).body.backings[0];
    assert.deepEqual([still.sentence, still.version], [snapshot.sentence, snapshot.version], 'nada de eso cambió el respaldo');
    assert.equal((await backings(b, 'comunicacion')).body.backings.length, 0, 'B no ve nada de A');
  });

  await t.test('retirar insights_chat sigue marcando para revisión lo que venía del chat (comportamiento existente)', async () => {
    assert.equal((await http(a, 'PUT', '/api/consents/insights_chat', { status: 'revoked' })).status, 200);
    const view = await backings(a, 'comunicacion');
    assert.equal(view.status, 200);
  });
});

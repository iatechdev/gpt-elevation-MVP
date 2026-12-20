// ES-509 · «Armar tu mapa»: lo que hace la pantalla nueva contra el servidor REAL (PostgreSQL + server.js + IA doble, datos sintéticos).
// Persona sin permiso → consentimiento → propuestas → confirmar → nivel; permiso rechazado/retirado = 403 sin gastar IA; reintento sin duplicar; A/B; la IA no recibe diario ni crisis.
//   ES509_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54509/postgres node --test test/integration/es-509-armar-postgres.cjs
// @pg-env ES509_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54509/postgres
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startRealApi } = require('../support/realApi.cjs');

test('ES-509 armar el mapa: PostgreSQL + HTTP', { timeout: 900000 }, async (t) => {
  const { http, mkUser, q, provider } = await startRealApi(t, { envVar: 'ES509_TEST_DATABASE_URL', prefix: 'es509' });
  const catalog = require('../../utils/skillCatalog');
  const facts = require('../../utils/resumeFacts');
  const { getTalkAnswers } = require('../../utils/guidedTalk');
  let n = 0;
  const rid = (p) => `${p}-${String(++n).padStart(6, '0')}`;
  const say = (who, message) => http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', requestId: rid('es509-turn'), message });
  const consent = (who, status) => http(who, 'PUT', '/api/consents/insights_chat', { status });
  const propose = (who) => http(who, 'POST', '/api/skill-map/backing/proposals', { locale: 'es' });
  const chatGranted = async (who) => (await http(who, 'GET', '/api/consents')).body.consents.find((c) => c.purpose === 'insights_chat')?.status === 'granted';
  const draftOf = (who) => http(who, 'GET', '/api/skill-map/backing/draft');
  const mapOf = async (who, key) => (await http(who, 'GET', '/api/skill-map')).body.skills.find((s) => s.skillKey === key);

  const script = { backing: () => '[]' };
  const isBacking = (args) => (typeof args.messages?.[0]?.content === 'string' ? args.messages[0].content : '').includes('which professional abilities');
  provider.reply = (args) => (isBacking(args) ? script.backing() : 'Cuéntame un poco más.');

  const levels = Object.fromEntries([1, 2, 3, 4].map((k) => [k, { es: `nivel ${k}`, en: `level ${k}` }]));
  const def = (name) => ({ type: 'transversal', labels: { es: name, en: name }, rubric: { levels, source: 'Fuente sintética', verifiedBy: 'Revisor sintético', verifiedAt: '2026-10-01' } });
  const draft = await catalog.createDraft();
  for (const key of ['comunicacion', 'organizacion']) await catalog.upsertSkill(draft.id, key, def(key));
  await catalog.publish(draft.id, 1);

  const DIARY = 'MARCADOR-DIARIO-509 hoy escribí algo privado';
  const CRISIS = 'Ya no quiero vivir y quiero hacerme daño';
  const ANSWERS = ['Clasifiqué los papeles del área por proveedor y ahora se encuentran en minutos', 'Llamé a tres proveedores hasta conseguir el pedido a tiempo para el cliente'];
  const ready = async () => { // persona que terminó «Hablar»; NO ha dado el permiso de insights_chat
    const who = await mkUser('user');
    await facts.addFact(who.id, { requestId: rid('es509-fact'), kind: 'achievement', value: { text: `Ordené el archivo del área ${who.id}` } });
    assert.equal((await http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', action: 'start', requestId: rid('es509-start') })).status, 200);
    for (const text of ANSWERS) assert.equal((await say(who, text)).status, 200);
    return who;
  };
  const item = (skillKey, turn) => ({
    skillKey, title: `Caso ${skillKey}`, situation: 'El área tenía los papeles sueltos', responsibility: 'Me encargué de ordenarlos', actions: ['Los clasifiqué por proveedor'],
    delivered: 'Los papeles quedaron clasificados', observedEffect: { known: false }, quotes: [{ turnId: turn.id, quote: turn.text.slice(0, 40) }],
  });

  const a = await ready(); const b = await ready();

  await t.test('sin permiso: el servidor responde source_consent_required y no llama a la IA (la pantalla pide el permiso antes)', async () => {
    assert.equal(await chatGranted(a), false);
    const calls = provider.calls;
    const out = await propose(a);
    assert.equal(out.status, 403); assert.equal(out.body.code, 'source_consent_required');
    assert.equal(provider.calls, calls, 'sin permiso no se gasta IA');
    assert.equal((await draftOf(a)).body.proposals.length, 0);
  });

  await t.test('«Ahora no»: sin permiso el camino sigue sin IA (mapa vacío, nada que confirmar, sin llamadas)', async () => {
    const calls = provider.calls;
    assert.equal((await http(a, 'GET', '/api/skill-map')).status, 200);
    assert.equal((await draftOf(a)).body.proposals.length, 0);
    assert.equal(provider.calls, calls);
    assert.equal((await mapOf(a, 'organizacion'))?.self?.level ?? null, null);
  });

  await t.test('autoriza → propone (la IA no recibe diario ni crisis) → reintento no duplica → confirma → nivel', async () => {
    assert.equal((await http(a, 'POST', '/api/diary', { date: new Date().toISOString().slice(0, 10), content: DIARY, requestId: rid('es509-diary') })).status, 201);
    await say(a, CRISIS); // una persona en crisis: ese turno nunca llega a la IA del mapa
    assert.equal((await consent(a, 'granted')).status, 200);
    assert.equal(await chatGranted(a), true);
    const turns = await getTalkAnswers(a.id);
    assert.ok(turns.length >= 2 && turns.every((x) => !x.text.includes('hacerme daño')), 'el turno de crisis no es una respuesta utilizable');
    script.backing = () => JSON.stringify([item('organizacion', turns[0]), item('comunicacion', turns[1])]);
    const before = provider.requests.length;
    const out = await propose(a);
    assert.equal(out.status, 200, JSON.stringify(out.body));
    assert.equal(out.body.proposals.length, 2);
    const sent = provider.requests.slice(before).filter((r) => r.includes('which professional abilities')).join('\n');
    assert.ok(sent.length > 0, 'la IA recibió el prompt de respaldos');
    assert.ok(!sent.includes('MARCADOR-DIARIO-509') && !sent.includes('hacerme daño'), 'ni diario ni crisis llegan a la IA');
    assert.ok(sent.includes('Clasifiqué los papeles'), 'sí recibe lo contado en Hablar');
    await propose(a); // reintento (p. ej. un corte antes de ver la respuesta)
    assert.equal((await q('SELECT count(*)::int AS c FROM "BackingDrafts" WHERE "UserId"=$1', [a.id]))[0].c, 1, 'una sola fila de borrador');
    assert.deepEqual((await draftOf(a)).body.proposals.map((p) => p.skillKey).sort(), ['comunicacion', 'organizacion']);
    const calls = provider.calls;
    await draftOf(a); // abrir «Armar» con borrador vigente: se lee, no se llama a la IA
    assert.equal(provider.calls, calls);
    const done = await http(a, 'POST', '/api/skill-map/backing/confirm', { fromDraft: true, accept: ['organizacion'], requestId: rid('es509-conf') });
    assert.equal(done.status, 201, JSON.stringify(done.body));
    assert.ok((await mapOf(a, 'organizacion')).self.level >= 1, 'nivel calculado con el respaldo confirmado');
    assert.equal((await mapOf(a, 'comunicacion'))?.self?.level ?? null, null, 'lo no confirmado no da nivel');
  });

  await t.test('A/B: b no ve el borrador de a ni puede confirmarlo; b sin permiso sigue en 403', async () => {
    assert.deepEqual((await draftOf(b)).body, { proposals: [], expiresAt: null });
    const out = await http(b, 'POST', '/api/skill-map/backing/confirm', { fromDraft: true, accept: ['comunicacion'], requestId: rid('es509-ab') });
    assert.equal(out.status, 410);
    assert.equal((await propose(b)).body.code, 'source_consent_required');
    assert.equal((await q('SELECT count(*)::int AS c FROM "Evidence" WHERE "UserId"=$1', [b.id]))[0].c, 0);
  });

  await t.test('un fallo al proponer no deja nada a medias: ni borrador, ni respaldos, ni cambio en el mapa (la frase «no se creó ningún respaldo ni se cambió tu mapa» es cierta)', async () => {
    const who = await ready(); assert.equal((await consent(who, 'granted')).status, 200);
    const snapshot = async () => ({ draft: (await q('SELECT count(*)::int AS c FROM "BackingDrafts" WHERE "UserId"=$1', [who.id]))[0].c, evidence: (await q('SELECT count(*)::int AS c FROM "Evidence" WHERE "UserId"=$1', [who.id]))[0].c, backings: (await q('SELECT count(*)::int AS c FROM "SkillBackings" WHERE "UserId"=$1', [who.id]))[0].c, map: JSON.stringify((await http(who, 'GET', '/api/skill-map')).body.skills.map((k) => [k.skillKey, k.self, k.review])) });
    const before = await snapshot();
    for (const [name, make] of [['proveedor caído', () => { throw new Error('proveedor sintético caído'); }], ['salida que no es JSON', () => 'esto no es JSON'], ['citas inventadas', () => JSON.stringify([{ ...item('organizacion', { id: 1, text: 'x' }), quotes: [{ turnId: 999999, quote: 'frase que nunca dije' }] }])]]) {
      script.backing = make;
      const out = await propose(who);
      assert.ok(out.status >= 400 || (out.body.proposals || []).length === 0, name + ': ' + out.status);
      assert.deepEqual(await snapshot(), before, name + ': nada cambió');
    }
  });

  await t.test('lee las últimas 20 respuestas (no 12 ni todas), sin pasar de 2000 caracteres cada una', async () => {
    const who = await mkUser('user'); assert.equal((await consent(who, 'granted')).status, 200);
    await facts.addFact(who.id, { requestId: rid('es509-fact'), kind: 'achievement', value: { text: 'Ordené el archivo' } });
    assert.equal((await http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', action: 'start', requestId: rid('es509-start') })).status, 200);
    for (let i = 1; i <= 22; i++) assert.equal((await say(who, `Respuesta número ${String(i).padStart(2, '0')} sobre cómo ordené los papeles${i === 22 ? ' ' + 'x'.repeat(2500) : ''}`)).status, 200);
    script.backing = () => '[]';
    const before = provider.requests.length;
    assert.equal((await propose(who)).status, 200);
    const sent = provider.requests.slice(before).filter((r) => r.includes('which professional abilities')).join('\n');
    assert.equal((sent.match(/Respuesta número \d\d/g) || []).length, 20, 'exactamente 20 respuestas');
    assert.ok(sent.includes('Respuesta número 22') && sent.includes('Respuesta número 03') && !sent.includes('Respuesta número 02'), 'las últimas 20, no las primeras');
    assert.ok(!sent.includes('x'.repeat(2001)), 'tope de 2000 caracteres por respuesta');
    const calls = await q('SELECT count(*)::int AS c FROM "Users" WHERE id=$1', [who.id]); assert.equal(calls[0].c, 1);
    console.log('PEOR CASO medido: caracteres del prompt =', sent.length, '→ estimación del presupuesto ≈', Math.ceil(sent.length / 3) + 3000, 'tokens');
  });

  await t.test('permiso retirado: vuelve a pedirse y no se gasta IA; 0 propuestas = lista vacía (la pantalla muestra «nada que proponer»)', async () => {
    assert.equal((await consent(a, 'revoked')).status, 200);
    const calls = provider.calls;
    assert.equal((await propose(a)).body.code, 'source_consent_required');
    assert.equal(provider.calls, calls);
    assert.equal((await consent(a, 'granted')).status, 200);
    script.backing = () => '[]';
    const none = await propose(a);
    assert.equal(none.status, 200); assert.deepEqual(none.body.proposals, []);
  });
});

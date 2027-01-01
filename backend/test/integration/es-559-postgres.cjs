// ES-559 · Dirección: qué cambió (sin IA), confirmación con fecha y versión de fuentes, «No me representa» guardado. Servidor REAL (PostgreSQL + HTTP, IA doble, datos sintéticos; ninguna llamada a la IA real).
//   ES559_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54559/postgres node --test test/integration/es-559-postgres.cjs
// @pg-env ES559_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54559/postgres
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startRealApi } = require('../support/realApi.cjs');

test('ES-559 dirección: cambios, confirmación y descartes: PostgreSQL + HTTP', { timeout: 900000 }, async (t) => {
  const { http, mkUser, provider, q } = await startRealApi(t, { envVar: 'ES559_TEST_DATABASE_URL', prefix: 'es559' });
  const catalog = require('../../utils/skillCatalog');
  const facts = require('../../utils/resumeFacts');
  const { getTalkAnswers } = require('../../utils/guidedTalk');
  process.env.DIRECTIONS_RATE_HOUR = '1000'; process.env.DIRECTIONS_RATE_DAY = '1000';
  let n = 0;
  const rid = (p) => `${p}-${String(++n).padStart(6, '0')}`;
  const say = (who, message) => http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', requestId: rid('es559-turn'), message });
  const ask = (who, body = {}) => http(who, 'POST', '/api/skill-map/directions', { requestId: rid('es559-ask'), locale: 'es', ...body });
  const choose = (who, directionId, extra = {}) => http(who, 'PUT', '/api/skill-map/directions/choice', { directionId, ...extra });

  const levels = Object.fromEntries([1, 2, 3, 4].map((k) => [k, { es: `nivel ${k}`, en: `level ${k}` }]));
  const def = (name) => ({ type: 'transversal', labels: { es: name, en: name }, rubric: { levels, source: 'Fuente sintética', verifiedBy: 'Revisor sintético', verifiedAt: '2026-10-01' } });
  const draft = await catalog.createDraft();
  for (const key of ['comunicacion', 'organizacion']) await catalog.upsertSkill(draft.id, key, def(key));
  await catalog.publish(draft.id, 1);

  const ANSWERS = ['Clasifiqué los papeles del área por proveedor y ahora se encuentran en minutos', 'Llamé a tres proveedores hasta conseguir el pedido a tiempo para el cliente', 'Armé el cuadro de turnos para el equipo y revisaba cada lunes qué estaba pendiente'];
  const script = { backing: () => '[]', directions: () => '{"directions":[]}' };
  provider.reply = (args) => {
    const prompt = typeof args.messages?.[0]?.content === 'string' ? args.messages[0].content : '';
    if (prompt.includes('which DIRECTION of work')) return script.directions(prompt);
    if (prompt.includes('which professional abilities')) return script.backing();
    return 'Cuéntame un poco más.';
  };
  const aiCalls = () => provider.requests.length;
  const item = (skillKey, turn) => ({
    skillKey, title: `Caso ${skillKey}`, situation: 'El área tenía los papeles sueltos', responsibility: 'Me encargué de ordenarlos', actions: ['Los clasifiqué por proveedor'],
    delivered: 'Los papeles quedaron clasificados', observedEffect: { known: false }, quotes: [{ turnId: turn.id, quote: turn.text.slice(0, 40) }],
  });
  const withMap = async () => {
    const who = await mkUser('user');
    await facts.addFact(who.id, { requestId: rid('es559-fact'), kind: 'achievement', value: { text: `Ordené el archivo del área ${who.id}` } });
    assert.equal((await http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', action: 'start', requestId: rid('es559-start') })).status, 200);
    for (const text of ANSWERS) assert.equal((await say(who, text)).status, 200);
    assert.equal((await http(who, 'PUT', '/api/consents/insights_chat', { status: 'granted' })).status, 200);
    const turns = await getTalkAnswers(who.id);
    script.backing = () => JSON.stringify([item('organizacion', turns[0])]);
    assert.equal((await http(who, 'POST', '/api/skill-map/backing/proposals', { locale: 'es' })).status, 200);
    assert.equal((await http(who, 'POST', '/api/skill-map/backing/confirm', { fromDraft: true, accept: ['organizacion'], requestId: rid('es559-conf') })).status, 201);
    script.backing = () => '[]';
    return who;
  };
  const withDirections = async () => {
    const who = await withMap();
    const turns = await getTalkAnswers(who.id);
    script.directions = () => JSON.stringify({ directions: [
      { title: 'Orden y clasificación de información del área', why: 'Contaste que clasificaste los papeles del área por proveedor para encontrarlos en minutos.', quotes: [{ turnId: turns[0].id, quote: 'Clasifiqué los papeles del área por proveedor' }], skillKeys: ['organizacion'] },
      { title: 'Coordinación de turnos de un equipo', why: 'Contaste que armaste el cuadro de turnos del equipo y lo revisabas cada lunes.', quotes: [{ turnId: turns[2].id, quote: 'Armé el cuadro de turnos para el equipo' }], skillKeys: ['organizacion'] },
    ] });
    const out = await ask(who); assert.equal(out.status, 200, JSON.stringify(out.body));
    return { who, ids: out.body.directions.map((d) => d.id), titles: out.body.directions.map((d) => d.title) };
  };
  const stale = async (who) => { assert.equal((await say(who, 'Además enseñé el trabajo a quien llegaba nuevo al equipo')).status, 200); };


  const get = (who) => http(who, 'GET', '/api/skill-map/directions');
  const discard = (who, directionId, discarded = true) => http(who, 'PUT', '/api/skill-map/directions/discard', { directionId, discarded });
  const row = async (who) => (await q('SELECT * FROM "DirectionSuggestions" WHERE "UserId"=$1', [who.id]))[0];
  const statuses = (res) => Object.fromEntries(res.body.directions.map((d) => [d.id, d.status]));

  await t.test('US-03: estados elegida → confirmada (con fecha y huella), idempotente; confirmar no llama a la IA', async () => {
    const { who, ids } = await withDirections();
    let res = await get(who);
    assert.deepEqual(Object.values(statuses(res)), ['draft', 'draft']); assert.equal(res.body.changes, null);
    assert.equal((await choose(who, ids[0])).status, 200);
    res = await get(who); assert.equal(statuses(res)[ids[0]], 'chosen'); assert.equal(res.body.directions[0].confirmedAt, null, 'elegida no es confirmada');
    const before = aiCalls();
    assert.equal((await choose(who, ids[0], { reconfirm: true })).status, 200);
    res = await get(who); assert.equal(statuses(res)[ids[0]], 'confirmed'); const at = res.body.directions[0].confirmedAt; assert.ok(at);
    const r = await row(who); assert.equal(r.confirmedId, ids[0]); assert.equal(r.confirmedHash, r.sourceHash, 'guarda la versión de las fuentes revisadas');
    assert.equal((await choose(who, ids[0], { reconfirm: true })).status, 200);
    assert.equal((await get(who)).body.directions[0].confirmedAt, at, 'repetir con las mismas fuentes no cambia la fecha');
    assert.equal(aiCalls(), before, 'confirmar no llama a la IA');
    assert.equal((await choose(who, ids[1], { reconfirm: true })).status, 409, 'solo se confirma la elegida');
    assert.equal((await choose(who, ids[1])).status, 200); res = await get(who);
    assert.equal(statuses(res)[ids[0]], 'draft'); assert.equal(statuses(res)[ids[1]], 'chosen'); assert.equal((await row(who)).confirmedId, null, 'elegir otra quita la confirmación anterior');
  });

  await t.test('US-02: al cambiar una respuesta dice QUÉ cambió (conteos, sin texto), enlaza a la etapa, no llama a la IA; confirmar lo deja vigente', async () => {
    const { who, ids } = await withDirections();
    assert.equal((await choose(who, ids[0], {})).status, 200);
    assert.equal((await choose(who, ids[0], { reconfirm: true })).status, 200);
    await stale(who);
    const before = aiCalls(); // después del turno del chat (que sí usa la IA del chat): lo que se mide es leer el cambio
    const res = await get(who);
    assert.equal(res.body.state, 'for_review'); assert.equal(statuses(res)[ids[0]], 'needs_review');
    assert.deepEqual(res.body.changes.answers, { added: 1, edited: 0, removed: 0 });
    assert.deepEqual(res.body.changes.capacities, { added: [], removed: [] });
    assert.deepEqual(res.body.changes.links, { talk: true, map: false });
    assert.ok(!JSON.stringify(res.body.changes).includes('enseñé'), 'nunca el texto de la conversación');
    assert.equal(aiCalls(), before, 'detectar el cambio no llama a la IA');
    assert.equal(res.body.directions.find((d) => d.id === ids[0]).confirmedAt, null, 'la confirmación anterior ya no cubre lo nuevo');
    assert.equal((await choose(who, ids[0], { reconfirm: true })).status, 200);
    const after = await get(who); assert.equal(after.body.state, 'ready'); assert.equal(after.body.changes, null); assert.equal(statuses(after)[ids[0]], 'confirmed');
  });

  await t.test('US-02: cambia una capacidad del mapa → el aviso nombra la capacidad (etiqueta del catálogo) y enlaza al Mapa', async () => {
    const { who, ids } = await withDirections();
    assert.equal((await choose(who, ids[0])).status, 200);
    await q('UPDATE "SkillAssessments" SET status = \'stale\' WHERE "UserId"=$1', [who.id]);
    const res = await get(who);
    assert.equal(res.body.state, 'for_review');
    assert.deepEqual(res.body.changes.capacities.removed.map((c) => c.skillKey), ['organizacion']); assert.equal(res.body.changes.links.map, true);
  });

  await t.test('filas de antes de ES-559 (sin foto de lo leído): por revisar sin detalle y sin error', async () => {
    const { who, ids } = await withDirections();
    assert.equal((await choose(who, ids[0])).status, 200);
    await q('UPDATE "DirectionSuggestions" SET "sourceSnapshot" = NULL WHERE "UserId"=$1', [who.id]);
    await stale(who);
    const res = await get(who); assert.equal(res.status, 200); assert.equal(res.body.state, 'for_review'); assert.equal(res.body.changes, null);
    assert.equal((await choose(who, ids[0], { reconfirm: true })).status, 200);
    assert.ok((await row(who)).sourceSnapshot, 'al confirmar se guarda la foto');
  });

  await t.test('US-03.7: «No me representa» se guarda con fecha, sobrevive a recargar y a regenerar, y elegir la recupera', async () => {
    const { who, ids } = await withDirections();
    const d = await discard(who, ids[1]); assert.equal(d.status, 200); assert.equal(d.body.discarded, true); assert.ok(d.body.discardedAt);
    assert.equal((await discard(who, ids[1])).body.discardedAt, d.body.discardedAt, 'idempotente: conserva la fecha');
    let res = await get(who); assert.equal(statuses(res)[ids[1]], 'discarded'); assert.equal(res.body.directions.find((x) => x.id === ids[1]).discardedAt, d.body.discardedAt);
    assert.equal((await ask(who, { force: true })).status, 200);
    res = await get(who); assert.equal(statuses(res)[ids[1]], 'discarded', 'el id sale del título: el descarte sigue valiendo si vuelve a salir');
    assert.equal((await discard(who, ids[1], false)).status, 200); assert.equal(statuses(await get(who))[ids[1]], 'draft');
    assert.equal((await discard(who, ids[1])).status, 200); assert.equal((await choose(who, ids[1])).status, 200);
    assert.equal(statuses(await get(who))[ids[1]], 'chosen', 'elegir una descartada la recupera');
    assert.equal((await discard(who, ids[1])).status, 409, 'la elegida no se descarta');
    assert.equal((await discard(who, 'd-000000000000')).status, 404);
    assert.equal((await http(who, 'PUT', '/api/skill-map/directions/discard', { directionId: ids[0], discarded: 'si' })).status, 400);
    assert.equal((await http(who, 'PUT', '/api/skill-map/directions/discard', { directionId: ids[0], discarded: true, extra: 1 })).status, 400);
  });

  await t.test('dueño y permisos: otra cuenta no ve ni toca lo tuyo; sin permiso no se descarta; retirar el permiso borra lo nuevo; borrar cubre todo', async () => {
    const { who, ids } = await withDirections(); const other = await mkUser('user');
    assert.equal((await discard(other, ids[1])).status, 404, 'sin resultado propio: 404 aunque el id coincida');
    assert.equal((await discard(who, ids[1])).status, 200); assert.equal((await choose(who, ids[0])).status, 200); assert.equal((await choose(who, ids[0], { reconfirm: true })).status, 200);
    assert.equal((await get(other)).body.directions.length, 0);
    for (const role of ['admin', 'therapist']) assert.equal((await discard(await mkUser(role), ids[1])).status, 403);
    assert.equal((await http(null, 'PUT', '/api/skill-map/directions/discard', { directionId: ids[1], discarded: true })).status, 401);
    assert.equal((await http(who, 'PUT', '/api/consents/insights_chat', { status: 'revoked' })).status, 200);
    assert.equal((await discard(who, ids[1], false)).status, 404, 'sin contenido guardado no hay qué descartar');
    const r = await row(who);
    for (const col of ['sourceSnapshot', 'confirmedId', 'confirmedAt', 'confirmedHash', 'discarded', 'chosenId']) assert.equal(r[col], null, col + ' a NULL al retirar el permiso');
    assert.ok(r.decidedAt, 'la decisión se conserva');
    const { who: two, ids: ids2 } = await withDirections();
    assert.equal((await discard(two, ids2[1])).status, 200); assert.equal((await choose(two, ids2[0])).status, 200); assert.equal((await choose(two, ids2[0], { reconfirm: true })).status, 200);
    const { personalData } = require('../../utils/personalData'); const User = require('../../User'); const exported = JSON.stringify(await personalData(await User.findByPk(two.id), 'es'));
    assert.ok(exported.includes(ids2[1]) && exported.includes('confirmedAt'), 'la exportación incluye lo nuevo');
    assert.ok(!exported.includes('"sourceHash"') && !exported.includes('confirmedHash'), 'sin huellas técnicas');
    assert.equal((await http(two, 'DELETE', '/api/skill-map/directions')).status, 200); assert.equal((await q('SELECT count(*)::int AS c FROM "DirectionSuggestions" WHERE "UserId"=$1', [two.id]))[0].c, 0);
  });

  await t.test('QA2-559-C1/C2 concurrencia: descartes en paralelo no pierden ninguno, y descartar y elegir a la vez nunca dejan una dirección elegida y descartada', async () => {
    const who = await withMap(); const turns = await getTalkAnswers(who.id);
    script.directions = () => JSON.stringify({ directions: [
      { title: 'Orden y clasificación de información del área', why: 'Contaste que clasificaste los papeles del área por proveedor.', quotes: [{ turnId: turns[0].id, quote: 'Clasifiqué los papeles del área por proveedor' }], skillKeys: ['organizacion'] },
      { title: 'Coordinación de turnos de un equipo', why: 'Contaste que armaste el cuadro de turnos del equipo.', quotes: [{ turnId: turns[2].id, quote: 'Armé el cuadro de turnos para el equipo' }], skillKeys: ['organizacion'] },
      { title: 'Seguimiento de pedidos con proveedores', why: 'Contaste que llamaste a tres proveedores hasta conseguir el pedido.', quotes: [{ turnId: turns[1].id, quote: 'Llamé a tres proveedores hasta conseguir el pedido' }], skillKeys: ['organizacion'] },
    ] });
    const made = await ask(who); assert.equal(made.status, 200, JSON.stringify(made.body));
    const [d0, d1, d2] = made.body.directions.map((d) => d.id);
    const discarded = async () => JSON.parse((await row(who)).discarded || '[]').map((x) => x.id).sort();
    assert.equal((await choose(who, d0)).status, 200);
    for (let round = 0; round < 10; round++) {
      await discard(who, d1, false); await discard(who, d2, false);
      const out = await Promise.all([discard(who, d1), discard(who, d2)]);
      assert.deepEqual(out.map((r) => r.status), [200, 200]);
      assert.deepEqual(await discarded(), [d1, d2].sort(), `ronda ${round}: los dos descartes quedan guardados`);
    }
    for (let round = 0; round < 10; round++) {
      await discard(who, d1, false); assert.equal((await choose(who, d0)).status, 200);
      const out = await Promise.all([discard(who, d1), choose(who, d1)]);
      assert.ok(out.every((r) => [200, 409].includes(r.status)), JSON.stringify(out.map((r) => r.status)));
      const r = await row(who); const list = JSON.parse(r.discarded || '[]').map((x) => x.id);
      assert.ok(!(r.chosenId === d1 && list.includes(d1)), `ronda ${round}: una dirección no puede estar elegida y descartada a la vez (chosen=${r.chosenId}, discarded=${list})`);
    }
    // confirmar en paralelo con descartar otra: ambos quedan
    assert.equal((await choose(who, d0)).status, 200); await discard(who, d1, false);
    const both = await Promise.all([choose(who, d0, { reconfirm: true }), discard(who, d2)]);
    assert.deepEqual(both.map((r) => r.status), [200, 200]); const final = await get(who);
    assert.equal(statuses(final)[d0], 'confirmed'); assert.equal(statuses(final)[d2], 'discarded');
  });

  await t.test('US-03.6: si «Actualizar sugerencias» falla, la dirección anterior sigue disponible y marcada «requiere revisión»', async () => {
    const { who, ids } = await withDirections();
    assert.equal((await choose(who, ids[0])).status, 200); await stale(who);
    script.directions = () => { throw new Error('IA caída (sintético)'); };
    const bad = await ask(who, { force: true }); assert.ok(bad.status >= 500 || bad.status === 502, String(bad.status));
    const res = await get(who); assert.equal(res.status, 200); assert.equal(statuses(res)[ids[0]], 'needs_review'); assert.equal(res.body.directions.length, 2);
  });
});

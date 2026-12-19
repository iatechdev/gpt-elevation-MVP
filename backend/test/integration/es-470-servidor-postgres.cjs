// ES-470 · Servidor de la pantalla «Mapa»: ver respaldos, quitar, declarar liderazgo, recalcular y borrador de respaldos por confirmar (7 días).
// PostgreSQL REAL + server.js REAL + IA doble, datos sintéticos. Cubre propietario A/B, idempotencia, techo de nivel con la declaración, borrador sin gasto de IA y su vencimiento.
//   ES470S_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54471/postgres node --test test/integration/es-470-servidor-postgres.cjs
// @pg-env ES470S_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54471/postgres
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startRealApi } = require('../support/realApi.cjs');

test('ES-470 servidor del Mapa: PostgreSQL + HTTP', { timeout: 900000 }, async (t) => {
  const { http, mkUser, q, provider } = await startRealApi(t, { envVar: 'ES470S_TEST_DATABASE_URL', prefix: 'es470s' });
  const catalog = require('../../utils/skillCatalog');
  const facts = require('../../utils/resumeFacts');
  const { getTalkAnswers } = require('../../utils/guidedTalk');
  let n = 0;
  const rid = (p) => `${p}-${String(++n).padStart(6, '0')}`;
  const say = (who, message) => http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', requestId: rid('es470s-turn'), message });
  const grant = async (who, purpose) => assert.equal((await http(who, 'PUT', `/api/consents/${purpose}`, { status: 'granted' })).status, 200);
  const propose = (who) => http(who, 'POST', '/api/skill-map/backing/proposals', { locale: 'es' });
  const fromDraft = (who, accept, requestId = rid('es470s-conf')) => http(who, 'POST', '/api/skill-map/backing/confirm', { fromDraft: true, accept, requestId });
  const backings = (who, key) => http(who, 'GET', `/api/skill-map/skills/${key}/backings`);
  const leadership = (who, key, declared, requestId = rid('es470s-lead')) => http(who, 'POST', `/api/skill-map/skills/${key}/leadership`, { declared, requestId });
  const mapOf = async (who, key) => (await http(who, 'GET', '/api/skill-map')).body.skills.find((s) => s.skillKey === key);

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

  const ANSWERS = [
    'Clasifiqué los papeles del área por proveedor y ahora se encuentran en minutos',
    'Llamé a tres proveedores hasta conseguir el pedido a tiempo para el cliente',
    'Expliqué el nuevo proceso al equipo y respondí sus dudas durante una semana',
  ];
  const ready = async () => {
    const who = await mkUser('user');
    await facts.addFact(who.id, { requestId: rid('es470s-fact'), kind: 'achievement', value: { text: `Ordené el archivo del área ${who.id}` } });
    assert.equal((await http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', action: 'start', requestId: rid('es470s-start') })).status, 200);
    for (const text of ANSWERS) assert.equal((await say(who, text)).status, 200);
    await grant(who, 'insights_chat'); await grant(who, 'professional_bridge');
    return who;
  };
  const item = (skillKey, turn) => ({
    skillKey, title: `Caso ${skillKey}`, situation: 'El área tenía los papeles sueltos', responsibility: 'Me encargué de ordenarlos', actions: ['Los clasifiqué por proveedor'],
    delivered: 'Los papeles quedaron clasificados', observedEffect: { known: false }, quotes: [{ turnId: turn.id, quote: turn.text.slice(0, 40) }],
  });
  // Propone y confirma, desde el borrador, un respaldo de `skillKey` basado en la respuesta `index`.
  const back = async (who, skillKey, index) => {
    const turns = await getTalkAnswers(who.id);
    script.backing = () => JSON.stringify([item(skillKey, turns[index])]);
    assert.equal((await propose(who)).status, 200);
    const out = await fromDraft(who, [skillKey]);
    assert.equal(out.status, 201, JSON.stringify(out.body));
    return out.body.saved[0];
  };

  const a = await ready(); const b = await ready();

  await t.test('borrador: lo propuesto se guarda 7 días, se lee sin IA y solo lo ve su dueño', async () => {
    const turns = await getTalkAnswers(a.id);
    script.backing = () => JSON.stringify([item('organizacion', turns[0]), item('comunicacion', turns[1])]);
    assert.equal((await http(a, 'GET', '/api/skill-map/backing/draft')).body.proposals.length, 0);
    const out = await propose(a);
    assert.equal(out.status, 200, JSON.stringify(out.body));
    const calls = provider.calls;
    const got = await http(a, 'GET', '/api/skill-map/backing/draft');
    assert.equal(provider.calls, calls, 'leer el borrador no llama a la IA');
    assert.deepEqual(got.body.proposals.map((p) => p.skillKey), ['organizacion', 'comunicacion']);
    assert.equal(got.body.proposals[0].sentence, 'Los papeles quedaron clasificados');
    assert.equal(got.body.proposals[0].quote, turns[0].text.slice(0, 40));
    const days = (new Date(got.body.expiresAt) - Date.now()) / 86400000;
    assert.ok(days > 6.9 && days <= 7, String(days));
    assert.deepEqual((await http(b, 'GET', '/api/skill-map/backing/draft')).body, { proposals: [], expiresAt: null });
    assert.equal((await http(null, 'GET', '/api/skill-map/backing/draft')).status, 401);
    // en la base el contenido va cifrado, no en claro
    const raw = (await q('SELECT payload FROM "BackingDrafts" WHERE "UserId"=$1', [a.id]))[0].payload;
    assert.ok(!raw.includes('Los papeles quedaron'));
    // proponer de nuevo reemplaza el borrador (una fila por persona)
    script.backing = () => JSON.stringify([item('organizacion', turns[2])]);
    await propose(a);
    assert.equal((await q('SELECT count(*)::int AS c FROM "BackingDrafts" WHERE "UserId"=$1', [a.id]))[0].c, 1);
    assert.deepEqual((await http(a, 'GET', '/api/skill-map/backing/draft')).body.proposals.map((p) => p.skillKey), ['organizacion']);
    assert.deepEqual((await http(a, 'DELETE', '/api/skill-map/backing/draft')).body, { deleted: true });
    assert.equal((await http(a, 'GET', '/api/skill-map/backing/draft')).body.proposals.length, 0);
  });

  await t.test('confirmar desde el borrador: guarda solo lo aceptado, lo liga a su habilidad y lo quita del borrador; ajeno o vencido, no', async () => {
    const turns = await getTalkAnswers(a.id);
    script.backing = () => JSON.stringify([item('organizacion', turns[0]), item('comunicacion', turns[1])]);
    await propose(a);
    assert.equal((await fromDraft(b, ['organizacion'])).status, 410); // b no tiene borrador: el de a no es suyo
    assert.equal((await q('SELECT count(*)::int AS c FROM "Evidence" WHERE "UserId"=$1', [b.id]))[0].c, 0);
    for (const bad of [{ fromDraft: true }, { fromDraft: true, accept: [], requestId: rid('es470s-x') }, { fromDraft: true, accept: ['organizacion'], requestId: 'x' },
      { fromDraft: true, accept: ['organizacion'], requestId: rid('es470s-x'), UserId: b.id }, { fromDraft: false, accept: ['organizacion'], requestId: rid('es470s-x') }]) {
      assert.equal((await http(a, 'POST', '/api/skill-map/backing/confirm', bad)).status, 400, JSON.stringify(bad));
    }
    assert.equal((await fromDraft(a, ['trabajo_inexistente'])).status, 400);
    const ok = await fromDraft(a, ['organizacion']);
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    assert.equal((await q('SELECT count(*)::int AS c FROM "SkillBackings" WHERE "UserId"=$1 AND "skillKey"=\'organizacion\'', [a.id]))[0].c, 1);
    assert.deepEqual((await http(a, 'GET', '/api/skill-map/backing/draft')).body.proposals.map((p) => p.skillKey), ['comunicacion']); // lo confirmado salió
    // vencido: al tocarlo se borra y no se puede confirmar
    await q(`UPDATE "BackingDrafts" SET "expiresAt"=now() - interval '1 minute' WHERE "UserId"=$1`, [a.id]);
    assert.equal((await http(a, 'GET', '/api/skill-map/backing/draft')).body.proposals.length, 0);
    assert.equal((await q('SELECT count(*)::int AS c FROM "BackingDrafts" WHERE "UserId"=$1', [a.id]))[0].c, 0);
    assert.equal((await fromDraft(a, ['comunicacion'])).status, 410);
    assert.equal((await q('SELECT count(*)::int AS c FROM "Evidence" WHERE "UserId"=$1', [a.id]))[0].c, 1);
  });

  await t.test('ver respaldos: lo suyo con su frase y su cita; otra persona no ve nada; habilidad inexistente, 404', async () => {
    const view = await backings(a, 'organizacion');
    assert.equal(view.status, 200, JSON.stringify(view.body));
    assert.deepEqual([view.body.skillKey, view.body.level, view.body.leadsDeclared, view.body.ceiling], ['organizacion', null, false, { max: 2, distinct: 1 }]);
    assert.equal(view.body.backings.length, 1);
    const [one] = view.body.backings;
    assert.deepEqual([one.source, one.sentence, one.saysWhatYouDid], ['conversation', 'Los papeles quedaron clasificados', true]);
    assert.equal(one.quote, ANSWERS[0]); // lo que dijo, desde su propia respuesta
    assert.deepEqual((await backings(b, 'organizacion')).body.backings, []);
    assert.equal((await backings(a, 'no_existe')).status, 404);
    assert.equal((await backings(a, 'Org Mal!')).status, 404);
    assert.equal((await http(null, 'GET', '/api/skill-map/skills/organizacion/backings')).status, 401);
    const m = await mapOf(a, 'organizacion');
    assert.deepEqual([m.backingCount, m.leadsDeclared, m.levelCeiling], [1, false, 2]);
    const empty = await mapOf(b, 'organizacion');
    assert.deepEqual([empty.backingCount, empty.leadsDeclared, empty.levelCeiling, empty.self], [0, false, 0, null]);
  });

  await t.test('recalcular: el nivel es el techo de lo vigente; sin respaldos, null; entradas inválidas, 400', async () => {
    const r = await http(a, 'POST', '/api/skill-map/skills/organizacion/recalculate', { requestId: rid('es470s-rec') });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual([r.body.level, r.body.ceiling.max], [2, 2]);
    assert.equal((await mapOf(a, 'organizacion')).self.level, 2);
    const again = await http(b, 'POST', '/api/skill-map/skills/organizacion/recalculate', { requestId: rid('es470s-rec') });
    assert.deepEqual([again.status, again.body.level], [200, null]);
    for (const bad of [{}, { requestId: 'x' }, { requestId: rid('es470s-x'), UserId: b.id }]) assert.equal((await http(a, 'POST', '/api/skill-map/skills/organizacion/recalculate', bad)).status, 400);
    assert.equal((await http(a, 'POST', '/api/skill-map/skills/no_existe/recalculate', { requestId: rid('es470s-x') })).status, 404);
  });

  await t.test('liderazgo: con tres experiencias distintas el tope es 3 hasta que la persona lo declara; idempotente y propio', async () => {
    const who = await ready();
    for (const i of [0, 1, 2]) await back(who, 'comunicacion', i);
    let view = (await backings(who, 'comunicacion')).body;
    assert.deepEqual([view.backings.length, view.ceiling, view.leadsDeclared], [3, { max: 3, distinct: 3 }, false]);
    assert.equal((await http(who, 'POST', '/api/skill-map/skills/comunicacion/recalculate', { requestId: rid('es470s-rec') })).body.level, 3);
    const requestId = rid('es470s-lead');
    const on = await leadership(who, 'comunicacion', true, requestId);
    assert.equal(on.status, 200, JSON.stringify(on.body));
    assert.deepEqual([on.body.leadsDeclared, on.body.level, on.body.ceiling.max, on.body.changed], [true, 4, 4, true]);
    const repeat = await leadership(who, 'comunicacion', true, requestId);
    assert.deepEqual([repeat.body.changed, repeat.body.level], [false, 4]);
    assert.equal((await q('SELECT count(*)::int AS c FROM "SkillLeaderships" WHERE "UserId"=$1', [who.id]))[0].c, 1);
    const m = await mapOf(who, 'comunicacion');
    assert.deepEqual([m.leadsDeclared, m.levelCeiling, m.self.level, m.backingCount], [true, 4, 4, 3]);
    const off = await leadership(who, 'comunicacion', false);
    assert.deepEqual([off.body.leadsDeclared, off.body.level, off.body.changed], [false, 3, true]);
    // la declaración es de cada persona y de cada habilidad
    assert.equal((await mapOf(a, 'comunicacion')).leadsDeclared, false);
    const bOn = await leadership(b, 'comunicacion', true);
    assert.deepEqual([bOn.status, bOn.body.level], [200, null]); // sin respaldos no hay nivel que subir
    for (const bad of [{}, { declared: 'si', requestId: rid('es470s-x') }, { declared: true }, { declared: true, requestId: 'x' }, { declared: true, requestId: rid('es470s-x'), UserId: a.id }]) {
      assert.equal((await http(who, 'POST', '/api/skill-map/skills/comunicacion/leadership', bad)).status, 400, JSON.stringify(bad));
    }
    assert.equal((await leadership(who, 'no_existe', true)).status, 404);
    assert.equal((await http(null, 'POST', '/api/skill-map/skills/comunicacion/leadership', { declared: true, requestId: rid('es470s-x') })).status, 401);
    // la autoevaluación manual también respeta el techo: sin declarar, 4 no se puede
    assert.equal((await http(who, 'POST', '/api/skill-map/self', { skillKey: 'comunicacion', level: 4, requestId: rid('es470s-self'), evidenceRefs: view.backings.map((x) => ({ evidenceId: x.evidenceId, version: x.version })) })).status, 422);
    view = (await leadership(who, 'comunicacion', true)).body;
    assert.equal(view.ceiling.max, 4);
    assert.equal((await http(who, 'POST', '/api/skill-map/self', { skillKey: 'comunicacion', level: 4, requestId: rid('es470s-self'), evidenceRefs: (await backings(who, 'comunicacion')).body.backings.map((x) => ({ evidenceId: x.evidenceId, version: x.version })) })).status, 201);
  });

  await t.test('quitar: solo ese respaldo, sin tocar la conversación ni la hoja; el nivel baja; ajeno o de otra habilidad, 404', async () => {
    const who = await ready();
    const first = await back(who, 'comunicacion', 0); await back(who, 'comunicacion', 1);
    const other = await back(who, 'organizacion', 2);
    await http(who, 'POST', '/api/skill-map/skills/comunicacion/recalculate', { requestId: rid('es470s-rec') });
    assert.equal((await mapOf(who, 'comunicacion')).self.level, 3);
    const turnsBefore = (await q('SELECT count(*)::int AS c FROM "ChatTurns" WHERE "UserId"=$1', [who.id]))[0].c;
    assert.equal((await http(b, 'DELETE', `/api/skill-map/skills/comunicacion/backings/${first.evidenceId}`)).status, 404); // ajeno
    assert.equal((await http(who, 'DELETE', `/api/skill-map/skills/comunicacion/backings/${other.evidenceId}`)).status, 404); // de otra habilidad
    assert.equal((await http(who, 'DELETE', '/api/skill-map/skills/comunicacion/backings/abc')).status, 404);
    assert.equal((await http(null, 'DELETE', `/api/skill-map/skills/comunicacion/backings/${first.evidenceId}`)).status, 401);
    const out = await http(who, 'DELETE', `/api/skill-map/skills/comunicacion/backings/${first.evidenceId}`);
    assert.equal(out.status, 200, JSON.stringify(out.body));
    assert.deepEqual([out.body.backings.length, out.body.level, out.body.ceiling.max], [1, 2, 2]);
    assert.equal((await q('SELECT count(*)::int AS c FROM "ChatTurns" WHERE "UserId"=$1', [who.id]))[0].c, turnsBefore);
    assert.equal((await backings(who, 'organizacion')).body.backings.length, 1); // el de otra habilidad sigue
    assert.equal((await q('SELECT "deletedAt" IS NOT NULL AS gone FROM "Evidence" WHERE id=$1', [first.evidenceId]))[0].gone, true);
    assert.equal((await http(who, 'DELETE', `/api/skill-map/skills/comunicacion/backings/${first.evidenceId}`)).status, 404); // ya no está
    // quitar el último deja el mapa sin nivel (null, no 0)
    const last = (await backings(who, 'comunicacion')).body.backings[0];
    const empty = await http(who, 'DELETE', `/api/skill-map/skills/comunicacion/backings/${last.evidenceId}`);
    assert.deepEqual([empty.body.backings.length, empty.body.level], [0, null]);
    assert.equal((await mapOf(who, 'comunicacion')).self, null);
  });

  await t.test('privacidad: las tablas nuevas tienen RLS y la persona las recibe en su exportación', async () => {
    const rls = await q(`SELECT relname, relrowsecurity FROM pg_class WHERE relname IN ('SkillBackings','SkillLeaderships','BackingDrafts')`);
    assert.equal(rls.length, 3);
    assert.ok(rls.every((r) => r.relrowsecurity));
    const personalData = require('../../utils/personalData');
    const text = require('node:fs').readFileSync(require.resolve('../../utils/personalData'), 'utf8');
    for (const key of ['skillBackings', 'skillLeaderships', 'backingDrafts']) assert.ok(text.includes(`'${key}'`), key);
    assert.ok(personalData);
  });
});

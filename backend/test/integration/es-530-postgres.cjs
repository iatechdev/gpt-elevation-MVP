// ES-530 · Editar la frase de una propuesta ANTES de confirmarla (solo aceptadas, propietario, misma limpieza que corregir un respaldo, sin IA).
// PostgreSQL REAL + server.js REAL + IA doble, datos sintéticos. 0 gasto, 0 escrituras en staging.
//   ES530_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54513/postgres node --test test/integration/es-470-servidor-postgres.cjs
// @pg-env ES530_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54513/postgres
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startRealApi } = require('../support/realApi.cjs');

test('ES-530 editar antes de confirmar: PostgreSQL + HTTP', { timeout: 900000 }, async (t) => {
  const { http, mkUser, q, provider } = await startRealApi(t, { envVar: 'ES530_TEST_DATABASE_URL', prefix: 'es530' });
  const catalog = require('../../utils/skillCatalog');
  const facts = require('../../utils/resumeFacts');
  const { getTalkAnswers } = require('../../utils/guidedTalk');
  let n = 0;
  const rid = (p) => `${p}-${String(++n).padStart(6, '0')}`;
  const say = (who, message) => http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', requestId: rid('es530-turn'), message });
  const grant = async (who, purpose) => assert.equal((await http(who, 'PUT', `/api/consents/${purpose}`, { status: 'granted' })).status, 200);
  const propose = (who) => http(who, 'POST', '/api/skill-map/backing/proposals', { locale: 'es' });
  const backings = (who, key) => http(who, 'GET', `/api/skill-map/skills/${key}/backings`);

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
    await facts.addFact(who.id, { requestId: rid('es530-fact'), kind: 'achievement', value: { text: `Ordené el archivo del área ${who.id}` } });
    assert.equal((await http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', action: 'start', requestId: rid('es530-start') })).status, 200);
    for (const text of ANSWERS) assert.equal((await say(who, text)).status, 200);
    await grant(who, 'insights_chat'); await grant(who, 'professional_bridge');
    return who;
  };
  const item = (skillKey, turn) => ({
    skillKey, title: `Caso ${skillKey}`, situation: 'El área tenía los papeles sueltos', responsibility: 'Me encargué de ordenarlos', actions: ['Los clasifiqué por proveedor'],
    delivered: 'Los papeles quedaron clasificados', observedEffect: { known: false }, quotes: [{ turnId: turn.id, quote: turn.text.slice(0, 40) }],
  });

  const a = await ready(); const b = await ready();

  await t.test('editar antes de confirmar: la frase editada queda como la escribió la persona; sin editar, igual; claves ajenas o no aceptadas, 400', async () => {
    const turns = await getTalkAnswers(a.id);
    script.backing = () => JSON.stringify([item('organizacion', turns[0]), item('comunicacion', turns[1])]);
    assert.equal((await propose(a)).status, 200);
    const calls = provider.calls;
    const send = (body, who = a) => http(who, 'POST', '/api/skill-map/backing/confirm', { fromDraft: true, requestId: rid('es530-conf'), ...body });
    // edits de una clave NO aceptada, de otra forma o con basura: 400 y nada se guarda
    for (const bad of [{ accept: ['organizacion'], edits: { comunicacion: 'Otra frase' } }, { accept: ['organizacion'], edits: ['x'] }, { accept: ['organizacion'], edits: { organizacion: 5 } },
      { accept: ['organizacion'], edits: { organizacion: '   ' } }, { accept: ['organizacion'], edits: { organizacion: 'x'.repeat(1001) } }]) {
      assert.equal((await send(bad)).status, 400, JSON.stringify(bad).slice(0, 80));
    }
    assert.equal((await q('SELECT count(*)::int AS c FROM "Evidence" WHERE "UserId"=$1', [a.id]))[0].c, 0);
    // el borrador de A no es de B (410) aunque B mande edits
    assert.equal((await send({ accept: ['organizacion'], edits: { organizacion: 'Frase de B' } }, b)).status, 410);
    const ok = await send({ accept: ['organizacion'], edits: { organizacion: '  Ordené   los papeles\nde 3 proveedores.  ' } });
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    assert.equal(provider.calls, calls, 'editar y confirmar no llama a la IA');
    const view = await backings(a, 'organizacion');
    assert.equal(view.body.backings[0].sentence, 'Ordené los papeles de 3 proveedores.');
    // la otra propuesta sigue en el borrador, con su frase original
    const left = await http(a, 'GET', '/api/skill-map/backing/draft');
    assert.deepEqual(left.body.proposals.map((p) => [p.skillKey, p.sentence]), [['comunicacion', 'Los papeles quedaron clasificados']]);
    // confirmar sin edits conserva la frase original
    assert.equal((await send({ accept: ['comunicacion'] })).status, 201);
    assert.equal((await backings(a, 'comunicacion')).body.backings[0].sentence, 'Los papeles quedaron clasificados');
  });
});

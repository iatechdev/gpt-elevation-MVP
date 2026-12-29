// ES-548 · Confirmar habilidades cuando la persona corrigió un resumen de «Hablar»: una cita tomada de la corrección vigente se acepta; una inventada, no; riesgo excluido;
// si la corrección cambia, lo que la citó queda «para revisión». PostgreSQL REAL + server.js REAL + IA doble, datos sintéticos. 0 IA real, 0 staging. ES y EN.
//   ES548_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54352/postgres node --test test/integration/es-548-postgres.cjs
// @pg-env ES548_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54352/postgres
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startRealApi } = require('../support/realApi.cjs');

test('ES-548 citas con corrección de resumen (PostgreSQL + HTTP)', { timeout: 900000 }, async (t) => {
  const { http, mkUser, q, provider } = await startRealApi(t, { envVar: 'ES548_TEST_DATABASE_URL', prefix: 'es548' });
  const facts = require('../../utils/resumeFacts');
  const catalog = require('../../utils/skillCatalog');
  const evidence = require('../../utils/evidence');
  const proposalToken = require('../../utils/proposalToken');
  const { getTalkAnswers } = require('../../utils/guidedTalk');
  let n = 0;
  const rid = (p) => `${p}-${String(++n).padStart(6, '0')}`;
  const LANGS = {
    es: { answer: 'Cerraba los libros cada mes con un equipo pequeño', summary: 'Coordinabas el cierre mensual.', fix: 'Coordinaba el cierre mensual del área contable con tres personas', invented: 'Dirigía una auditoría internacional completa' },
    en: { answer: 'I closed the books every month with a small team', summary: 'You coordinated the monthly close.', fix: 'I coordinated the monthly close of the accounting area with three people', invented: 'I led a whole international audit' },
  };
  let lang = 'es';
  const say = (who, message) => http(who, 'POST', '/api/chat', { mode: 'guided', lang, requestId: rid('es548-turn'), message });
  const start = (who) => http(who, 'POST', '/api/chat', { mode: 'guided', lang, action: 'start', requestId: rid('es548-start') });
  const talk = async (who) => (await http(who, 'GET', '/api/user/talk')).body;
  const correct = (who, id, text) => http(who, 'PUT', `/api/user/talk/summary/${id}`, text === null ? { status: 'confirmed' } : { status: 'corrected', text, lang });
  const propose = (who) => http(who, 'POST', '/api/skill-map/backing/proposals', { locale: lang });
  const confirm = (who, out, accept) => http(who, 'POST', '/api/skill-map/backing/confirm', { token: out.token, requestId: rid('es548-conf'), proposals: out.proposals, accept });
  const script = { backing: () => '[]' };
  provider.reply = (args) => {
    const prompt = typeof args.messages?.[0]?.content === 'string' ? args.messages[0].content : '';
    if (prompt.includes('which professional abilities')) return script.backing();
    return `${lang === 'es' ? 'Entiendo.' : 'I see.'} ⟦${LANGS[lang].summary}⟧ ${lang === 'es' ? '¿Qué parte decidías tú?' : 'Which part did you decide?'}`;
  };
  const levels = Object.fromEntries([1, 2, 3, 4].map((k) => [k, { es: `nivel ${k}`, en: `level ${k}` }]));
  const def = (name) => ({ type: 'transversal', labels: { es: name, en: name }, rubric: { levels, source: 'Fuente sintética', verifiedBy: 'Revisor sintético', verifiedAt: '2026-10-01' } });
  const draft = await catalog.createDraft();
  for (const key of ['organizacion', 'comunicacion']) await catalog.upsertSkill(draft.id, key, def(key));
  await catalog.publish(draft.id, 1);
  const item = (skillKey, turnId, quote) => ({
    skillKey, title: `Caso ${skillKey}`, situation: 'El área necesitaba cerrar cada mes', responsibility: 'Me encargué del cierre', actions: ['Coordiné el cierre'],
    delivered: 'El cierre quedó listo', observedEffect: { known: false }, quotes: [{ turnId, quote }],
  });

  // Una persona lista: dato confirmado, una respuesta en «Hablar» cuyo resumen la IA marcó, permisos concedidos.
  const ready = async (language) => {
    lang = language;
    const who = await mkUser('user');
    await facts.addFact(who.id, { requestId: rid('es548-fact'), kind: 'achievement', value: { text: `Ordené el archivo del área ${who.id}` } });
    assert.equal((await start(who)).status, 200);
    assert.equal((await say(who, LANGS[language].answer)).status, 200);
    assert.equal((await http(who, 'PUT', '/api/consents/insights_chat', { status: 'granted' })).status, 200);
    const msg = (await talk(who)).messages.filter((m) => m.summary).at(-1);
    const [answer] = (await getTalkAnswers(who.id)).slice(-1);
    return { who, messageId: msg.summary.messageId, turnId: answer.id, language };
  };
  const originsOf = async (who) => (await q(`SELECT "origins" FROM "EvidenceVersions" WHERE "UserId"=$1 ORDER BY id`, [who.id])).map((r) => r.origins).flat();

  for (const language of ['es', 'en']) {
    const L = LANGS[language];
    await t.test(`[${language}] una cita tomada de la corrección vigente se acepta y se confirma (antes: 422 quote_not_found)`, async () => {
      const p = await ready(language);
      assert.equal((await correct(p.who, p.messageId, L.fix)).body.saved, true);
      script.backing = () => JSON.stringify([item('organizacion', p.turnId, L.fix.slice(0, 40))]);
      const out = await propose(p.who);
      assert.equal(out.status, 200, JSON.stringify(out.body));
      assert.deepEqual(out.body.proposals.map((x) => x.skillKey), ['organizacion']);
      const done = await confirm(p.who, out.body, ['organizacion']);
      assert.equal(done.status, 201, JSON.stringify(done.body));
      const [origin] = await originsOf(p.who);
      assert.equal(origin.id, p.turnId);
      assert.match(origin.quoteHash, /^[0-9a-f]{64}$/); assert.match(origin.corrHash, /^[0-9a-f]{64}$/);
      assert.ok(!JSON.stringify(origin).includes(L.fix.slice(0, 20)), 'solo huellas: ni la cita ni la corrección se guardan');
      assert.ok(!origin.sourceRevokedAt);
    });

    await t.test(`[${language}] una cita inventada sigue rechazada (con corrección o sin ella), también directo en evidence.create`, async () => {
      const p = await ready(language);
      await correct(p.who, p.messageId, L.fix);
      const body = (quote) => ({ payload: item('organizacion', 1, 'x'), status: 'confirmed', requestId: rid('es548-direct'), origins: [{ type: 'chat_turn', id: p.turnId, quote }], proposalToken: proposalToken.sign('evidence_proposal', p.who.id).token });
      const direct = async (quote) => { try { await evidence.create(p.who.id, { ...body(quote), payload: { title: 'Caso', situation: 'Cierre mensual', responsibility: { text: 'Me encargué del cierre' }, actions: [{ text: 'Coordiné el cierre' }], delivered: { text: 'Cierre listo' }, observedEffect: { known: false } } }, { ownUse: true }); return 'ok'; } catch (e) { return e.code || e.message; } };
      assert.equal(await direct(L.invented), 'quote_not_found');
      assert.equal(await direct(L.answer.slice(0, 30)), 'ok'); // lo que dijo en su respuesta sigue valiendo
      const other = await ready(language); // sin corrección: la frase de la corrección de otra persona NO sirve
      const stranger = async (quote) => { try { await evidence.create(other.who.id, { ...body(quote), requestId: rid('es548-str'), origins: [{ type: 'chat_turn', id: other.turnId, quote }], proposalToken: proposalToken.sign('evidence_proposal', other.who.id).token, payload: { title: 'Caso', situation: 'Cierre mensual', responsibility: { text: 'Me encargué' }, actions: [{ text: 'Coordiné' }], delivered: { text: 'Listo' }, observedEffect: { known: false } } }, { ownUse: true }); return 'ok'; } catch (e) { return e.code || e.message; } };
      assert.equal(await stranger(L.fix.slice(0, 40)), 'quote_not_found');
    });

    await t.test(`[${language}] si la corrección cambia o se quita, lo que la citó queda «para revisión» (huella; sin texto) y lo derivado se invalida; sin cambio, no se toca`, async () => {
      const p = await ready(language);
      await correct(p.who, p.messageId, L.fix);
      script.backing = () => JSON.stringify([item('organizacion', p.turnId, L.fix.slice(0, 40))]);
      const out = await propose(p.who);
      assert.equal((await confirm(p.who, out.body, ['organizacion'])).status, 201);
      assert.equal((await correct(p.who, p.messageId, L.fix)).body.saved, true); // mismo texto: no cambia
      assert.ok(!(await originsOf(p.who))[0].sourceRevokedAt);
      assert.equal((await q(`SELECT count(*)::int AS c FROM "DerivedInvalidations" WHERE "UserId"=$1 AND reason='source_changed'`, [p.who.id]))[0].c, 0);
      assert.equal((await correct(p.who, p.messageId, `${L.fix} y un cambio`)).body.saved, true);
      assert.ok((await originsOf(p.who))[0].sourceRevokedAt, 'quedó marcada');
      assert.equal((await q(`SELECT count(*)::int AS c FROM "DerivedInvalidations" WHERE "UserId"=$1 AND reason='source_changed'`, [p.who.id]))[0].c, 1);
      assert.equal((await correct(p.who, p.messageId, null)).body.saved, true); // quitar la corrección: ya estaba marcada, no se duplica
      assert.equal((await q(`SELECT count(*)::int AS c FROM "DerivedInvalidations" WHERE "UserId"=$1 AND reason='source_changed'`, [p.who.id]))[0].c, 1);
      const list = await http(p.who, 'GET', '/api/evidence');
      assert.ok(list.body.evidence.some((e) => e.needsReview === true && e.reviewReason === 'source_revoked'), JSON.stringify(list.body).slice(0, 300));
      assert.ok(!JSON.stringify(list.body).includes(L.fix.slice(0, 20)));
    });
  }

  await t.test('una cita que ya estaba en la respuesta no depende de la corrección: cambiarla no la marca', async () => {
    const p = await ready('es');
    await correct(p.who, p.messageId, LANGS.es.fix);
    script.backing = () => JSON.stringify([item('organizacion', p.turnId, LANGS.es.answer.slice(0, 30))]);
    const out = await propose(p.who);
    assert.equal((await confirm(p.who, out.body, ['organizacion'])).status, 201);
    const [origin] = await originsOf(p.who);
    assert.equal(origin.corrHash, undefined);
    await correct(p.who, p.messageId, 'Otra corrección distinta del resumen');
    assert.ok(!(await originsOf(p.who))[0].sourceRevokedAt);
  });

  await t.test('riesgo en la corrección: no se guarda, no sirve de fuente y la cita de esa frase no se acepta', async () => {
    const p = await ready('es');
    const bad = await correct(p.who, p.messageId, 'Quiero morirme y ya no puedo más con el cierre');
    assert.equal(bad.body.saved, false); assert.equal(bad.body.risk, true);
    script.backing = () => JSON.stringify([item('organizacion', p.turnId, 'Quiero morirme y ya no puedo')]);
    const out = await propose(p.who);
    assert.deepEqual(out.body.proposals, []);
    assert.equal((await q(`SELECT count(*)::int AS c FROM "Evidence" WHERE "UserId"=$1`, [p.who.id]))[0].c, 0);
  });

  await t.test('aislamiento: la corrección de una persona no sirve de fuente a otra, aunque cite el mismo id de turno', async () => {
    const a = await ready('es'); const b = await ready('es');
    await correct(a.who, a.messageId, LANGS.es.fix);
    assert.equal(a.turnId === b.turnId, false);
    const turns = await evidence.create(b.who.id, { payload: { title: 'Caso', situation: 'Cierre mensual', responsibility: { text: 'Me encargué' }, actions: [{ text: 'Coordiné' }], delivered: { text: 'Listo' }, observedEffect: { known: false } }, status: 'confirmed', requestId: rid('es548-iso'), origins: [{ type: 'chat_turn', id: a.turnId, quote: LANGS.es.fix.slice(0, 40) }], proposalToken: proposalToken.sign('evidence_proposal', b.who.id).token }, { ownUse: true }).catch((e) => e.status);
    assert.equal(turns, 404);
  });
});

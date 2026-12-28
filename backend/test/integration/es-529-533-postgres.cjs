// ES-529 + ES-533 · «Hablar»: tope de saltos, indicador «Experiencia k de n» y salida a Dirección. PostgreSQL REAL + server.js REAL + IA doble, datos sintéticos. 0 IA real, 0 staging.
//   ES529_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54513/postgres node --test test/integration/es-529-533-postgres.cjs
// @pg-env ES529_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54513/postgres
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startRealApi } = require('../support/realApi.cjs');

test('ES-529/533 Hablar: saltos y foco (PostgreSQL + HTTP)', { timeout: 600000 }, async (t) => {
  const { http, mkUser, provider } = await startRealApi(t, { envVar: 'ES529_TEST_DATABASE_URL', prefix: 'es529' });
  const facts = require('../../utils/resumeFacts');
  const { LIMIT_REPLY, MAX_TALK_SKIPS, MAX_TALK_ANSWERS } = require('../../utils/guidedTalk');
  let n = 0;
  const say = (who, message, extra = {}) => http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', requestId: `es529-turn-${String(++n).padStart(5, '0')}`, message, ...extra });
  const skip = (who, lang = 'es') => http(who, 'POST', '/api/chat', { mode: 'guided', lang, action: 'skip', requestId: `es529-skip-${String(++n).padStart(5, '0')}` });
  const talk = async (who) => (await http(who, 'GET', '/api/user/talk')).body;
  const person = async (jobs = 3) => {
    const who = await mkUser('user');
    for (const [role, organization] of [['Cargo Alfa', 'Empresa Uno'], ['Cargo Beta', 'Empresa Dos'], ['Cargo Gamma', 'Empresa Tres']].slice(0, jobs)) {
      await facts.addFact(who.id, { requestId: `es529-fact-${who.id}-${role.replace(' ', '')}`, kind: 'experience', value: { role, organization, startYear: 2015, endYear: 2018 } });
    }
    return who;
  };

  await t.test('ES-529: 30 saltos con 5 respuestas → 6 llamadas a la IA y 24 mensajes fijos sin IA; el estado viene del servidor; ES y EN', async () => {
    const who = await person();
    for (let i = 0; i < 5; i += 1) assert.equal((await say(who, `Respuesta ${i}`)).status, 200);
    const calls = provider.calls; let fixed = 0;
    for (let i = 0; i < 30; i += 1) {
      const out = await skip(who, i % 2 ? 'en' : 'es');
      assert.equal(out.status, 200, JSON.stringify(out.body));
      if (out.body.limit === 'talk_skips') { fixed += 1; assert.equal(out.body.reply, LIMIT_REPLY.skips[i % 2 ? 'en' : 'es']); }
    }
    assert.equal(provider.calls - calls, MAX_TALK_SKIPS); assert.equal(fixed, 30 - MAX_TALK_SKIPS);
    const after = await talk(who);
    assert.equal(after.skips, MAX_TALK_SKIPS); assert.equal(after.maxSkips, MAX_TALK_SKIPS); // «Saltar» sigue desactivado tras recargar
    assert.equal(after.answers, 5, 'los saltos y los mensajes fijos no cuentan como respuestas');
    // Las respuestas siguen: el tope de saltos no frena a quien quiere contar algo.
    const ok = await say(who, 'Ahora sí cuento algo'); assert.equal(ok.status, 200); assert.equal(ok.body.limit, undefined);
  });

  await t.test('ES-529: 8 saltos en paralelo con 5 hechos → exactamente 1 llamada a la IA', async () => {
    const who = await person();
    for (let i = 0; i < MAX_TALK_SKIPS - 1; i += 1) assert.equal((await skip(who)).status, 200);
    const calls = provider.calls;
    const outs = await Promise.all(Array.from({ length: 8 }, () => skip(who)));
    assert.ok(outs.every((o) => o.status === 200));
    assert.equal(provider.calls - calls, 1); assert.equal(outs.filter((o) => o.body.limit === 'talk_skips').length, 7);
    assert.equal((await talk(who)).skips, MAX_TALK_SKIPS);
  });

  await t.test('ES-529: con los saltos agotados, la crisis alta se interrumpe y la media sigue recibiendo ayuda; sin presupuesto de saltos', async () => {
    const who = await person();
    for (let i = 0; i < MAX_TALK_SKIPS; i += 1) await skip(who);
    assert.equal((await skip(who)).body.limit, 'talk_skips');
    const high = await say(who, 'me quiero morir'); assert.equal(high.status, 200); assert.equal(high.body.interrupted, true);
    const medium = await say(who, 'ya no puedo, no aguanto más'); assert.equal(medium.status, 200); assert.ok(medium.body.reply.length > 0);
    const mediumSkip = await skip(who); assert.equal(mediumSkip.body.limit, 'talk_skips');
  });

  await t.test('ES-529 (R1): un envío bloqueado por reserva de presupuesto no cuenta para el tope cuando el presupuesto se recupera', async () => {
    const who = await person();
    process.env.AI_BUDGET_TOKENS_PER_USER = '50000';
    try {
      for (let i = 0; i < 3; i += 1) { const out = await say(who, `Bloqueada ${i}`); assert.equal(out.body.limit, 'talk_reserved'); }
      assert.equal((await talk(who)).answers, 0);
      process.env.AI_BUDGET_TOKENS_PER_USER = '1000000';
      const calls = provider.calls;
      for (let i = 0; i < MAX_TALK_ANSWERS; i += 1) { const out = await say(who, `Ya con presupuesto ${i}`); assert.equal(out.status, 200); assert.equal(out.body.limit, undefined); }
      assert.equal(provider.calls - calls, MAX_TALK_ANSWERS);
    } finally { process.env.AI_BUDGET_TOKENS_PER_USER = '1000000000'; }
  });

  await t.test('ES-529: aislamiento A/B — los saltos de A no tocan a B', async () => {
    const a = await person(); const b = await person();
    for (let i = 0; i < MAX_TALK_SKIPS; i += 1) await skip(a);
    assert.equal((await talk(a)).skips, MAX_TALK_SKIPS); assert.equal((await talk(b)).skips, 0);
    const calls = provider.calls; assert.equal((await skip(b)).body.limit, undefined); assert.equal(provider.calls - calls, 1);
  });

  await t.test('ES-533: «Experiencia k de n» avanza cada 3 respuestas; con una sola experiencia no hay indicador', async () => {
    const who = await person(3); const seen = [];
    for (let i = 0; i < 7; i += 1) { seen.push((await talk(who)).focus); assert.equal((await say(who, `Respuesta ${i}`)).status, 200); }
    // ES-538: k sigue a la pregunta que se ve (compuesta con las respuestas ANTERIORES a la última): la tercera respuesta recibe aún el cierre de la experiencia 1; la 4.ª pregunta es de la 2.ª.
    assert.deepEqual(seen, [{ index: 1, total: 3 }, { index: 1, total: 3 }, { index: 1, total: 3 }, { index: 1, total: 3 }, { index: 2, total: 3 }, { index: 2, total: 3 }, { index: 2, total: 3 }]);
    assert.deepEqual((await talk(who)).focus, { index: 3, total: 3 }, 'tras la 7.ª respuesta la pregunta ya es de la experiencia 3');
    const solo = await person(1); assert.equal((await talk(solo)).focus, null);
    const two = await person(2); assert.deepEqual((await talk(two)).focus, { index: 1, total: 2 });
  });

  await t.test('ES-538: tras saltar, k usa el mismo número que el prompt (un salto no es una respuesta)', async () => {
    const who = await person(3);
    for (let i = 0; i < 3; i += 1) assert.equal((await say(who, `Respuesta ${i}`)).status, 200);
    assert.deepEqual((await talk(who)).focus, { index: 1, total: 3 }, 'tras la 3.ª respuesta la IA cierra la experiencia 1');
    assert.equal((await skip(who)).status, 200);
    assert.deepEqual((await talk(who)).focus, { index: 2, total: 3 }, 'tras saltar, la pregunta nueva ya es de la experiencia 2');
    assert.equal((await say(who, 'Respuesta 3')).status, 200);
    assert.deepEqual((await talk(who)).focus, { index: 2, total: 3 });
  });

  await t.test('ES-533: el indicador desaparece al recorrer las n experiencias', async () => {
    const three = await person(3); const two = await person(2);
    for (let i = 0; i < 9; i += 1) await say(three, `Tres ${i}`);
    assert.equal((await talk(three)).focus, null);
    for (let i = 0; i < 5; i += 1) await say(two, `Dos ${i}`);
    assert.deepEqual((await talk(two)).focus, { index: 2, total: 2 });
    await say(two, 'Dos 5'); assert.equal((await talk(two)).focus, null);
  });

  await t.test('ES-529 (QA H1): la frase de «Saltar» escrita a mano cuenta como salto (ES y EN) y el marcador de arranque escrito a mano se rechaza', async () => {
    const who = await person(); const { SKIP_TEXT } = require('../../utils/guidedTalk'); const calls = provider.calls; let fixed = 0;
    for (let i = 0; i < 25; i += 1) { const out = await say(who, SKIP_TEXT[i % 2 ? 'en' : 'es'], { lang: i % 2 ? 'en' : 'es' }); assert.equal(out.status, 200); if (out.body.limit === 'talk_skips') fixed += 1; }
    assert.equal(provider.calls - calls, MAX_TALK_SKIPS); assert.equal(fixed, 25 - MAX_TALK_SKIPS);
    assert.equal((await talk(who)).skips, MAX_TALK_SKIPS);
    const start = await say(who, '[guided:start]'); assert.equal(start.status, 400);
  });

  await t.test('ES-533: `limited` solo cuando lo último fue el mensaje fijo de tope o reserva; `skillsConfirmed` viene del servidor', async () => {
    const who = await person(); const directions = require('../../utils/directions');
    const real = directions.confirmedCapacities; const skillMap = require('../../utils/skillMap'); const realCatalog = skillMap.shared.requireCatalog;
    try {
      assert.equal((await talk(who)).limited, false); assert.equal((await talk(who)).skillsConfirmed, 0);
      for (let i = 0; i < MAX_TALK_ANSWERS; i += 1) await say(who, `Respuesta ${i}`);
      assert.equal((await talk(who)).limited, true, 'QA H1: con el cupo agotado el servidor ya dice limited, sin necesitar una 13.ª respuesta');
      assert.equal((await say(who, 'Una más')).body.limit, 'talk_cap');
      assert.equal((await talk(who)).limited, true);
      directions.confirmedCapacities = async () => ['uno', 'dos']; skillMap.shared.requireCatalog = async () => ({ skills: new Map() });
      assert.equal((await talk(who)).skillsConfirmed, 2);
    } finally { directions.confirmedCapacities = real; skillMap.shared.requireCatalog = realCatalog; }
  });
});

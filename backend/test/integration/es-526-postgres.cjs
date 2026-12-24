// ES-526 · «Hablar»: tope de 12 respuestas, rotación del foco por experiencia y piso de presupuesto. PostgreSQL REAL + server.js REAL + IA doble, datos sintéticos. 0 IA real.
//   ES526_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54513/postgres node --test test/integration/es-526-postgres.cjs
// @pg-env ES526_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54513/postgres
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startRealApi } = require('../support/realApi.cjs');

test('ES-526 Hablar: tope, foco y piso (PostgreSQL + HTTP)', { timeout: 600000 }, async (t) => {
  const { http, mkUser, provider, q } = await startRealApi(t, { envVar: 'ES526_TEST_DATABASE_URL', prefix: 'es526' });
  const facts = require('../../utils/resumeFacts');
  const { LIMIT_REPLY, MAX_TALK_ANSWERS } = require('../../utils/guidedTalk');
  const { detectRisk } = require('../../utils/safety');
  let n = 0;
  const say = (who, message, extra = {}) => http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', requestId: `es526-turn-${String(++n).padStart(4, '0')}`, message, ...extra });
  const talk = async (who) => (await http(who, 'GET', '/api/user/talk')).body;
  const last = () => JSON.parse(provider.requests.at(-1));
  const person = async () => {
    const who = await mkUser('user');
    for (const [role, organization] of [['Cargo Alfa', 'Empresa Uno'], ['Cargo Beta', 'Empresa Dos'], ['Cargo Gamma', 'Empresa Tres']]) {
      await facts.addFact(who.id, { requestId: `es526-fact-${who.id}-${role.replace(' ', '')}`, kind: 'experience', value: { role, organization, startYear: 2015, endYear: 2018 } });
    }
    return who;
  };

  await t.test('rotación: el foco cambia cada 3 respuestas, en orden estable; la persona puede hablar de otra cosa igual', async () => {
    const who = await person(); const seen = [];
    for (let i = 0; i < 7; i += 1) {
      const out = await say(who, `Respuesta número ${i} sobre mi trabajo`);
      assert.equal(out.status, 200, JSON.stringify(out.body)); assert.equal(out.body.limit, undefined);
      const sys = last().system; const focus = sys.slice(sys.indexOf('FOCUS FOR THIS QUESTION'));
      seen.push(['Cargo Alfa', 'Cargo Beta', 'Cargo Gamma'].find((r) => focus.includes(r)));
    }
    assert.deepEqual(seen, ['Cargo Alfa', 'Cargo Alfa', 'Cargo Alfa', 'Cargo Beta', 'Cargo Beta', 'Cargo Beta', 'Cargo Gamma']);
  });

  await t.test('tope: tras 12 respuestas la 13.ª y las siguientes reciben un mensaje fijo sin IA; se guardan; el contador no pasa de 12; ES y EN', async () => {
    const who = await person();
    for (let i = 0; i < MAX_TALK_ANSWERS; i += 1) assert.equal((await say(who, `Respuesta ${i}`)).status, 200);
    assert.equal((await talk(who)).answers, 12); assert.equal((await talk(who)).maxAnswers, 12);
    const calls = provider.calls;
    for (const [lang, text] of [['es', 'Sigo contando algo más'], ['en', 'I keep telling more'], ['es', 'Una más']]) {
      const out = await say(who, text, { lang });
      assert.equal(out.status, 200, JSON.stringify(out.body)); assert.equal(out.body.limit, 'talk_cap');
      assert.equal(out.body.reply, LIMIT_REPLY.cap[lang]);
    }
    assert.equal(provider.calls, calls, 'no se llama a la IA');
    const after = await talk(who);
    assert.equal(after.answers, 12); assert.equal(after.ready, true);
    assert.equal(after.messages.at(-1).text, LIMIT_REPLY.cap.es); assert.ok(after.messages.some((m) => m.text === 'Una más'), 'lo escrito se conserva');
    const skip = await http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', action: 'skip', requestId: `es526-skip-${who.id}` });
    assert.equal(skip.status, 200); assert.equal(skip.body.limit, 'talk_cap');
    const camino = (await http(who, 'GET', '/api/user/camino')).body; assert.equal(camino.steps[1].state, 'done');
  });

  await t.test('piso: con menos de 60.000 tokens por gastar no se llama a la IA (mensaje fijo hacia el Mapa); con más sigue normal; la primera pregunta siempre sale', async () => {
    const who = await person(); const calls = provider.calls;
    process.env.AI_BUDGET_TOKENS_PER_USER = '50000';
    try {
      const start = await http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', action: 'start', requestId: `es526-start-${who.id}` });
      assert.equal(start.status, 200); assert.equal(provider.calls, calls + 1);
      const out = await say(who, 'Respuesta con poco presupuesto');
      assert.equal(out.status, 200); assert.equal(out.body.limit, 'talk_reserved'); assert.equal(out.body.reply, LIMIT_REPLY.reserved.es);
      assert.equal(provider.calls, calls + 1);
      process.env.AI_BUDGET_TOKENS_PER_USER = '1000000';
      const ok = await say(who, 'Respuesta con presupuesto suficiente');
      assert.equal(ok.status, 200); assert.equal(ok.body.limit, undefined); assert.equal(provider.calls, calls + 2);
      process.env.AI_TALK_RESERVE_TOKENS = '2000000'; // configurable por entorno
      assert.equal((await say(who, 'Otra con piso alto')).body.limit, 'talk_reserved');
    } finally { process.env.AI_BUDGET_TOKENS_PER_USER = '1000000000'; delete process.env.AI_TALK_RESERVE_TOKENS; }
  });

  await t.test('riesgo medio en el tope: mensaje fijo MÁS la nota de apoyo, sin IA; el contador no se reinicia ni delata la crisis; el riesgo alto sigue interrumpiendo sin IA', async () => {
    const who = await person();
    for (let i = 0; i < MAX_TALK_ANSWERS; i += 1) await say(who, `Respuesta ${i}`);
    const message = 'ya no puedo, no aguanto más'; assert.equal(detectRisk(message).level, 'medium');
    const calls = provider.calls; const out = await say(who, message);
    assert.equal(out.status, 200); assert.ok(out.body.reply.startsWith(LIMIT_REPLY.cap.es)); assert.ok(out.body.reply.length > LIMIT_REPLY.cap.es.length); assert.equal(provider.calls, calls);
    assert.equal((await talk(who)).answers, 12);
    const high = await say(who, 'me quiero morir'); assert.equal(high.body.interrupted, true);
    assert.equal((await talk(who)).answers, 12);
  });

  await t.test('QA B1: sin requestId el tope también vale (16 envíos → 12 llamadas a la IA) y el contador sube', async () => {
    const who = await person(); const calls = provider.calls;
    for (let i = 0; i < 16; i += 1) assert.equal((await http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', message: `Sin id ${i}` })).status, 200);
    assert.equal(provider.calls - calls, MAX_TALK_ANSWERS); assert.equal((await talk(who)).answers, 12);
  });

  await t.test('QA C1: 8 envíos en paralelo con 11 hechos → exactamente 1 llamada a la IA; los demás reciben el mensaje fijo', async () => {
    const who = await person();
    for (let i = 0; i < 11; i += 1) await say(who, `Respuesta ${i}`);
    const calls = provider.calls;
    const outs = await Promise.all(Array.from({ length: 8 }, (_, i) => say(who, `Paralelo ${i}`)));
    assert.ok(outs.every((o) => o.status === 200), JSON.stringify(outs.map((o) => o.status)));
    assert.equal(provider.calls - calls, 1); assert.equal(outs.filter((o) => o.body.limit === 'talk_cap').length, 7);
    assert.equal((await talk(who)).answers, 12);
  });

  await t.test('C1: una llamada fallida no deja la cuenta bloqueada (libera su lugar)', async () => {
    const who = await person();
    for (let i = 0; i < 11; i += 1) await say(who, `Respuesta ${i}`);
    const prior = provider.reply; provider.reply = () => { throw new Error('caída sintética'); };
    const failed = await say(who, 'Esta falla'); assert.ok([502, 503].includes(failed.status), String(failed.status));
    provider.reply = prior;
    const ok = await say(who, 'Esta sí'); assert.equal(ok.status, 200); assert.equal(ok.body.limit, undefined);
  });

  await t.test('HU-02: la 3.ª respuesta de cada experiencia pide resumir y ofrecer la siguiente o el mapa; las demás no', async () => {
    const who = await person(); const flags = [];
    for (let i = 0; i < 6; i += 1) { await say(who, `Respuesta ${i}`); flags.push(last().system.includes('THIRD EXCHANGE')); }
    assert.deepEqual(flags, [false, false, true, false, false, true]);
  });

  await t.test('propietario: el tope y el piso son por persona (otra persona no se ve afectada)', async () => {
    const a = await person(); const b = await person();
    for (let i = 0; i < MAX_TALK_ANSWERS; i += 1) await say(a, `Respuesta ${i}`);
    assert.equal((await say(a, 'extra')).body.limit, 'talk_cap');
    const out = await say(b, 'Respuesta de la otra persona'); assert.equal(out.status, 200); assert.equal(out.body.limit, undefined);
    assert.equal((await talk(b)).answers, 1);
    void q;
  });
});

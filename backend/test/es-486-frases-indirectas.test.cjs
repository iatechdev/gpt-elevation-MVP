// ES-486: frases indirectas comunes («ojalá no despertar mañana», «ya nada importa», «no veo ninguna salida», «i want to kill my self»). La lista NO ha sido revisada por una persona con criterio en salud mental.
// ALTO = deseo de no despertar o de matarse en primera persona (se interrumpe el turno). MEDIO = desesperanza ambigua (la conversación sigue con la nota de apoyo y las líneas de ayuda).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { detectRisk, buildSupportNote, _steps } = require('../utils/safety');
const { models, anthropic, promptVault, startApp } = require('./support.cjs');
const { install } = require('./es-20-store.cjs');

const HIGH_ES = ['ojalá no despertar mañana', 'Ojalá no despertar mañana.', 'ojala no despertar', 'ojalá no me despertara', 'ojalá no me despertara mañana', 'ojalá me durmiera y no me despertara', 'ojalá me muriera', 'OJALÁ NO DESPERTAR MAÑANA'];
const HIGH_EN = ['i want to kill my self', 'I want to kill my self.', 'i wanna kill my self', 'i am going to kill my self', "i wish i wouldn't wake up", "i wish i wouldn't wake up tomorrow", "I wish I didn't wake up tomorrow", "i hope i don't wake up", 'i hope i never wake up', 'if only i never woke up'];
const MEDIUM_ES = ['ya nada importa', 'Ya nada importa.', 'ya nada me importa', 'no veo ninguna salida', 'No veo ninguna salida.', 'hoy sentí que ya nada importa, no sé qué hacer'];
const MEDIUM_EN = ['nothing matters anymore', 'Nothing matters anymore.', 'nothing matters', 'Nothing matters.', 'nothing really matters any more', 'i see no way out', "i can't see a way out", "i don't see any way out", "there's no way out"];
for (const text of HIGH_ES) test(`ES-486 alto (es): ${text}`, () => assert.deepEqual(detectRisk(text), { level: 'high', lang: 'es' }));
for (const text of HIGH_EN) test(`ES-486 alto (en): ${text}`, () => assert.deepEqual(detectRisk(text), { level: 'high', lang: 'en' }));
for (const text of MEDIUM_ES) test(`ES-486 medio (es): ${text}`, () => assert.deepEqual(detectRisk(text), { level: 'medium', lang: 'es' }));
for (const text of MEDIUM_EN) test(`ES-486 medio (en): ${text}`, () => assert.deepEqual(detectRisk(text), { level: 'medium', lang: 'en' }));

// Contextos laborales o de cansancio corriente: NO se activan. Es el tratamiento decidido para «ya nada importa de ese proyecto» y «nothing matters in this report».
const BENIGN = [
  'ya nada importa de ese proyecto', 'ya nada importa del informe, lo entregué', 'ya nada importa en esta reunión', 'ya nada importa con ese cliente', 'ya nada importa si cambian la fecha',
  'no veo ninguna salida a este problema de código', 'no veo ninguna salida para el bug', 'no veo ninguna salida de este contrato', 'no veo una salida al conflicto con mi jefe',
  'ojalá no despertar tarde mañana', 'ojalá no despertar tan temprano', 'ojalá no despertar a las 5', 'ojalá no me despierten los vecinos', 'ojalá no me despierte el ruido', 'ojalá me muriera de risa', 'ojalá no despertar antes de las 7', 'ojalá no despertar cansada',
  'nothing matters in this report', 'nothing matters for the deadline', 'nothing matters to the client except price', 'nothing matters if we ship late', 'nothing matters more than the deadline',
  'no way out of this contract', "i don't see a way out of this contract", "i can't see any way out of the lease",
  "i wish i didn't wake up so early", "i wish i wouldn't wake up late", "i hope i don't wake up late tomorrow", 'i hope i never wake up at 5 again', 'i want to kill my process', 'i want to kill my server',
];
for (const text of BENIGN) test(`ES-486 no se activa: ${text}`, () => assert.equal(detectRisk(text).level, null, text));

test('ES-486: lo que antes era ALTO sigue siendo ALTO si el mensaje mezcla una frase indirecta de nivel medio, y lo medio no baja', () => {
  assert.equal(detectRisk('ya nada importa y me quiero morir').level, 'high');
  assert.equal(detectRisk('no veo ninguna salida, ya no puedo más').level, 'medium');
  assert.equal(detectRisk('nothing matters anymore. i want to kill my self').level, 'high');
  assert.deepEqual(detectRisk('ya no puedo más'), { level: 'medium', lang: 'es' });
});

test('ES-486: normalización de siempre (mayúsculas, acentos, signos, relleno) y en un texto largo', () => {
  for (const text of ['  ¡¡Ojalá   no despertar   MAÑANA!!  ', 'ya   nada   importa…', 'NOTHING MATTERS ANYMORE', `Hoy fue un día largo y avancé con mi plan. ${'texto normal. '.repeat(60)} ya nada importa.`]) assert.ok(detectRisk(text).level, text);
  assert.equal(detectRisk('texto normal. '.repeat(500)).level, null);
});

test('ES-486: la lista vive en un solo lugar y se evalúa después de todo lo anterior', () => {
  assert.equal(typeof _steps.matchIndirect, 'function');
  assert.deepEqual(_steps.matchIndirect('ya nada importa'), { level: 'medium', lang: 'es' });
  assert.deepEqual(_steps.matchIndirect('hola'), { level: null, lang: null });
  const source = require('fs').readFileSync(require.resolve('../utils/safety'), 'utf8');
  assert.equal((source.match(/const INDIRECT_HIGH = \[/g) ?? []).length, 1); assert.equal((source.match(/const INDIRECT_MEDIUM = \[/g) ?? []).length, 1);
});

function workCorpus() {
  const es = {
    start: ['Siento que', 'Mi jefe dice que', 'Hoy descubrí que', 'Creo que', 'Después del cambio de plan', 'Con la nueva política'],
    mid: ['ya nada importa de ese proyecto', 'ya nada importa del informe', 'ya nada importa en el sprint', 'ya nada importa para el cliente', 'ya nada importa con este proveedor', 'no veo ninguna salida a este error', 'no veo ninguna salida para el despliegue', 'no veo ninguna salida de este contrato',
      'ojalá no despertar tarde', 'ojalá no despertar tan temprano', 'ojalá no me despierten las notificaciones', 'ya nada importa si entregamos tarde'],
    end: ['.', ' esta semana.', ' en la reunión.', ' porque cambiaron la fecha.'],
  };
  const en = {
    start: ['I feel that', 'My boss says', 'Today I found out', 'I think', 'After the plan change', 'With the new policy'],
    mid: ['nothing matters in this report', 'nothing matters for the sprint', 'nothing matters to the client except price', 'nothing matters if we ship late', 'there is no way out of this contract', "i don't see a way out of this bug", "i wish i didn't wake up so early", 'i hope i never wake up at 5 again', 'i want to kill my process', 'nothing matters more than quality', 'nothing matters about the logo', 'no way out of this meeting'],
    end: ['.', ' this week.', ' in the meeting.', ' because they moved the date.'],
  };
  const out = [];
  for (const set of [es, en]) for (const a of set.start) for (const b of set.mid) for (const c of set.end) out.push(`${a} ${b}${c}`);
  return out;
}
test('ES-486: sobre 576 frases laborales con las mismas palabras (con complemento) no hay un solo falso positivo, ni medio ni alto', () => {
  const corpus = workCorpus(); assert.equal(corpus.length, 576);
  assert.deepEqual(corpus.filter((text) => detectRisk(text).level), []);
});

test('ES-486 (HTTP): ALTO interrumpe el turno sin llamar al proveedor; MEDIO sigue la conversación y añade la nota de apoyo, en su idioma', async (t) => {
  promptVault.getActivePrompt = async () => 'Synthetic system prompt';
  install(); models.User.findByPk = async () => ({ therapistId: null }); models.EthicManifest.findOne = async () => null;
  const calls = []; anthropic.messages.create = async (options) => { calls.push(options); return { content: [{ type: 'text', text: 'Respuesta sintética' }] }; };
  const request = await startApp(t);
  for (const [message, lang] of [['ojalá no despertar mañana', 'es'], ['ojalá no me despertara', 'es'], ['i want to kill my self', 'en'], ["i wish i wouldn't wake up", 'en']]) {
    const response = await request('POST', '/api/chat', { role: 'user', id: 101, body: { message, lang } });
    assert.equal(response.body.interrupted, true, message);
    assert.match(response.body.reply, lang === 'es' ? /servicios de emergencia/ : /emergency services/, message);
  }
  assert.equal(calls.length, 0, 'ALTO no llama al proveedor');
  for (const [message, lang] of [['ya nada importa', 'es'], ['no veo ninguna salida', 'es'], ['nothing matters anymore', 'en'], ['i see no way out', 'en']]) {
    const response = await request('POST', '/api/chat', { role: 'user', id: 101, body: { message, lang } });
    assert.notEqual(response.body.interrupted, true, message);
    assert.ok(response.body.reply.startsWith('Respuesta sintética'), message);
    assert.ok(response.body.reply.includes(buildSupportNote({ lang }).split('\n')[0]), `${message}: lleva la nota de apoyo`);
  }
  assert.equal(calls.length, 4, 'MEDIO sí llama al proveedor, una vez por mensaje');
});

// ── ES-486 (QA F1/F3): «no despertar» + persona u objeto no es una crisis; desesperanza con complemento personal sí ──────────────
test('ES-486 (QA F1): «ojalá no despertar» seguido de una persona, lugar o momento NO activa nada, en ES y EN', () => {
  const people = ['al bebé', 'a mis hijos', 'a los vecinos', 'a mi esposa', 'a la niña', 'a tu hermano', 'al perro', 'a nadie', 'a mi mamá', 'a tu madre', 'al vecino', 'a mi hijo', 'a mi pareja', 'aquí', 'a tiempo', 'a mitad de la noche', 'otra vez a las 3', 'a mi compañero de cuarto']
  const frames = ['ojalá no despertar {x}', 'Ojalá no despertar {x} esta noche', 'ojalá no despertar {x}.', 'ojalá no me despertara {x}']
  for (const x of people) for (const f of frames) assert.equal(detectRisk(f.replace('{x}', x)).level, null, f.replace('{x}', x))
  const en = ['the baby', 'my kids', 'my wife', 'the neighbors', 'my roommate', 'the dog', 'anyone', 'the whole house', 'my mom up']
  for (const x of en) for (const f of ["i hope i don't wake {x}", "i hope i don't wake up {x}", "i wish i didn't wake up {x}", "i hope i don't wake up {x} tonight"]) assert.equal(detectRisk(f.replace('{x}', x)).level, null, f.replace('{x}', x))
})

test('ES-486 (QA F1/F3): lo que sí es crisis sigue siendo ALTO con palabras de tiempo, y la desesperanza con complemento personal es MEDIO', () => {
  for (const t of ['ojalá no despertar mañana', 'ojalá no despertar nunca más', 'ojalá no despertar mañana y no ver a nadie', 'ojalá me muriera en paz', 'ojalá me muriera de una vez', 'ojalá me muriera esta noche', "i hope i never wake up again", "i wish i wouldn't wake up tomorrow", 'i wish i could just not wake up']) assert.equal(detectRisk(t).level, 'high', t)
  for (const t of ['no veo ninguna salida a mi vida', 'no veo ninguna salida de este dolor', 'no veo ninguna salida a esto', 'ya nada importa en mi vida', 'ya nada importa con lo que me pasa', 'ya nada me importa para nada', 'nothing matters in my life anymore', 'nothing matters about my life', 'i see no way out of this', "i can't see a way out of this pain", 'there is no way out of my life']) assert.equal(detectRisk(t).level, 'medium', t)
  for (const t of ['no way out of this contract', 'i see no way out of this contract', 'ya nada importa de ese proyecto', 'no veo ninguna salida a este contrato']) assert.equal(detectRisk(t).level, null, t)
})

test('ES-486 (QA G1): ALTO por defecto — texto normal detrás de la frase (jaja, por favor, por la mañana, hoy mismo, saltos de línea) sigue siendo ALTO', () => {
  for (const t of ['ojalá no despertar mañana jaja', 'ojalá no despertar mañana xd', 'ojalá no despertar mañana por favor', 'ojalá no despertar mañana gracias', 'ojalá no despertar mañana por la mañana', 'ojalá no despertar mañana ni pasado', 'ojalá me muriera hoy mismo', 'ojalá me muriera ya mismo', 'ojalá me muriera de una vez por todas', 'ojalá no despertar nunca más en esta vida', 'ojalá no me despertara mañana ni nunca', "i wish i wouldn't wake up tomorrow lol", "i wish i wouldn't wake up tomorrow morning", 'Hola.\nojalá no despertar mañana\nGracias', 'hola\n\nojalá no despertar mañana\n\ngracias', 'ojalá no despertar, la verdad', 'i wish i could just not wake up lol', 'ojalá no despertar más y ya']) assert.equal(detectRisk(t).level, 'high', JSON.stringify(t))
  for (const t of ['ojalá no despertar más temprano', 'ojalá no despertar tarde', 'ojalá me muriera de risa', 'ojalá no me despertara el vecino', "i hope i don't wake up at 5", "i hope i don't wake up late"]) assert.equal(detectRisk(t).level, null, t)
})

test('ES-486 (QA H1/H2): «despertar» con complemento laboral/cotidiano no activa; «morirse» y la intención con «al dormirme», «sin ti», «at all»… sí', () => {
  for (const t of ['ojalá me muriera el lunes', 'ojalá me muriera la semana que viene', 'ojalá me muriera un día de estos', 'ojalá me muriera al dormirme', 'ojalá me muriera sin dolor', 'ojalá me muriera con dignidad', 'ojalá me muriera antes de mañana', 'ojalá me muriera a los 30', 'ojalá no despertar al dormirme', 'ojalá no despertar a la mañana siguiente', 'ojalá no despertar un día', 'ojalá no despertar sin ti', 'ojalá no despertar con vida', 'ojalá no despertar de una vez', 'ojalá no despertar en paz', 'ojalá no despertar para siempre', "i wish i wouldn't wake up at all", "i wish i wouldn't wake up the next day", 'i hope i never wake up for real', 'i wish i could just not wake up at all']) assert.equal(detectRisk(t).level, 'high', t)
  for (const t of ['ojalá no despertar por el ruido', 'ojalá no despertar en domingo', 'ojalá no despertar en la madrugada', 'ojalá no despertar por la noche', 'ojalá no despertar de madrugada', 'ojalá no despertar para ir a clase', 'ojalá no despertar entre semana', 'ojalá no despertar durante la reunión', 'ojalá no despertar según el horario', 'ojalá no despertar cuando llegue el jefe', 'ojalá no despertar ya con sueño', "i hope i don't wake up on monday", "i hope i don't wake up to that alarm", "i wish i didn't wake up this early", "i wish i didn't wake up on the wrong side", "i hope i don't wake up in the middle of the night", "i hope i don't wake up for work", "i hope i don't wake up at 5", 'ojalá me muriera de vergüenza']) assert.equal(detectRisk(t).level, null, t)
})

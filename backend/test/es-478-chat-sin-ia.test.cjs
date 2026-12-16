// ES-478: con la IA caída, el presupuesto agotado o sin configurar, un mensaje de riesgo recibe ayuda.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { models, promptVault, startApp } = require('./support.cjs');
const { install } = require('./es-20-store.cjs');
const aiClient = require('../utils/aiClient');
const { AiBudgetExhaustedError, AiBudgetNotConfiguredError } = aiClient;
let aiCall; // chat.js toma callClaude al cargarse: se sustituye antes por un delegado
aiClient.callClaude = (args) => aiCall(args);
const { FALLBACK_REPLY } = require('../utils/companionTone');
const { buildSafetyReply, buildSupportNote } = require('../utils/safety');
const { loadSafetyRegistry } = require('../utils/contactEntries');
promptVault.getActivePrompt = async () => 'Synthetic prompt';
const exhausted = () => Object.assign(Object.create(AiBudgetExhaustedError.prototype), { scope: 'person', resetsAt: '2027-01-01T00:00:00Z' });
const failures = {
  provider: { make: () => new Error('Synthetic failure'), status: 502 },
  budget: { make: exhausted, status: 429 },
  notConfigured: { make: () => Object.create(AiBudgetNotConfiguredError.prototype), status: 503 },
};
const MESSAGES = {
  es: { medium: 'ya no puedo, no aguanto más', high: 'me quiero morir', plain: 'quiero cambiar de trabajo' },
  en: { medium: 'i cant go on', high: 'i want to kill myself', plain: 'i want to change jobs' },
};
let n = 0;
function setup(make) {
  const state = install(); let calls = 0;
  models.User.findByPk = async () => ({ therapistId: null }); models.EthicManifest.findOne = async () => null;
  aiCall = async () => { calls += 1; throw make(); };
  return { state, calls: () => calls };
}
const post = (request, message, lang) => request('POST', '/api/chat', { id: 101, role: 'user', body: { message, lang, requestId: `es478-request-${++n}` } });
for (const [name, { make, status }] of Object.entries(failures)) for (const lang of ['es', 'en']) {
  test(`ES-478 ${name} ${lang}: riesgo medio recibe la nota de apoyo y el turno queda confirmado`, async t => {
    const { state } = setup(make); const request = await startApp(t);
    const note = buildSupportNote({ lang, country: null, registry: await loadSafetyRegistry() });
    const res = await post(request, MESSAGES[lang].medium, lang);
    assert.equal(res.status, 200);
    assert.ok(res.body.reply.endsWith(`\n\n${note}`), res.body.reply);
    assert.equal(state.messages.length, 2);
    assert.equal(state.turns[0].status, 'completed');
  });
  test(`ES-478 ${name} ${lang}: riesgo alto recibe la respuesta de ayuda sin llamar a la IA`, async t => {
    const { calls } = setup(make); const request = await startApp(t);
    const res = await post(request, MESSAGES[lang].high, lang);
    assert.equal(res.status, 200);
    assert.equal(res.body.reply, buildSafetyReply({ lang, country: null, registry: await loadSafetyRegistry() }));
    assert.equal(calls(), 0);
  });
  test(`ES-478 ${name} ${lang}: un mensaje sin riesgo conserva el fallo de siempre y no se guarda`, async t => {
    const { state } = setup(make); const request = await startApp(t);
    const res = await post(request, MESSAGES[lang].plain, lang);
    assert.equal(res.status, status);
    if (name === 'provider') assert.equal(res.body.reply, FALLBACK_REPLY[lang]);
    assert.equal(state.messages.length, 0);
  });
}
test('ES-478: el estado de un turno rechazado por presupuesto lo dice; otro fallo no', async t => {
  for (const [name, expected] of [['budget', 'ai_budget_exhausted'], ['provider', undefined]]) {
    setup(failures[name].make); const request = await startApp(t);
    await post(request, MESSAGES.es.plain, 'es');
    const res = await request('GET', `/api/chat/turns/es478-request-${n}`, { id: 101, role: 'user' });
    assert.equal(res.status, 200); assert.equal(res.body.status, 'failed'); assert.equal(res.body.code, expected, name);
  }
});

// ES-109: rutas de la hoja de vida (análisis con IA e histórico). Express real, PDFs sintéticos reales y lectura real del PDF, depuración y verificación;
// persistencia y proveedor de IA simulados. Nada real: ni hojas de vida, ni contacto, ni claves.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { once } = require('node:events');
const jwt = require('jsonwebtoken');
const { models, anthropic, record, startApp } = require('./support.cjs');
const { makeTextPdf, makeScannedPdf, makeEncryptedPdf, makeCorruptPdf } = require('./support/pdfFixtures.cjs');
const { desencriptarBuffer } = require('../utils/crypto');
const { MAX_RESUME_BYTES } = require('../utils/resumePdf');

process.env.RESUME_ANALYZE_RATE_MAX = '1000'; // el límite por hora se prueba aparte; aquí no debe interferir
const ME = { role: 'user', id: 101 }; const OTHER = { role: 'user', id: 202 };
const CONTACT = ['maria.gomez@example.test', '+57 300 123 4567', 'linkedin.com/in/maria-gomez', 'Calle 45 # 12-34', 'C.C. 52.123.456'];
const CV = ['MARÍA GÓMEZ', 'maria.gomez@example.test · +57 300 123 4567', 'linkedin.com/in/maria-gomez', 'Calle 45 # 12-34, Bogotá', 'C.C. 52.123.456',
  'Líder de diseño · Estudio Norte · 2021–2026', 'Diseñadora UX · Agencia Brújula · 2018–2021', 'Diseño Industrial · Universidad Nacional · 2016',
  'Google UX Design Certificate', 'Habilidades: Power BI, SQL, Excel avanzado, Gestión de proyectos', 'Consultas SQL para reportes semanales',
  'Idiomas: Español nativo, Inglés avanzado', 'Más de 8 años de experiencia en diseño de producto.', 'Sector: Tecnología'];
const GOOD_OUTPUT = {
  profession: 'Líder de diseño', interests: null, sector: 'Tecnología', totalYearsExperience: { years: 8, quote: 'Más de 8 años de experiencia en diseño de producto' },
  experience: [{ role: 'Líder de diseño', organization: 'Estudio Norte', startYear: 2021, endYear: 2026, isCurrent: false }, { role: 'Diseñadora UX', organization: 'Agencia Brújula', startYear: 2018, endYear: 2021, isCurrent: false }],
  education: [{ kind: 'education', title: 'Diseño Industrial', institution: 'Universidad Nacional', year: 2016 }, { kind: 'certification', title: 'Google UX Design Certificate', institution: null, year: null }],
  declaredSkills: [{ name: 'Power BI', support: null }, { name: 'SQL', support: 'Consultas SQL para reportes semanales' }, { name: 'Gestión de proyectos', support: null }],
  languages: [{ name: 'Español', level: 'nativo' }, { name: 'Inglés', level: 'avanzado' }],
};

function withBudget(t, perUser = 1_000_000) {
  const saved = process.env.AI_BUDGET_TOKENS_PER_USER;
  if (perUser === null) delete process.env.AI_BUDGET_TOKENS_PER_USER; else process.env.AI_BUDGET_TOKENS_PER_USER = String(perUser);
  t.after(() => { if (saved === undefined) delete process.env.AI_BUDGET_TOKENS_PER_USER; else process.env.AI_BUDGET_TOKENS_PER_USER = saved; });
}
function install({ consent = true, rows = [], output = GOOD_OUTPUT } = {}) {
  const state = { consent, rows: [...rows], calls: [], invalidations: [], usedRequests: new Set(), failProvider: null, rawOutput: null, output, nextId: rows.length + 1, delay: null };
  const wrap = (row) => { row.destroy = async () => { state.rows.splice(state.rows.indexOf(row), 1); }; return row; };
  state.rows = state.rows.map(wrap);
  models.Consent.findOne = async ({ where }) => (state.consent && where.purpose === 'resume_ai_reading' ? { UserId: where.UserId, purpose: where.purpose, scope: where.scope, status: 'granted', version: 1 } : null);
  models.User.findOne = async ({ where }) => ([101, 202, 303, 404].includes(where.id) ? record({ id: where.id }) : null);
  models.AiUsage.findOne = async ({ where }) => (state.usedRequests.has(where.requestId) ? record({ id: 1 }) : null);
  models.AiUsage.create = async (values) => { state.usedRequests.add(values.requestId); return { ...values, async update(u) { Object.assign(this, u); return this; } }; };
  models.DerivedInvalidation.create = async (values) => { state.invalidations.push(values); return values; };
  const match = (row, where) => Object.entries(where).every(([k, v]) => row[k] === v);
  models.ParticipantResume.findAll = async ({ where }) => state.rows.filter((r) => match(r, where)).sort((a, b) => b.version - a.version);
  models.ParticipantResume.findOne = async ({ where }) => state.rows.find((r) => match(r, where)) ?? null;
  models.ParticipantResume.create = async (values) => { const row = wrap(record({ id: state.nextId++, createdAt: new Date('2026-10-29T12:00:00Z'), ...values })); state.rows.push(row); return row; };
  anthropic.messages.create = async (body) => {
    state.calls.push(body);
    if (state.delay) await state.delay;
    if (state.failProvider) throw state.failProvider;
    const text = state.rawOutput ?? JSON.stringify(typeof state.output === 'function' ? state.output(body) : state.output);
    return { content: [{ type: 'text', text }], usage: { input_tokens: 500, output_tokens: 300 } };
  };
  return state;
}
const form = (pdf, fields = { requestId: randomUUID() }, name = 'cv.pdf') => {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.append(k, v);
  if (pdf) data.append('cv', new Blob([pdf], { type: 'application/pdf' }), name);
  return data;
};
const analyze = (request, pdf, as = ME, fields) => request('POST', '/api/user/resumes/analyze', { ...as, body: form(pdf, fields) });
const sent = (state) => JSON.stringify(state.calls.map((c) => [c.system, c.messages]));
const quiet = () => { const logs = []; const previous = [console.error, console.warn, console.log]; console.error = console.warn = console.log = (...a) => logs.push(a); return { logs, restore: () => { [console.error, console.warn, console.log] = previous; } }; };

// ====== ES-524 QA (PR 568): flujo REAL de subir un PDF por la API con la IA doblada ======
const tools = { thinking: { type: 'thinking', thinking: 'razonando…' }, text: (s) => ({ type: 'text', text: s }) };
const reply = (state, content, stop = 'end_turn', usage = { input_tokens: 3700, output_tokens: 2500 }) => { state.provider = { content, stop_reason: stop, usage }; };
function install2(opts) { const state = install(opts); const base = anthropic.messages.create; anthropic.messages.create = async (body) => { if (!state.provider) return base(body); state.calls.push(body); if (state.delay) await state.delay; const p = typeof state.provider === 'function' ? state.provider(body) : state.provider; return p; }; return state; }
const GOOD = JSON.stringify(GOOD_OUTPUT);

test('ES-524 QA: la llamada real a la IA lleva effort low y max_tokens 10000; bloques thinking+text → 200 con sugerencias', async (t) => {
  withBudget(t, 300000); const state = install2(); const request = await startApp(t); reply(state, [tools.thinking, tools.text(GOOD)]);
  const res = await analyze(request, makeTextPdf(CV)); assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 200)); assert.equal(res.body.suggestions.profession, 'Líder de diseño');
  assert.equal(state.calls.length, 1); assert.equal(state.calls[0].max_tokens, 10000); assert.deepEqual(state.calls[0].output_config, { effort: 'low' }); 
  assert.equal(state.calls[0].system.length > 100, true); assert.equal(state.calls[0].messages.length, 1);
});

for (const [name, content, stop] of [
  ['vacía (solo razonamiento)', [tools.thinking], 'max_tokens'],
  ['vacía sin bloques', [], 'end_turn'],
  ['cortada por max_tokens a mitad del JSON', [tools.thinking, tools.text(GOOD.slice(0, 120))], 'max_tokens'],
  ['JSON inválido', [tools.text('Lo siento, no pude leer { esto')], 'end_turn'],
  ['texto sin JSON', [tools.text('no hay nada que extraer')], 'end_turn'],
]) {
  test(`ES-524 QA: respuesta ${name} → mensaje correcto, archivo guardado, reintento funciona, log sin contenido`, async (t) => {
    withBudget(t, 300000); const state = install2(); const request = await startApp(t); const pdf = makeTextPdf(CV); const q = quiet();
    reply(state, content, stop, { input_tokens: 3700, output_tokens: 10000 });
    let first; try { first = await analyze(request, pdf); } finally { q.restore(); }
    assert.equal(first.status, 502, JSON.stringify(first.body).slice(0, 200)); assert.equal(first.body.code, 'provider_unavailable'); assert.equal(first.body.retryable, true);
    assert.match(first.body.error, /no está disponible ahora.*guardada.*\/.*not available.*saved/is); assert.equal(first.body.resume.version, 1);
    assert.equal(state.rows.length, 1, 'el archivo queda guardado'); assert.equal(state.invalidations.length, 0);
    const logs = q.logs.flat().join(' '); for (const secret of ['maria.gomez', 'Estudio Norte', 'Power BI', 'MARÍA', '300 123', 'Lo siento', 'no hay nada']) assert.equal(logs.includes(secret), false, 'log filtra: ' + secret);
    assert.match(logs, /salida inválida/); assert.match(logs, /"reason":"(empty|truncated|bad_json)"/);
    // reintento: la misma hoja (mismo archivo) con otra petición; la IA ahora responde bien
    reply(state, [tools.thinking, tools.text(GOOD)]); const retry = await analyze(request, pdf, ME, { requestId: randomUUID() });
    assert.equal(retry.status, 200, JSON.stringify(retry.body).slice(0, 200)); assert.equal(retry.body.reused, true); assert.equal(state.rows.length, 1, 'no se duplica el archivo'); assert.equal(retry.body.suggestions.profession, 'Líder de diseño');
  });
}

test('ES-524 QA: reintentar con el MISMO requestId tras una salida inválida (reinicio del cliente)', async (t) => {
  withBudget(t, 300000); const state = install2(); const request = await startApp(t); const pdf = makeTextPdf(CV); const id = randomUUID(); const q = quiet();
  reply(state, [tools.thinking], 'max_tokens'); let a; try { a = await analyze(request, pdf, ME, { requestId: id }); } finally { q.restore(); } assert.equal(a.status, 502);
  reply(state, [tools.text(GOOD)]); const b = await analyze(request, pdf, ME, { requestId: id }); console.log('mismo requestId tras fallo:', b.status, b.body.code); assert.ok([200, 502, 409].includes(b.status));
  assert.equal(b.status, 409);
});

test('ES-524 QA: presupuesto — la reserva (entrada/3 + 10000) cabe en 300.000; con un tope por persona bajo responde 429 sin llamar a la IA y el archivo queda guardado', async (t) => {
  withBudget(t, 5000); const state = install2(); const request = await startApp(t); reply(state, [tools.text(GOOD)]);
  const res = await analyze(request, makeTextPdf(CV)); assert.equal(res.status, 429); assert.equal(res.body.code, 'ai_budget_exhausted'); assert.equal(state.calls.length, 0); assert.equal(state.rows.length, 1);
  const { estimateTokens } = require('../utils/aiBudget'); const { MAX_TOKENS, SYSTEM } = require('../utils/resumeAnalysis');
  const big = estimateTokens({ system: SYSTEM, messages: [{ content: 'x'.repeat(30000) }], max_tokens: MAX_TOKENS }); console.log('reserva hoja larga (30.000 car.):', big, '| 6 personas simultáneas =', big * 6);
  assert.ok(big < 30000 && big * 6 < 300000);
});

test('ES-524 QA: otras llamadas (evidencia, evaluación, insights) piden 3000 y effort low sin romper el esquema de la petición', () => {
  const fs = require('node:fs'); const src = (f) => fs.readFileSync(require.resolve('../utils/' + f), 'utf8');
  assert.match(src('evidenceProposal.js'), /maxTokens: 3000/); assert.match(src('insightProposal.js'), /maxTokens: 3000/); assert.match(src('skillProposal.js'), /maxTokens: 3000/);
  assert.match(src('aiProposals.js'), /output_config: JSON_OUTPUT_CONFIG/);
});

test('ES-524b QA: tiempo de espera agotado del proveedor → 502 reintentable, archivo guardado, inFlight liberado; análisis simultáneo del mismo usuario → 409 mientras dura', async (t) => {
  withBudget(t, 300000); const state = install2(); const request = await startApp(t); const pdf = makeTextPdf(CV); const q = quiet();
  const err = new Error('Request timed out.'); err.name = 'APIConnectionTimeoutError'; state.failProvider = err; state.provider = null;
  let a; try { a = await analyze(request, pdf); } finally { q.restore(); }
  assert.deepEqual([a.status, a.body.code, a.body.retryable], [502, 'provider_unavailable', true]); assert.equal(state.rows.length, 1);
  assert.equal(JSON.stringify(q.logs).includes('maria'), false);
  // inFlight liberado: el reintento corre; mientras corre, un segundo envío del mismo usuario recibe 409
  state.failProvider = null; let release; state.delay = new Promise((r) => { release = r; }); reply(state, [tools.text(GOOD)]);
  const first = analyze(request, pdf, ME, { requestId: randomUUID() }); await new Promise((r) => setTimeout(r, 300));
  const second = await analyze(request, pdf, ME, { requestId: randomUUID() }); assert.deepEqual([second.status, second.body.code], [409, 'analysis_in_progress']);
  release(); const done = await first; assert.equal(done.status, 200, JSON.stringify(done.body).slice(0, 200));
  const third = await analyze(request, pdf, ME, { requestId: randomUUID() }); assert.equal(third.status, 200); // libre otra vez
});
test('ES-524b QA: reserva de la hoja más larga permitida (100.000 caracteres) frente al tope por persona y 6 personas a la vez', () => {
  const { estimateTokens } = require('../utils/aiBudget'); const { MAX_TOKENS, SYSTEM } = require('../utils/resumeAnalysis');
  const worst = estimateTokens({ system: SYSTEM, messages: [{ content: 'x'.repeat(100000) }], max_tokens: MAX_TOKENS }); const typical = estimateTokens({ system: SYSTEM, messages: [{ content: 'x'.repeat(28000) }], max_tokens: MAX_TOKENS });
  console.log('reserva peor caso (100.000 car.):', worst, '| hoja de ≈9.300 tokens (≈28.000 car.):', typical, '| x6:', worst * 6, typical * 6); assert.ok(worst < 300000 / 5);
});

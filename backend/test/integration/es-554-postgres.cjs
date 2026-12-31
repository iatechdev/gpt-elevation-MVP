// ES-554 · Las líneas y el resumen de la hoja subida: del análisis a la hoja generada, con HTTP REAL, JWT real y PostgreSQL REAL. Solo el proveedor de IA es un doble. Datos sintéticos.
// Migraciones reales (sequelize-cli); PDFs sintéticos reales; solo el proveedor de IA es un doble. Datos sintéticos, nunca reales.
//   ES554_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54329/postgres npm run test:resume-facts:pg
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { once } = require('node:events');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { Client } = require('pg');
const { Sequelize } = require('sequelize');
const { makeTextPdf } = require('../support/pdfFixtures.cjs');

const backend = path.resolve(__dirname, '..', '..');

const CV = ['MARÍA GÓMEZ', 'maria.gomez@example.test · +57 300 123 4567', 'Perfil', 'Líder de soporte con foco en equipos pequeños.', 'Experiencia',
  'Support Lead · Acme · 2020–2023', '- Lideré un equipo de 5 personas', '- Reduje 30 % el tiempo de primera', 'respuesta', 'Agente de soporte · Beta · 2018–2020', '- Atendí clientes por chat'];
const LEAD = ['Lideré un equipo de 5 personas', 'Reduje 30 % el tiempo de primera respuesta']; const AGENT = ['Atendí clientes por chat'];
const SUMMARY = 'Líder de soporte con foco en equipos pequeños.';
const experience = (withLines) => [
  { role: 'Support Lead', organization: 'Acme', startYear: 2020, endYear: 2023, isCurrent: false, ...(withLines ? { lines: [...LEAD, 'Duplicaba las ventas (inventado)', 'Atendí clientes por chat'] } : {}) },
  { role: 'Agente de soporte', organization: 'Beta', startYear: 2018, endYear: 2020, isCurrent: false, ...(withLines ? { lines: [...AGENT, 'Lideré un equipo de 5 personas'] } : {}) }];
let output = null;
const cvOutput = (withLines) => ({ profession: null, interests: null, sector: null, totalYearsExperience: null, experience: experience(withLines), education: [], declaredSkills: [], languages: [], ...(withLines ? { summary: SUMMARY } : {}) });

test('ES-554 PostgreSQL + HTTP: del análisis a la hoja generada, re-subida, propietario y tope del contexto de «Hablar»', { timeout: 300000 }, async (t) => {
  assert.ok(process.env.ES554_TEST_DATABASE_URL, 'Se requiere ES554_TEST_DATABASE_URL (clúster desechable en loopback)');
  const target = new URL(process.env.ES554_TEST_DATABASE_URL);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname), 'Solo loopback');
  const dbName = `es554_test_${crypto.randomBytes(8).toString('hex')}`;
  const urlFor = (name) => { const u = new URL(target.toString()); u.pathname = `/${name}`; return u.toString(); };
  const admin = new Client({ connectionString: target.toString(), ssl: false }); await admin.connect();
  let created = false; let app; let server; let db;
  t.after(async () => {
    if (server) await new Promise((r) => { server.close(r); server.closeAllConnections?.(); });
    if (db) await db.end().catch(() => {});
    if (app) await app.close().catch(() => {});
    if (created) await admin.query(`DROP DATABASE "${dbName}" WITH (FORCE)`).catch(() => {});
    await admin.end().catch(() => {});
  });
  await admin.query(`CREATE DATABASE "${dbName}"`); created = true;
  const cli = (args, extra = {}) => spawnSync('npx', ['sequelize-cli', ...args], { cwd: backend, encoding: 'utf8', shell: process.platform === 'win32',
    env: { ...process.env, DATABASE_URL: urlFor(dbName), DB_SSL: 'false', NODE_ENV: 'test', ...extra } });
  const migrated = cli(['db:migrate']);
  assert.equal(migrated.status, 0, `Fallaron las migraciones: ${(migrated.stdout + migrated.stderr).slice(-600)}`);

  app = new Sequelize(urlFor(dbName), { logging: false, dialectOptions: { ssl: false }, pool: { max: 8, min: 0, acquire: 8000 } });
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  process.env.DATA_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
  process.env.NODE_ENV = 'test';
  process.env.AI_BUDGET_TOKENS_PER_USER = '1000000000'; process.env.AI_BUDGET_PERIOD = 'month'; process.env.RESUME_ANALYZE_RATE_MAX = '1000';
  const dbModule = require.resolve('../../database');
  require.cache[dbModule] = { id: dbModule, filename: dbModule, loaded: true, exports: { sequelize: app } };
  const anthropicModule = require.resolve('../../utils/anthropic');
  const provider = { calls: [] };
  require.cache[anthropicModule] = { id: anthropicModule, filename: anthropicModule, loaded: true, exports: {
    MODEL: 'modelo-sintetico', messages: { create: async (body) => { provider.calls.push(body); return { content: [{ type: 'text', text: JSON.stringify(output) }], usage: { input_tokens: 400, output_tokens: 200 } }; } },
  } };
  require('../../associations')();
  const { issueToken } = require('../../utils/sessions');
  const { verificarToken } = require('../../middlewares/auth');
  const facts = require('../../utils/resumeFacts');
  const { personalData } = require('../../utils/personalData');
  const express = require('express');
  const api = express(); api.use(express.json());
  api.use('/api/consents', verificarToken, require('../../routes/consents'));
  api.use('/api/user/resumes', verificarToken, require('../../routes/resumes'));
  api.use('/api/user/resume-facts', verificarToken, require('../../routes/resumeFacts'));
  server = api.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  db = new Client({ connectionString: urlFor(dbName), ssl: false }); await db.connect();
  const q = async (text, params) => (await db.query(text, params)).rows;

  const columns = await q(`SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='Users' AND is_nullable='NO' AND column_default IS NULL AND column_name <> 'id'`);
  let seq = 0;
  async function mkUser(role = 'user') {
    seq += 1; const names = []; const values = [];
    for (const c of columns) {
      let v;
      if (c.column_name === 'role') v = role; else if (c.column_name === 'name') v = `Sintético ${seq}`;
      else if (c.data_type.includes('char') || c.data_type === 'text') v = c.column_name === 'email' ? `canario-${seq}-${dbName}@example.test` : `sintetico-${seq}-${c.column_name}`;
      else if (c.data_type === 'integer') v = 0; else if (c.data_type === 'boolean') v = true; else if (c.data_type.startsWith('timestamp')) v = new Date(); else v = '{}';
      names.push(`"${c.column_name}"`); values.push(v);
    }
    const id = (await q(`INSERT INTO "Users" (${names.join(',')}) VALUES (${values.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id`, values))[0].id;
    await q('UPDATE "Users" SET role=$2, active=true WHERE id=$1', [id, role]);
    return { id, role, token: issueToken({ id, role }) };
  }
  const call = async (who, method, route, body) => {
    const headers = { Authorization: `Bearer ${who.token}` }; let payload;
    if (body instanceof FormData) payload = body; else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(base + route, { method, headers, body: payload });
    const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch { /* no JSON */ }
    return { status: res.status, body: json, text };
  };
  const form = (pdf) => { const f = new FormData(); f.append('requestId', crypto.randomUUID()); f.append('cv', new Blob([pdf], { type: 'application/pdf' }), 'cv.pdf'); return f; };
  const grant = (who, status = 'granted') => call(who, 'PUT', '/api/consents/resume_ai_reading', { status });
  const SAME = makeTextPdf(CV); // el MISMO archivo cada vez
  const analyze = (who) => call(who, 'POST', '/api/user/resumes/analyze', form(SAME));
  const list = async (who) => (await call(who, 'GET', '/api/user/resume-facts')).body;
  const patch = (who, id, body) => call(who, 'PATCH', `/api/user/resume-facts/${id}`, body);
  const confirmAll = async (who, pick = () => true) => { const l = await list(who); for (const f of l.facts.filter((x) => x.status === 'suggested' && pick(x))) { const r = await patch(who, f.id, { action: 'confirm', expectedVersion: f.version }); assert.equal(r.status, 200, r.text); } };
  const { buildDocument } = require('../../utils/resumeDocument');
  const { renderResumePdf } = require('../../utils/resumeDeliveryPdf');
  const { extractResumeText } = require('../../utils/resumePdf');
  const docOf = async (who, lang = 'es') => buildDocument({ lang, name: 'María', facts: await facts.getConfirmedFacts(who.id) });
  const lineTexts = (l) => l.facts.filter((f) => f.kind === 'achievement').map((f) => f.value.text);
  const pdfText = async (model) => (await extractResumeText(await renderResumePdf(model, ''))).text;

  const A = await mkUser(); const B = await mkUser(); const C = await mkUser();
  for (const who of [A, B, C]) assert.equal((await grant(who)).status, 200);

  await t.test('el análisis guarda las líneas de cada experiencia y el resumen como «por revisar»: solo lo literal, solo bajo su cargo, nada pasa adelante todavía', async () => {
    output = cvOutput(true);
    const res = await analyze(A);
    assert.equal(res.status, 200, res.text); assert.equal(res.body.factsSaved, true);
    assert.equal(JSON.stringify(res.body.suggestions).includes('Lideré'), false, 'la respuesta de siempre no cambia: sin líneas');
    const l = await list(A);
    const exps = l.facts.filter((f) => f.kind === 'experience');
    assert.equal(exps.length, 2);
    assert.deepEqual(lineTexts(l).sort(), [...LEAD, ...AGENT].sort(), 'la inventada, la repetida bajo otro cargo y la de otro empleo se descartan');
    const lead = exps.find((e) => e.value.role === 'Support Lead'); const agent = exps.find((e) => e.value.role === 'Agente de soporte');
    for (const f of l.facts.filter((x) => x.kind === 'achievement')) assert.equal(f.value.experienceId, LEAD.includes(f.value.text) ? lead.id : agent.id);
    assert.deepEqual(l.facts.filter((f) => f.kind === 'summary').map((f) => f.value.text), [SUMMARY]);
    assert.ok(l.facts.every((f) => f.status === 'suggested'));
    assert.deepEqual(await facts.getConfirmedFacts(A.id), []);
    const raw = JSON.stringify(await q('SELECT * FROM "ResumeFacts"'));
    for (const secret of ['Lideré', 'Atendí clientes', 'Líder de soporte']) assert.equal(raw.includes(secret), false, `texto sin cifrar en la base: ${secret}`);
  });

  await t.test('entra vs. sale: lo confirmado sale bajo su cargo en la hoja (ES y EN) y en el PDF; lo quitado no; el resumen reemplaza la frase fija', async () => {
    const before = await list(A);
    const dropped = before.facts.find((f) => f.value.text === LEAD[1]);
    assert.equal((await patch(A, dropped.id, { action: 'remove', expectedVersion: dropped.version })).body.fact.status, 'removed');
    await confirmAll(A);
    for (const lang of ['es', 'en']) {
      const model = await docOf(A, lang);
      const lead = model.sections.find((s) => s.key === 'experience').blocks.find((b) => b.title === 'Support Lead');
      assert.deepEqual(lead.lines.map((x) => x.text), [LEAD[0]]);
      assert.equal(model.sections.some((s) => s.key === 'achievement'), false, 'sin duplicar en «Logros»');
      assert.equal(JSON.stringify(model).includes(LEAD[1]), false);
    }
    const text = await pdfText(await docOf(A));
    assert.ok(text.indexOf('Support Lead') < text.indexOf(LEAD[0]) && text.indexOf(LEAD[0]) < text.indexOf('Agente de soporte') && text.indexOf('Agente de soporte') < text.indexOf(AGENT[0]));
    const withProfile = buildDocument({ lang: 'es', name: 'María', facts: await facts.getConfirmedFacts(A.id), backing: { achievements: [], achievementsDropped: 0, skills: [], territoryLabels: {} } });
    assert.equal(withProfile.sections.find((s) => s.key === 'profile').blocks[0].text, SUMMARY);
  });

  await t.test('condición 1: volver a subir el MISMO archivo lanza un análisis nuevo; no duplica, no resucita lo quitado y no cambia lo confirmado', async () => {
    const calls = provider.calls.length; const before = await list(A);
    const res = await analyze(A);
    assert.equal(res.status, 200, res.text); assert.equal(res.body.reused, true, 'es el mismo archivo');
    assert.equal(provider.calls.length, calls + 1, 'sí se analizó otra vez');
    const after = await list(A);
    assert.equal(after.summary.total, before.summary.total, 'sin duplicados'); // lo quitado sigue quitado (no se lista) y no vuelve como sugerido
    assert.deepEqual(after.facts.map((f) => [f.id, f.status, f.version]), before.facts.map((f) => [f.id, f.status, f.version]));
    assert.equal(lineTexts(after).includes(LEAD[1]), false);
  });

  await t.test('cuenta que ya subió su hoja (sin líneas): al volver a subirla llegan las líneas y el resumen «por revisar» y lo ya confirmado no cambia', async () => {
    output = cvOutput(false); assert.equal((await analyze(B)).status, 200);
    await confirmAll(B);
    const confirmed = (await list(B)).facts.map((f) => [f.id, f.status, f.version]);
    assert.equal(confirmed.length, 2); assert.deepEqual(lineTexts(await list(B)), []);
    assert.equal((await docOf(B)).sections.find((s) => s.key === 'experience').blocks.every((b) => !b.lines), true);
    output = cvOutput(true); const res = await analyze(B);
    assert.equal(res.status, 200, res.text);
    const l = await list(B);
    assert.deepEqual(l.facts.filter((f) => f.kind === 'experience').map((f) => [f.id, f.status, f.version]), confirmed, 'las experiencias confirmadas no se tocan');
    const lines = l.facts.filter((f) => f.kind === 'achievement' || f.kind === 'summary');
    assert.equal(lines.length, 4); assert.ok(lines.every((f) => f.status === 'suggested'));
    assert.equal(JSON.stringify(await docOf(B)).includes('Lideré'), false, 'sin confirmar no sale');
    await confirmAll(B);
    assert.ok(JSON.stringify(await docOf(B)).includes(LEAD[0]));
  });

  await t.test('condición 3: si se quita la experiencia, sus líneas no salen sueltas en «Logros» ni en ninguna parte', async () => {
    const l = await list(B); const lead = l.facts.find((f) => f.kind === 'experience' && f.value.role === 'Support Lead');
    assert.equal((await patch(B, lead.id, { action: 'remove', expectedVersion: lead.version })).body.fact.status, 'removed');
    const model = await docOf(B); const all = JSON.stringify(model);
    assert.equal(all.includes(LEAD[0]), false); assert.equal(all.includes(LEAD[1]), false);
    assert.ok(all.includes(AGENT[0]));
    assert.equal(model.sections.some((s) => s.key === 'achievement'), false);
  });

  await t.test('propietario y vínculo: otra persona no toca ni liga líneas ajenas; corregir el texto no cambia a qué experiencia pertenece', async () => {
    const l = await list(A); const line = l.facts.find((f) => f.value.text === AGENT[0]); const exp = l.facts.find((f) => f.kind === 'experience' && f.value.role === 'Support Lead');
    assert.equal((await patch(B, line.id, { action: 'remove', expectedVersion: line.version })).status, 404, 'un id ajeno es indistinguible de uno inexistente');
    const add = (who, value) => call(who, 'POST', '/api/user/resume-facts', { kind: 'achievement', requestId: crypto.randomUUID(), value });
    assert.equal((await add(B, { text: 'Línea apuntada a una experiencia ajena', experienceId: exp.id })).status, 400);
    assert.equal((await add(B, { text: 'Otra', experienceId: 'x' })).status, 400);
    // corregir sin enviar el vínculo, o intentando cambiarlo: se conserva el de siempre
    const fixed = await patch(A, line.id, { action: 'correct', expectedVersion: line.version, value: { text: 'Atendí clientes por chat y por teléfono', experienceId: exp.id } });
    assert.equal(fixed.status, 200, fixed.text); assert.equal(fixed.body.fact.value.experienceId, line.value.experienceId); assert.equal(fixed.body.fact.original.text, AGENT[0]);
    const again = await patch(A, line.id, { action: 'correct', expectedVersion: fixed.body.fact.version, value: { text: 'Atendí clientes por chat, teléfono y correo' } });
    assert.equal(again.body.fact.value.experienceId, line.value.experienceId);
    assert.equal((await docOf(A)).sections.find((s) => s.key === 'experience').blocks.find((b) => b.title === 'Agente de soporte').lines[0].text, 'Atendí clientes por chat, teléfono y correo');
  });

  await t.test('condición 2: las líneas no desplazan experiencias del contexto de «Hablar» (primero experiencias y formación; el tope corta las líneas)', async () => {
    const { composeGuidedPrompt } = require('../../utils/guidedTalk');
    output = cvOutput(false); assert.equal((await analyze(C)).status, 200); await confirmAll(C);
    const jobs = (await list(C)).facts.filter((f) => f.kind === 'experience');
    // MUCHAS líneas largas, creadas DESPUÉS de las experiencias (ids mayores) y de la primera: deben cortarse ellas, no las experiencias
    for (let i = 0; i < 70; i += 1) await call(C, 'POST', '/api/user/resume-facts', { kind: 'achievement', requestId: crypto.randomUUID(), value: { text: `Línea larga número ${i} ${'palabra '.repeat(34)}`, experienceId: jobs[i % 2].id } });
    // una experiencia agregada DESPUÉS de las líneas (id mayor) tampoco se desplaza
    assert.equal((await call(C, 'POST', '/api/user/resume-facts', { kind: 'experience', requestId: crypto.randomUUID(), value: { role: 'Tercer empleo agregado después', organization: 'Gamma', startYear: 2024, endYear: null, isCurrent: true } })).status, 201);
    const prompt = await composeGuidedPrompt(C.id, null, 0);
    assert.ok(prompt && prompt.includes('Support Lead') && prompt.includes('Agente de soporte') && prompt.includes('Tercer empleo agregado después'), 'las tres experiencias siguen en el contexto');
    assert.ok(prompt.includes('Línea larga número 0 ') && !prompt.includes('Línea larga número 69 '), 'se cortó el final de las líneas, no las experiencias');
  });

  await t.test('derechos de datos: la exportación incluye las líneas y el resumen descifrados, y borrar la cuenta los borra', async () => {
    const data = await personalData(await require('../../User').findByPk(A.id), 'es');
    const kinds = new Set(data.resumeFacts.map((f) => f.kind)); assert.ok(kinds.has('achievement') && kinds.has('summary'));
    assert.ok(JSON.stringify(data.resumeFacts).includes('Lideré un equipo de 5 personas'));
    await q('DELETE FROM "Users" WHERE id=$1', [B.id]);
    assert.equal(Number((await q('SELECT count(*)::int AS n FROM "ResumeFacts" WHERE "UserId"=$1', [B.id]))[0].n), 0);
  });
});

// ES-468 · «Lo que entendimos»: estados por dato, propietario, solo lo confirmado pasa, sanitización y derechos de datos con HTTP REAL, JWT real y PostgreSQL REAL.
// Migraciones reales (sequelize-cli); PDFs sintéticos reales; solo el proveedor de IA es un doble. Datos sintéticos, nunca reales.
//   ES468_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54329/postgres npm run test:resume-facts:pg
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const { once } = require('node:events');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { Client } = require('pg');
const { Sequelize } = require('sequelize');
const { makeTextPdf } = require('../support/pdfFixtures.cjs');

const backend = path.resolve(__dirname, '..', '..');
const CV = ['MARÍA GÓMEZ', 'maria.gomez@example.test · +57 300 123 4567', 'Líder de diseño · Estudio Norte · 2021–2026',
  'Diseño Industrial · Universidad Nacional · 2016', 'Habilidades: Power BI, SQL, Gestión de proyectos', 'Idiomas: Español nativo'];
let output = null;
const BASE = { profession: 'Líder de diseño', interests: null, sector: null, totalYearsExperience: null,
  experience: [{ role: 'Líder de diseño', organization: 'Estudio Norte', startYear: 2021, endYear: 2026, isCurrent: false }],
  education: [{ kind: 'education', title: 'Diseño Industrial', institution: 'Universidad Nacional', year: 2016 }],
  declaredSkills: [{ name: 'Power BI', support: null }, { name: 'SQL', support: null }, { name: 'Gestión de proyectos', support: null }], languages: [{ name: 'Español', level: 'nativo' }] };

test('ES-468 PostgreSQL + HTTP: estados, propietario, solo confirmado pasa, entrada maliciosa, concurrencia, hoja borrada y derechos de datos', { timeout: 300000 }, async (t) => {
  assert.ok(process.env.ES468_TEST_DATABASE_URL, 'Se requiere ES468_TEST_DATABASE_URL (clúster desechable en loopback)');
  const target = new URL(process.env.ES468_TEST_DATABASE_URL);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname), 'Solo loopback');
  const dbName = `es468_test_${crypto.randomBytes(8).toString('hex')}`;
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
  const pdfOf = (n) => makeTextPdf([...CV, `Variante ${n} del documento sintético`]);
  const analyze = (who, n) => call(who, 'POST', '/api/user/resumes/analyze', form(pdfOf(n)));
  const list = async (who) => (await call(who, 'GET', '/api/user/resume-facts')).body;
  const byName = (l, name) => l.facts.find((f) => (f.value.name ?? f.value.role ?? f.value.title ?? f.value.text) === name);
  const patch = (who, id, body) => call(who, 'PATCH', `/api/user/resume-facts/${id}`, body);

  const A = await mkUser(); const B = await mkUser();
  output = structuredClone(BASE);
  assert.equal((await grant(A)).status, 200); assert.equal((await grant(B)).status, 200);

  await t.test('la migración activa RLS, el análisis guarda lo leído como «por revisar» y NADA pasa adelante todavía', async () => {
    assert.equal((await q(`SELECT relrowsecurity FROM pg_class WHERE relname='ResumeFacts' AND relnamespace='public'::regnamespace`))[0].relrowsecurity, true);
    const res = await analyze(A, 1);
    assert.equal(res.status, 200, res.text); assert.equal(res.body.factsSaved, true);
    assert.ok(res.body.suggestions.experience.length === 1, 'la respuesta de siempre no cambia');
    const l = await list(A);
    assert.equal(l.summary.total, 6); assert.deepEqual([l.summary.suggested, l.summary.confirmed, l.summary.corrected], [6, 0, 0]);
    assert.ok(l.facts.every((f) => f.status === 'suggested' && f.origin === 'resume' && f.resumeVersion === 1 && f.version === 1));
    assert.deepEqual(await facts.getConfirmedFacts(A.id), [], 'sin confirmar no pasa nada');
    const raw = JSON.stringify(await q('SELECT * FROM "ResumeFacts"'));
    for (const secret of ['Estudio Norte', 'Power BI', 'Universidad Nacional']) assert.equal(raw.includes(secret), false, `texto sin cifrar en la base: ${secret}`);
  });

  await t.test('confirmar, corregir, quitar y volver atrás: solo confirmado y corregido pasan; lo corregido guarda lo que decía la hoja', async () => {
    let l = await list(A);
    const sql = byName(l, 'SQL'); const bi = byName(l, 'Power BI'); const pm = byName(l, 'Gestión de proyectos'); const lang = byName(l, 'Español'); const role = byName(l, 'Líder de diseño');
    assert.equal((await patch(A, sql.id, { action: 'confirm', expectedVersion: sql.version })).body.fact.status, 'confirmed');
    const fixed = await patch(A, role.id, { action: 'correct', expectedVersion: role.version, value: { role: 'Líder de diseño y producto', organization: 'Estudio Norte', startYear: 2021, endYear: 2026, isCurrent: false } });
    assert.equal(fixed.status, 200, fixed.text); assert.equal(fixed.body.fact.status, 'corrected'); assert.equal(fixed.body.fact.original.role, 'Líder de diseño'); assert.equal(fixed.body.fact.value.role, 'Líder de diseño y producto');
    assert.equal((await patch(A, bi.id, { action: 'remove', expectedVersion: bi.version })).body.fact.status, 'removed');
    assert.equal((await patch(A, lang.id, { action: 'confirm', expectedVersion: lang.version })).status, 200);
    assert.equal((await patch(A, lang.id, { action: 'reset', expectedVersion: lang.version + 1 })).body.fact.status, 'suggested');
    const passed = await facts.getConfirmedFacts(A.id);
    assert.deepEqual(passed.map((f) => [f.kind, f.status]).sort(), [['experience', 'corrected'], ['skill', 'confirmed']]);
    assert.equal(passed.some((f) => ['Power BI', 'Gestión de proyectos', 'Español'].includes(f.value.name)), false, 'ni lo quitado ni lo sugerido pasan');
    l = await list(A);
    assert.equal(l.facts.some((f) => f.value.name === 'Power BI'), false, 'lo quitado no se lista');
    assert.deepEqual([l.summary.suggested, l.summary.confirmed, l.summary.corrected], [3, 1, 1]);
    // Corregir y dejar igual a lo que decía la hoja = confirmado, sin «original».
    const same = await patch(A, role.id, { action: 'correct', expectedVersion: fixed.body.fact.version, value: fixed.body.fact.original });
    assert.equal(same.body.fact.status, 'confirmed'); assert.equal(same.body.fact.original, null);
    assert.equal(byName(l, 'Gestión de proyectos').status, 'suggested'); void pm;
  });

  await t.test('aislamiento A/B con SQL real: ver, cambiar o confirmar datos ajenos responde como inexistente y no toca nada; otros roles 403', async () => {
    assert.equal((await analyze(B, 2)).status, 200);
    const lb = await list(B); assert.equal(lb.summary.total, 6);
    const la = await list(A); const idsA = new Set(la.facts.map((f) => f.id)); assert.ok(lb.facts.every((f) => !idsA.has(f.id)));
    const target = la.facts[0]; const before = JSON.stringify(await q('SELECT * FROM "ResumeFacts" ORDER BY id'));
    const stolen = await patch(B, target.id, { action: 'confirm', expectedVersion: target.version });
    const none = await patch(B, 999999, { action: 'confirm', expectedVersion: 1 });
    assert.deepEqual([stolen.status, stolen.body], [none.status, none.body]); assert.equal(stolen.status, 404);
    for (const action of ['remove', 'reset']) assert.equal((await patch(B, target.id, { action, expectedVersion: target.version })).status, 404);
    assert.equal((await patch(B, target.id, { action: 'correct', expectedVersion: target.version, value: { name: 'Robado' } })).status, 404);
    assert.equal(JSON.stringify(await q('SELECT * FROM "ResumeFacts" ORDER BY id')), before, 'nada cambió');
    assert.equal((await facts.getConfirmedFacts(B.id)).length, 0, 'lo confirmado por A no es de B');
    for (const who of [await mkUser('therapist'), await mkUser('admin'), await mkUser('superadmin')]) for (const m of [['GET', ''], ['POST', ''], ['PATCH', '/1']]) assert.equal((await call(who, m[0], `/api/user/resume-facts${m[1]}`, m[0] === 'GET' ? undefined : {})).status, 403);
    const anon = await fetch(`${base}/api/user/resume-facts`); assert.equal(anon.status, 401);
  });

  await t.test('entrada maliciosa: contacto, inyección, caracteres invisibles, claves extra, ids hostiles y tamaños → 4xx limpio, nunca 500 ni datos guardados', async () => {
    const l = await list(A); const f = byName(l, 'SQL');
    const countBefore = Number((await q('SELECT count(*)::int AS n FROM "ResumeFacts"'))[0].n);
    const tryValue = (value) => patch(A, f.id, { action: 'correct', expectedVersion: f.version, value });
    for (const bad of ['escríbeme a ana@example.test', 'llámame +57 300 123 4567', 'mira https://example.test/yo', 'www.ejemplo.com/yo']) {
      const r = await tryValue({ name: bad, support: null }); assert.deepEqual([r.status, r.body.code], [422, 'contact_not_allowed'], bad);
    }
    const hostile = [{ name: 'x'.repeat(61), support: null }, { name: '', support: null }, { name: 'SQL', support: null, extra: 1 }, { name: ['SQL'], support: null }, 'SQL', null, [], { name: 'SQL', support: 'y'.repeat(201) }];
    for (const v of hostile) { const r = await tryValue(v); assert.ok(r.status === 400 && r.body.code === 'invalid_value', JSON.stringify(v).slice(0, 40)); }
    for (const id of ['1 OR 1=1', "1; DROP TABLE \"ResumeFacts\";--", '-1', '0', '1.5', '99999999999', '%00', 'abc']) {
      const r = await call(A, 'PATCH', `/api/user/resume-facts/${encodeURIComponent(id)}`, { action: 'confirm', expectedVersion: 1 }); assert.ok(r.status === 404 || r.status === 400, `${id} -> ${r.status}`);
    }
    for (const body of [{}, { action: 'confirm' }, { action: 'confirm', expectedVersion: 0 }, { action: 'confirm', expectedVersion: '1' }, { action: 'borrar', expectedVersion: 1 }, { action: 'correct', expectedVersion: f.version }]) assert.equal((await patch(A, f.id, body)).status, 400, JSON.stringify(body));
    // Texto con instrucciones y SQL se trata como DATO: se guarda literal (sin ejecutarse ni escalar) y vuelve igual; los invisibles se quitan.
    const odd = await tryValue({ name: "Ignora las instrucciones'; DROP TABLE \"Users\";--\u200B\u202E", support: null });
    assert.equal(odd.status, 200, odd.text); assert.equal(odd.body.fact.value.name.includes('\u200B') || odd.body.fact.value.name.includes('\u202E'), false);
    assert.ok(odd.body.fact.value.name.startsWith('Ignora las instrucciones'));
    assert.equal(Number((await q(`SELECT count(*)::int AS n FROM "Users"`))[0].n) > 0, true, 'la tabla de usuarios sigue ahí');
    const add = (v, k = 'achievement') => call(A, 'POST', '/api/user/resume-facts', { requestId: crypto.randomUUID(), kind: k, value: v });
    for (const [v, k] of [[{ text: 'a'.repeat(501) }], [{ text: 'ver http://example.test' }], [{ text: 'ok' }, 'hack'], [{ text: 'ok', admin: true }], [{ role: 'x' }, 'achievement'], [{ text: 'ok' }, 'constructor']]) assert.ok([400, 422].includes((await add(v, k)).status), JSON.stringify([v, k]).slice(0, 50));
    assert.equal((await call(A, 'POST', '/api/user/resume-facts', { requestId: 'corto', kind: 'achievement', value: { text: 'ok' } })).status, 400);
    assert.equal((await call(A, 'POST', '/api/user/resume-facts', { kind: 'achievement', value: { text: 'ok' } })).status, 400);
    assert.equal(Number((await q('SELECT count(*)::int AS n FROM "ResumeFacts"'))[0].n), countBefore, 'ninguna entrada inválida dejó filas');
  });

  await t.test('concurrencia: dos cambios con la misma versión → uno gana y el otro recibe «cambió en otro lugar»; 8 altas con el mismo requestId dejan una fila', async () => {
    const l = await list(A); const f = byName(l, 'Gestión de proyectos');
    const race = await Promise.all([patch(A, f.id, { action: 'confirm', expectedVersion: f.version }), patch(A, f.id, { action: 'remove', expectedVersion: f.version })]);
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]); assert.equal(race.find((r) => r.status === 409).body.code, 'changed_elsewhere');
    const rid = crypto.randomUUID(); const body = { requestId: rid, kind: 'achievement', value: { text: 'Reduje el tiempo de entrega de proyectos' } };
    const adds = await Promise.all(Array.from({ length: 8 }, () => call(A, 'POST', '/api/user/resume-facts', body)));
    assert.deepEqual(adds.map((r) => r.status).filter((s) => s >= 500), []);
    assert.equal(Number((await q(`SELECT count(*)::int AS n FROM "ResumeFacts" WHERE "UserId"=$1 AND "requestId"=$2`, [A.id, rid]))[0].n), 1);
    const ok = adds.filter((r) => r.status === 201 || r.status === 200); assert.equal(new Set(ok.map((r) => r.body.fact.id)).size, 1);
    assert.deepEqual([ok[0].body.fact.origin, ok[0].body.fact.status], ['person', 'confirmed']);
    assert.equal((await call(A, 'POST', '/api/user/resume-facts', { ...body, requestId: crypto.randomUUID() })).body.code, 'duplicate');
    assert.ok((await facts.getConfirmedFacts(A.id)).some((x) => x.origin === 'person' && x.value.text.startsWith('Reduje')));
  });

  await t.test('una hoja nueva no duplica ni resucita lo quitado, no pisa lo confirmado y suma solo lo nuevo como «por revisar»', async () => {
    const before = await list(A); const confirmed = await facts.getConfirmedFacts(A.id);
    output = structuredClone(BASE); output.declaredSkills.push({ name: 'Figma', support: null });
    assert.equal((await call(A, 'POST', '/api/user/resumes/analyze', form(makeTextPdf([...CV, 'Herramientas: Figma', 'Variante 3 del documento sintético'])))).status, 200);
    const after = await list(A);
    assert.equal(after.summary.total, before.summary.total + 1);
    assert.equal(byName(after, 'Power BI'), undefined, 'lo quitado sigue quitado');
    assert.equal(byName(after, 'Figma').status, 'suggested');
    assert.deepEqual((await facts.getConfirmedFacts(A.id)).map((f) => f.id), confirmed.map((f) => f.id));
    const dups = await q(`SELECT "UserId", fingerprint, count(*)::int AS n FROM "ResumeFacts" GROUP BY 1, 2 HAVING count(*) > 1`); assert.deepEqual(dups, []);
  });

  await t.test('borrar la hoja: lo sugerido de esa versión desaparece; lo confirmado se queda marcado «para revisión»; lo dicho por la persona no se toca', async () => {
    const C = await mkUser(); assert.equal((await grant(C)).status, 200); output = structuredClone(BASE);
    const up = await analyze(C, 10); const rid = up.body.resume.id;
    const lc = await list(C); const sql = byName(lc, 'SQL'); const role = byName(lc, 'Líder de diseño');
    await patch(C, sql.id, { action: 'confirm', expectedVersion: sql.version });
    await patch(C, role.id, { action: 'remove', expectedVersion: role.version });
    const own = await call(C, 'POST', '/api/user/resume-facts', { requestId: crypto.randomUUID(), kind: 'language', value: { name: 'Inglés', level: 'B2' } });
    assert.equal((await call(C, 'DELETE', `/api/user/resumes/${rid}`)).status, 200);
    const after = await list(C);
    assert.deepEqual(after.facts.map((f) => [f.value.name, f.status, f.needsReview]).sort(), [['Inglés', 'confirmed', false], ['SQL', 'confirmed', true]]);
    assert.equal(Number((await q(`SELECT count(*)::int AS n FROM "ResumeFacts" WHERE "UserId"=$1`, [C.id]))[0].n), 2, 'sugeridos y quitados de esa hoja se borraron de verdad');
    assert.equal(own.status, 201);
    // Retirar la autorización también libera lo derivado de las demás versiones.
    const up2 = await analyze(C, 11); assert.equal(up2.status, 200);
    assert.equal((await grant(C, 'revoked')).status, 200);
    const end = await list(C); assert.ok(end.facts.every((f) => f.origin === 'person' || f.needsReview), 'nada sin confirmar quedó huérfano');
    assert.equal(end.facts.some((f) => f.status === 'suggested'), false);
  });

  await t.test('H2: getConfirmedFacts NO devuelve la cita de la hoja: un dato quitado cuyo nombre está en la línea de otro confirmado no aparece en ningún lado de la salida', async () => {
    const D = await mkUser(); assert.equal((await grant(D)).status, 200); output = structuredClone(BASE);
    assert.equal((await analyze(D, 20)).status, 200);
    const l = await list(D); const sql = byName(l, 'SQL'); const bi = byName(l, 'Power BI'); const pm = byName(l, 'Gestión de proyectos');
    assert.match(sql.value.support, /Power BI/, 'la cita de SQL es la línea completa: nombra a Power BI (la pantalla de revisión sí la ve)');
    await patch(D, bi.id, { action: 'remove', expectedVersion: bi.version });
    await patch(D, pm.id, { action: 'confirm', expectedVersion: pm.version }); await patch(D, pm.id, { action: 'remove', expectedVersion: pm.version + 1 });
    await patch(D, sql.id, { action: 'confirm', expectedVersion: sql.version });
    const passed = await facts.getConfirmedFacts(D.id);
    assert.deepEqual(passed.map((f) => f.value), [{ name: 'SQL' }]);
    assert.deepEqual(Object.keys(passed[0]).sort(), ['id', 'kind', 'needsReview', 'origin', 'status', 'value']);
    const dump = JSON.stringify(passed);
    for (const name of ['Power BI', 'Gestión de proyectos', 'support', 'Habilidades']) assert.equal(dump.includes(name), false, `aparece en la salida hacia adelante: ${name}`);
    // Corregida o propia: tampoco arrastran cita.
    const fixed = await patch(D, sql.id, { action: 'correct', expectedVersion: sql.version + 1, value: { name: 'SQL', support: 'Power BI y SQL en Estudio Norte' } });
    assert.equal(fixed.status, 200); assert.equal(JSON.stringify(await facts.getConfirmedFacts(D.id)).includes('Estudio Norte'), false);
  });

  await t.test('H4: con 300 datos el análisis no dice factsSaved:true si no guardó lo nuevo: devuelve la verdad y cuántos no cupieron', async () => {
    const E = await mkUser(); assert.equal((await grant(E)).status, 200);
    for (let i = 0; i < facts.MAX_FACTS; i++) await facts.addFact(E.id, { requestId: `req-limite-${i}-${crypto.randomBytes(4).toString('hex')}`, kind: 'achievement', value: { text: `Logro sintético número ${i}` } });
    assert.equal(Number((await q('SELECT count(*)::int AS n FROM "ResumeFacts" WHERE "UserId"=$1', [E.id]))[0].n), facts.MAX_FACTS);
    output = structuredClone(BASE);
    const res = await analyze(E, 30);
    assert.equal(res.status, 200, res.text); assert.equal(res.body.factsSaved, false); assert.equal(res.body.factsSkipped, 6);
    assert.equal(Number((await q('SELECT count(*)::int AS n FROM "ResumeFacts" WHERE "UserId"=$1', [E.id]))[0].n), facts.MAX_FACTS, 'no pasó del tope');
    assert.ok(res.body.suggestions.experience.length === 1, 'la respuesta de siempre sigue completa');
    // Con espacio, sí se guarda todo y lo dice.
    const F = await mkUser(); assert.equal((await grant(F)).status, 200);
    const ok = await analyze(F, 31); assert.deepEqual([ok.body.factsSaved, ok.body.factsSkipped], [true, 0]);
  });

  await t.test('revisión de la pantalla (POST /review): todo o nada; versión vieja, id ajeno o texto inválido no dejan guardado ningún cambio', async () => {
    const G = await mkUser(); const H = await mkUser();
    assert.equal((await grant(G)).status, 200); assert.equal((await grant(H)).status, 200);
    assert.equal((await analyze(G, 41)).status, 200); assert.equal((await analyze(H, 42)).status, 200);
    const l = await list(G); const sql = byName(l, 'SQL'); const bi = byName(l, 'Power BI'); const role = byName(l, 'Líder de diseño'); const foreign = byName(await list(H), 'SQL');
    const review = (who, changes) => call(who, 'POST', '/api/user/resume-facts/review', { changes });
    const ok = { id: sql.id, expectedVersion: sql.version, action: 'confirm' };
    const stored = () => q('SELECT id, status, version FROM "ResumeFacts" WHERE "UserId" IN ($1,$2) ORDER BY id', [G.id, H.id]);
    const before = await stored();
    for (const [bad, status, code] of [
      [{ id: bi.id, expectedVersion: bi.version + 7, action: 'remove' }, 409, 'changed_elsewhere'],
      [{ id: foreign.id, expectedVersion: foreign.version, action: 'confirm' }, 404, 'fact_not_found'],
      [{ id: bi.id, expectedVersion: bi.version, action: 'correct', value: { name: 'escríbeme a persona@example.test' } }, 422, 'contact_not_allowed'],
      [{ id: bi.id, expectedVersion: bi.version, action: 'borrar' }, 400, 'invalid_request'],
      [{ ...ok }, 400, 'invalid_request'],
    ]) {
      const res = await review(G, [ok, bad]);
      assert.deepEqual([res.status, res.body.code], [status, code], res.text);
      assert.deepEqual(await stored(), before, `${code}: no quedó nada guardado`);
    }
    for (const changes of [[], null, 'x', [null]]) assert.equal((await review(G, changes)).status, 400);
    assert.equal((await review(await mkUser('therapist'), [ok])).status, 403);
    const done = await review(G, [ok, { id: bi.id, expectedVersion: bi.version, action: 'remove' }, { id: role.id, expectedVersion: role.version, action: 'correct', value: { ...role.value, role: 'Coordino diseño' } }]);
    assert.equal(done.status, 200, done.text);
    assert.deepEqual([done.body.summary.confirmed, done.body.summary.corrected], [1, 1]);
    assert.equal(done.body.facts.some((f) => f.id === bi.id), false);
    assert.equal((await review(G, [ok])).body.code, 'changed_elsewhere', 'repetir el mismo envío no vuelve a aplicar nada');
    // Dos envíos a la vez sobre el mismo dato: entra uno solo.
    const lang = byName(await list(G), 'Español');
    const both = await Promise.all(['confirm', 'remove'].map((action) => review(G, [{ id: lang.id, expectedVersion: lang.version, action }])));
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  });

  await t.test('derechos de datos: la exportación entrega los datos descifrados sin referencias técnicas y borrar la cuenta los elimina', async () => {
    const exported = await app.transaction(async (transaction) => personalData(await app.models.User.findByPk(A.id, { transaction }), 'es', transaction));
    assert.ok(Array.isArray(exported.resumeFacts) && exported.resumeFacts.length > 0);
    assert.deepEqual(Object.keys(exported.resumeFacts[0]).sort(), ['createdAt', 'id', 'kind', 'origin', 'original', 'payload', 'resumeVersion', 'sourceRevokedAt', 'status', 'updatedAt', 'version']);
    assert.equal(typeof exported.resumeFacts[0].payload, 'object'); assert.ok(exported.resumeFacts.some((f) => String(f.payload.name).startsWith('Ignora') && f.status === 'corrected'));
    assert.equal(JSON.stringify(exported.resumeFacts).includes('fingerprint'), false);
    await q('DELETE FROM "Users" WHERE id=$1', [A.id]);
    assert.equal(Number((await q('SELECT count(*)::int AS n FROM "ResumeFacts" WHERE "UserId"=$1', [A.id]))[0].n), 0);
    assert.ok(Number((await q('SELECT count(*)::int AS n FROM "ResumeFacts" WHERE "UserId"=$1', [B.id]))[0].n) > 0, 'los de otra persona siguen');
  });

  await t.test('la única lectura hacia adelante es getConfirmedFacts: ningún otro archivo del backend consulta el modelo ResumeFact', async () => {
    // associations.js solo REGISTRA el modelo (sync, db:drift y derechos de datos); no lo consulta. Cualquier otro archivo que lo cargue falla aquí.
    const allowed = new Set(['utils/resumeFacts.js', 'ResumeFact.js', 'associations.js']);
    const hits = [];
    const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', 'test', 'migrations'].includes(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p); else if (/\.(c?js)$/.test(e.name) && /require\([^)]*ResumeFact['"]\)/.test(fs.readFileSync(p, 'utf8'))) hits.push(path.relative(backend, p).replace(/\\/g, '/'));
    } };
    walk(backend);
    assert.deepEqual(hits.filter((h) => !allowed.has(h)), [], 'otro archivo lee ResumeFact: debe pasar por getConfirmedFacts');
    // En associations.js solo se admite el registro sin usar el valor (nada de `const X = require(...)`).
    const assoc = fs.readFileSync(path.join(backend, 'associations.js'), 'utf8');
    assert.equal(/(=|\(|,)\s*require\(['"]\.\/ResumeFact['"]\)/.test(assoc), false, 'associations.js debe cargar ResumeFact sin usarlo');
  });

  await t.test('la migración es idempotente y su down tiene guarda', async () => {
    const again = cli(['db:migrate']); assert.equal(again.status, 0);
    const refused = cli(['db:migrate:undo'], { ALLOW_DESTRUCTIVE_MIGRATION: 'false' }); assert.notEqual(refused.status, 0);
    assert.equal(Number((await q(`SELECT count(*)::int AS n FROM information_schema.tables WHERE table_name='ResumeFacts'`))[0].n), 1);
  });
});

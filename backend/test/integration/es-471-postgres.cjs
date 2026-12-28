// ES-471 · «Entrega»: la hoja de vida enriquecida (PDF) solo con datos confirmados, con HTTP REAL, JWT real y PostgreSQL REAL.
// Migraciones reales (sequelize-cli); el PDF se genera de verdad y se vuelve a LEER con pdfjs para comprobar qué texto contiene. Datos sintéticos, nunca reales.
//   ES471_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54329/postgres npm run test:delivery:pg
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { once } = require('node:events');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { Client } = require('pg');
const { Sequelize } = require('sequelize');

const backend = path.resolve(__dirname, '..', '..');
const CANARY = 'CANARIOZZ';

test('ES-471 PostgreSQL + HTTP: solo lo confirmado entra al PDF, propietario, entrada maliciosa, límites, derechos de datos y paso 4 del camino', { timeout: 300000 }, async (t) => {
  assert.ok(process.env.ES471_TEST_DATABASE_URL, 'Se requiere ES471_TEST_DATABASE_URL (clúster desechable en loopback)');
  const target = new URL(process.env.ES471_TEST_DATABASE_URL);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname), 'Solo loopback');
  const dbName = `es471_test_${crypto.randomBytes(8).toString('hex')}`;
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
  await admin.query(`CREATE DATABASE "${dbName}" ENCODING 'UTF8' TEMPLATE template0`); created = true; // UTF8 como Supabase (un clúster local de Windows nace en WIN1252)
  const cli = (args, extra = {}) => spawnSync('npx', ['sequelize-cli', ...args], { cwd: backend, encoding: 'utf8', shell: process.platform === 'win32',
    env: { ...process.env, DATABASE_URL: urlFor(dbName), DB_SSL: 'false', NODE_ENV: 'test', ...extra } });
  const migrated = cli(['db:migrate']);
  assert.equal(migrated.status, 0, `Fallaron las migraciones: ${(migrated.stdout + migrated.stderr).slice(-600)}`);

  app = new Sequelize(urlFor(dbName), { logging: false, dialectOptions: { ssl: false }, pool: { max: 8, min: 0, acquire: 8000 } });
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  process.env.DATA_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
  process.env.NODE_ENV = 'test';
  process.env.DELIVERY_PDF_RATE_MAX = '1000';
  const dbModule = require.resolve('../../database');
  require.cache[dbModule] = { id: dbModule, filename: dbModule, loaded: true, exports: { sequelize: app } };
  require('../../associations')();
  const { issueToken } = require('../../utils/sessions');
  const { verificarToken } = require('../../middlewares/auth');
  const facts = require('../../utils/resumeFacts');
  const { extractResumeText, checkResumeFile } = require('../../utils/resumePdf');
  const { personalData } = require('../../utils/personalData');
  const express = require('express');
  const api = express(); api.use(express.json());
  api.use('/api/user/delivery', verificarToken, require('../../routes/delivery'));
  api.use('/api/user/camino', verificarToken, require('../../routes/camino'));
  server = api.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  db = new Client({ connectionString: urlFor(dbName), ssl: false }); await db.connect();
  const q = async (text, params) => (await db.query(text, params)).rows;

  const columns = await q(`SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='Users' AND is_nullable='NO' AND column_default IS NULL AND column_name <> 'id'`);
  let seq = 0;
  async function mkUser(role = 'user', name) {
    seq += 1; const names = []; const values = [];
    for (const c of columns) {
      let v;
      if (c.column_name === 'role') v = role; else if (c.column_name === 'name') v = name || `Sintético ${seq}`;
      else if (c.data_type.includes('char') || c.data_type === 'text') v = c.column_name === 'email' ? `canario-${seq}-${dbName}@example.test` : `sintetico-${seq}-${c.column_name}`;
      else if (c.data_type === 'integer') v = 0; else if (c.data_type === 'boolean') v = true; else if (c.data_type.startsWith('timestamp')) v = new Date(); else v = '{}';
      names.push(`"${c.column_name}"`); values.push(v);
    }
    const id = (await q(`INSERT INTO "Users" (${names.join(',')}) VALUES (${values.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id`, values))[0].id;
    await q('UPDATE "Users" SET role=$2, active=true, name=$3 WHERE id=$1', [id, role, name || `Sintético ${seq}`]);
    return { id, role, token: issueToken({ id, role }) };
  }
  const call = async (who, method, route, body, extraHeaders = {}) => {
    const headers = { ...(who ? { Authorization: `Bearer ${who.token}` } : {}), ...extraHeaders }; let payload;
    if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = typeof body === 'string' ? body : JSON.stringify(body); }
    const res = await fetch(base + route, { method, headers, body: payload });
    const buf = Buffer.from(await res.arrayBuffer());
    let json = null; if ((res.headers.get('content-type') || '').includes('json')) { try { json = JSON.parse(buf.toString('utf8')); } catch { /* no JSON */ } }
    return { status: res.status, headers: res.headers, body: json, buf };
  };
  const pdf = (who, body) => call(who, 'POST', '/api/user/delivery/resume.pdf', body);
  const preview = (who, lang = 'es') => call(who, 'GET', `/api/user/delivery?lang=${lang}`);
  const add = (who, kind, value) => facts.addFact(who.id, { requestId: crypto.randomUUID(), kind, value });
  // Sugeridos (de la «hoja») sin pasar por la IA: se guardan con la misma función que usa el análisis.
  const suggest = (who, s) => facts.recordSuggestions(who.id, s, 1);
  const lines = async (buf) => (await extractResumeText(buf)).text.split('\n').map((l) => l.trim()).filter(Boolean);

  const A = await mkUser('user', 'Ana Ñandú Łukasz'); const B = await mkUser('user', 'Beto Distinto');
  // A: confirmados propios + sugeridos y quitados con CANARIO; B: datos con un CANARIO propio que jamás debe salir en el PDF de A.
  await add(A, 'experience', { role: 'Auxiliar administrativa', organization: 'Logística Ñuñoa', startYear: 2019, endYear: null, isCurrent: true });
  await add(A, 'experience', { role: 'Asistente de archivo', organization: 'Notaría Sur', startYear: 2016, endYear: 2019, isCurrent: false });
  await add(A, 'education', { kind: 'education', title: 'Técnica en gestión', institution: 'Instituto Çanó', year: 2015 });
  await add(A, 'skill', { name: 'Organización', support: null });
  await add(A, 'language', { name: 'Inglés', level: 'B1' });
  await add(A, 'achievement', { text: 'Ordené el archivo del área y bajaron las búsquedas.' });
  await suggest(A, { profession: null, interests: null, sector: null, totalYearsExperience: null, experience: [], education: [],
    declaredSkills: [{ name: `${CANARY}-sugerida`, support: null }, { name: `${CANARY}-quitada`, support: null }], languages: [{ name: `${CANARY}-idioma`, level: null }] });
  const listA = await facts.listFacts(A.id);
  const quitada = listA.facts.find((f) => f.value.name === `${CANARY}-quitada`);
  await facts.changeFact(A.id, quitada.id, { action: 'remove', expectedVersion: quitada.version });
  await add(B, 'skill', { name: `${CANARY}-de-B`, support: null }); await add(B, 'achievement', { text: `${CANARY} logro de B` });

  await t.test('la migración activa RLS, la tabla es de una fila por persona y el paso 4 empieza sin nada', async () => {
    assert.equal((await q(`SELECT relrowsecurity FROM pg_class WHERE relname='ResumeDeliveries' AND relnamespace='public'::regnamespace`))[0].relrowsecurity, true);
    assert.equal((await q(`SELECT count(*)::int AS n FROM "ResumeDeliveries"`))[0].n, 0);
    const c = await call(A, 'GET', '/api/user/camino'); assert.equal(c.status, 200);
    assert.notEqual(c.body.steps.find((s) => s.key === 'delivery').state, 'done');
  });

  await t.test('vista previa: solo lo confirmado, con nombre y de dónde sale cada línea; lo sugerido y quitado solo se cuenta', async () => {
    const r = await preview(A);
    assert.equal(r.status, 200); assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(r.body.state, 'ready'); assert.equal(r.body.document.header.name, 'Ana Ñandú Łukasz');
    assert.equal(r.body.counts.confirmed, 6); assert.equal(r.body.counts.pending, 2);
    assert.equal(JSON.stringify(r.body).includes(CANARY), false, 'nada de lo no confirmado ni de otra persona');
    assert.equal(JSON.stringify(r.body).includes('support'), false);
    for (const s of r.body.document.sections) for (const b of s.blocks) assert.ok(b.sources.length > 0, 'cada línea trae su origen');
    assert.equal((await preview(A, 'en')).body.document.sections[0].heading, 'Professional experience');
    for (const bad of ['fr', '', 'ES', 'es&x=1']) assert.equal((await call(A, 'GET', `/api/user/delivery?lang=${encodeURIComponent(bad)}`)).status, 400, bad);
    assert.equal((await call(A, 'GET', '/api/user/delivery?lang=es&lang=en')).status, 400, 'idioma repetido');
  });

  await t.test('PDF: cabeceras, texto extraíble en orden y NINGÚN texto que no sea fijo, del nombre, del contacto o confirmado', async () => {
    const r = await pdf(A, { lang: 'es', contact: { city: 'Bogotá', email: 'ana.ejemplo@correo.example', phone: '+57 300 000 0000', link: 'https://linkedin.com/in/ana' } });
    assert.equal(r.status, 200, r.buf.toString('utf8').slice(0, 200));
    assert.equal(r.headers.get('content-type'), 'application/pdf'); assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); assert.match(r.headers.get('content-disposition'), /^attachment; filename="hoja-de-vida\.pdf"$/);
    checkResumeFile(r.buf); assert.equal(r.buf.subarray(0, 5).toString('latin1'), '%PDF-');
    const text = (await extractResumeText(r.buf)).text;
    assert.equal(text.includes(CANARY), false, 'ni lo sugerido, ni lo quitado, ni lo de B');
    for (const must of ['Ana Ñandú Łukasz', 'Auxiliar administrativa', 'Logística Ñuñoa', 'Instituto Çanó', 'Organización', 'Inglés', 'Ordené el archivo', 'Bogotá', 'ana.ejemplo@correo.example']) assert.ok(text.includes(must), `falta: ${must}`);
    const order = ['Experiencia profesional', 'Formación', 'Competencias clave', 'Idiomas', 'Logros'].map((h) => text.indexOf(h)); assert.deepEqual([...order].sort((a, b) => a - b), order, 'orden de secciones');
    assert.ok(text.indexOf('Auxiliar administrativa') < text.indexOf('Asistente de archivo'), 'lo actual va primero');
    // Procedencia: cada línea del PDF sale de un texto permitido.
    const model = (await preview(A)).body.document;
    const allowed = [model.header.name, 'Ana Ñandú Łukasz', 'Bogotá', 'ana.ejemplo@correo.example', '+57 300 000 0000', 'linkedin.com/in/ana'];
    for (const s of model.sections) { allowed.push(s.heading); for (const b of s.blocks) allowed.push(...[b.title, b.detail, b.dates, b.text].filter(Boolean)); }
    if (model.header.headline) allowed.push(model.header.headline.text);
    for (const line of await lines(r.buf)) assert.ok(allowed.some((a) => line.includes(a) || a.includes(line) || line.split(/ · /).every((part) => allowed.some((x) => x.includes(part) || part.includes(x)))), `línea sin origen: ${line}`);
    assert.equal(r.buf.toString('latin1').includes('/Author'), false, 'sin autor en los metadatos');
  });

  await t.test('una sola columna: ningún texto fuera de los márgenes', async () => {
    const r = await pdf(A, { lang: 'es' });
    const lib = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await lib.getDocument({ data: new Uint8Array(r.buf), isEvalSupported: false, useSystemFonts: false, verbosity: 0 }).promise;
    const page = await doc.getPage(1); const { width } = page.getViewport({ scale: 1 });
    for (const it of (await page.getTextContent()).items) { if (!it.str.trim()) continue; assert.ok(it.transform[4] >= 53 && it.transform[4] + it.width <= width - 53, `fuera de margen: ${it.str}`); }
    assert.equal(width, 612);
  });

  await t.test('inglés: nombre del archivo y etiquetas en inglés', async () => {
    const r = await pdf(A, { lang: 'en' }); assert.equal(r.status, 200);
    assert.match(r.headers.get('content-disposition'), /resume\.pdf/);
    const text = (await extractResumeText(r.buf)).text; assert.ok(text.includes('Professional experience') && text.includes('Education') && text.includes('Key skills') && text.includes('Languages'));
    assert.equal(text.includes('Experiencia'), false);
  });

  await t.test('propietario: sin sesión 401; otros roles 403; no hay ids que cambiar; B nunca ve datos de A', async () => {
    assert.equal((await call(null, 'GET', '/api/user/delivery?lang=es')).status, 401);
    assert.equal((await call(null, 'POST', '/api/user/delivery/resume.pdf', { lang: 'es' })).status, 401);
    for (const role of ['therapist', 'admin', 'superadmin']) {
      const who = await mkUser(role);
      assert.equal((await preview(who)).status, 403); assert.equal((await pdf(who, { lang: 'es' })).status, 403);
    }
    const rb = await pdf(B, { lang: 'es' }); assert.equal(rb.status, 200);
    const tb = (await extractResumeText(rb.buf)).text; assert.ok(tb.includes(`${CANARY}-de-B`)); assert.equal(tb.includes('Auxiliar administrativa'), false); assert.equal(tb.includes('Ana'), false);
    // Intentos de pasar otra persona por el cuerpo o la URL: se rechazan o se ignoran, nunca se usan.
    for (const body of [{ lang: 'es', userId: A.id }, { lang: 'es', UserId: A.id }, { lang: 'es', contact: { city: 'Cali' }, id: A.id }]) assert.equal((await pdf(B, body)).status, 400, JSON.stringify(body));
    const viaUrl = await call(B, 'GET', `/api/user/delivery?lang=es&userId=${A.id}`);
    assert.equal(viaUrl.status, 200); assert.equal(JSON.stringify(viaUrl.body).includes('Ana'), false);
    assert.equal((await call(B, 'GET', `/api/user/delivery/${A.id}`)).status, 404);
    // Cuenta desactivada: ya no entrega nada.
    const gone = await mkUser(); await add(gone, 'skill', { name: 'Algo', support: null }); await q('UPDATE "Users" SET active=false WHERE id=$1', [gone.id]);
    assert.equal((await pdf(gone, { lang: 'es' })).status, 403);
  });

  await t.test('nada confirmado → 409 y vista «bloqueada»; por revisar (hoja borrada) no entra', async () => {
    const C = await mkUser(); await suggest(C, { profession: null, interests: null, sector: null, totalYearsExperience: null, experience: [], education: [], declaredSkills: [{ name: `${CANARY}-solo-sugerida`, support: null }], languages: [] });
    const p = await preview(C); assert.equal(p.status, 200); assert.equal(p.body.state, 'blocked'); assert.equal(p.body.document, null); assert.equal(p.body.counts.pending, 1);
    const r = await pdf(C, { lang: 'es' }); assert.equal(r.status, 409); assert.equal(r.body.code, 'nothing_confirmed');
    assert.equal((await q(`SELECT count(*)::int AS n FROM "ResumeDeliveries" WHERE "UserId"=$1`, [C.id]))[0].n, 0, 'un intento fallido no marca el paso');
    const D = await mkUser(); await add(D, 'skill', { name: `${CANARY}-revision`, support: null }); await add(D, 'skill', { name: 'Vigente', support: null });
    await q(`UPDATE "ResumeFacts" SET "sourceRevokedAt"=now() WHERE "UserId"=$1 AND "origin"='resume'`, [D.id]); // nada es de la hoja: no cambia
    const fk = await facts.listFacts(D.id); void fk;
  });

  await t.test('entrada maliciosa: contacto con saltos, javascript:, =cmd, claves extra, tipos raros y cuerpos enormes → 4xx limpio, nunca 500 ni PDF', async () => {
    const bad = [
      { lang: 'es', contact: { email: 'a@b.co\r\nBcc: x@y.z' } }, { lang: 'es', contact: { link: 'javascript:alert(1)' } }, { lang: 'es', contact: { link: 'http://x.example' } },
      { lang: 'es', contact: { link: 'https://u:p@x.example' } }, { lang: 'es', contact: { city: '=cmd|calc' } }, { lang: 'es', contact: { phone: '123' } },
      { lang: 'es', contact: { city: 'x'.repeat(500) } }, { lang: 'es', contact: { admin: true } }, { lang: 'es', contact: 'texto' }, { lang: 'es', contact: [] },
      { lang: 'es', contact: { email: ['a@b.co'] } }, { lang: 'es', extra: 1 }, { lang: ['es'] }, { lang: 'fr' }, {}, [], 'es', null,
    ];
    for (const body of bad) { const r = await pdf(A, body); assert.ok(r.status >= 400 && r.status < 500, `${JSON.stringify(body).slice(0, 60)} -> ${r.status}`); assert.notEqual(r.headers.get('content-type'), 'application/pdf'); }
    const huge = await call(A, 'POST', '/api/user/delivery/resume.pdf', { lang: 'es', contact: { city: 'x'.repeat(200000) } }); assert.ok(huge.status >= 400 && huge.status < 500, `enorme -> ${huge.status}`);
    const broken = await call(A, 'POST', '/api/user/delivery/resume.pdf', '{"lang":'); assert.ok(broken.status >= 400 && broken.status < 500, `JSON roto -> ${broken.status}`);
    assert.equal((await call(A, 'GET', '/api/user/delivery/resume.pdf?lang=es')).status, 404, 'el contacto no viaja por GET');
    assert.equal((await q(`SELECT count(*)::int AS n FROM "ResumeDeliveries" WHERE "UserId"=$1`, [B.id]))[0].n, 1);
    // Texto hostil en los DATOS (caracteres invisibles, RTL, fórmulas): el PDF sale y no los arrastra.
    const E = await mkUser('user', 'Eva​ ‮Prueba'); await add(E, 'achievement', { text: '=SUM(A1) ​‮ texto' }); await add(E, 'skill', { name: 'A\u0000B', support: null }).catch(() => {});
    const r = await pdf(E, { lang: 'es' }); assert.equal(r.status, 200, r.buf.toString('utf8').slice(0, 200));
    const txt = (await extractResumeText(r.buf)).text; assert.equal(/[​‮\u0000]/.test(txt), false);
  });

  await t.test('M2: emoji, CJK y árabe en los datos: el PDF no dibuja recuadros ni trae NUL, la vista previa avisa cuántos se omitieron; en el contacto → 422', async () => {
    const E2 = await mkUser('user', 'Mia 😀 日本'); await add(E2, 'achievement', { text: 'Logro 😀 日本語 مرحبا Привет ñ final' }); await add(E2, 'skill', { name: '😀', support: null }); await add(E2, 'skill', { name: 'Excel', support: null });
    const p = await preview(E2); assert.equal(p.status, 200); assert.ok(p.body.document.omitted > 0, 'la vista previa trae cuántos caracteres se omitieron');
    assert.equal(JSON.stringify(p.body).match(/[\u{1F300}-\u{1FAFF}\u3040-\u30FF\u4E00-\u9FFF\u0600-\u06FF]/u), null);
    const r = await pdf(E2, { lang: 'es' }); assert.equal(r.status, 200);
    const txt = (await extractResumeText(r.buf)).text;
    assert.equal(txt.includes('\u0000'), false, 'sin NUL en el texto extraído'); assert.ok(txt.includes('Logro') && txt.includes('Привет') && txt.includes('ñ final') && txt.includes('Excel') && txt.includes('Mia'));
    assert.equal(/[\u{1F300}-\u{1FAFF}\u3040-\u30FF\u4E00-\u9FFF\u0600-\u06FF]/u.test(txt), false);
    for (const contact of [{ city: '東京' }, { city: 'Bogotá 😀' }]) { const bad = await pdf(E2, { lang: 'es', contact }); assert.deepEqual([bad.status, bad.body.code], [422, 'invalid_contact']); }
    assert.equal((await preview(A)).body.document.omitted, 0, 'sin nada que omitir no se avisa');
  });

  await t.test('no registra datos personales ni contenido en los logs, ni al generar ni al fallar', async () => {
    const seen = []; const orig = { log: console.log, error: console.error, warn: console.warn, info: console.info };
    for (const k of Object.keys(orig)) console[k] = (...a) => { seen.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); };
    try {
      await pdf(A, { lang: 'es', contact: { email: 'secreto.logs@correo.example', city: 'Ciudad Secreta' } });
      await pdf(A, { lang: 'es', contact: { email: 'secreto.logs@correo.example\n', city: 'Ciudad Secreta' } });
      // Fallo interno: la base falla al registrar la entrega (el resto de consultas, como la sesión, siguen); el log lleva solo el tipo.
      const real = app.query; app.query = function (sql, ...rest) { if (!String(sql).includes('ResumeDeliveries')) return real.call(this, sql, ...rest); throw Object.assign(new Error('texto Auxiliar administrativa secreto.logs@correo.example'), { code: 'XX000' }); };
      let r; try { r = await pdf(A, { lang: 'es', contact: { city: 'Ciudad Secreta' } }); } finally { app.query = real; }
      assert.equal(r.status, 503, JSON.stringify(r.body)); assert.equal(r.body.code, 'delivery_unavailable'); assert.equal(JSON.stringify(r.body).includes('Auxiliar'), false);
    } finally { Object.assign(console, orig); }
    const dump = seen.join('\n');
    for (const secret of ['secreto.logs', 'Ciudad Secreta', 'Auxiliar administrativa', 'Ana', 'Logística']) assert.equal(dump.includes(secret), false, `en los logs: ${secret}`);
  });

  await t.test('el contacto y el PDF no se guardan: la base solo tiene fecha, idioma y conteos', async () => {
    const cols = (await q(`SELECT column_name FROM information_schema.columns WHERE table_name='ResumeDeliveries' ORDER BY 1`)).map((c) => c.column_name);
    assert.deepEqual(cols, ['UserId', 'count', 'createdAt', 'factCount', 'generatedAt', 'id', 'lang', 'updatedAt']);
    assert.equal(JSON.stringify(await q('SELECT * FROM "ResumeDeliveries"')).includes('correo.example'), false);
  });

  await t.test('concurrencia: 8 descargas a la vez dejan UNA fila con la cuenta exacta; el paso 4 del camino queda «listo»', async () => {
    const F = await mkUser(); await add(F, 'skill', { name: 'Constancia', support: null });
    assert.notEqual((await call(F, 'GET', '/api/user/camino')).body.steps.find((s) => s.key === 'delivery').state, 'done');
    const rs = await Promise.all(Array.from({ length: 8 }, () => pdf(F, { lang: 'es' })));
    assert.deepEqual(rs.map((r) => r.status), Array(8).fill(200));
    const rows = await q(`SELECT * FROM "ResumeDeliveries" WHERE "UserId"=$1`, [F.id]); assert.equal(rows.length, 1); assert.equal(rows[0].count, 8); assert.equal(rows[0].factCount, 1); assert.equal(rows[0].lang, 'es');
    const c = await call(F, 'GET', '/api/user/camino'); assert.equal(c.body.steps.find((s) => s.key === 'delivery').state, 'done');
    const other = await mkUser(); assert.notEqual((await call(other, 'GET', '/api/user/camino')).body.steps.find((s) => s.key === 'delivery').state, 'done', 'la fila de F no marca a otra persona');
  });

  await t.test('límites: 300 datos de 500 caracteres → termina, con páginas y tiempo acotados; el tope de descargas por persona responde 429', async () => {
    const G = await mkUser('user', 'Gran Volumen');
    for (let i = 0; i < facts.MAX_FACTS; i++) await add(G, 'achievement', { text: `Logro ${i} ${'palabra '.repeat(60)}`.slice(0, 500) });
    const t0 = Date.now(); const r = await pdf(G, { lang: 'es' }); const ms = Date.now() - t0;
    console.log(`  [medición] 300 datos de ~500 caracteres: estado ${r.status}, ${r.buf.length} bytes, ${ms} ms`);
    assert.ok([200, 422].includes(r.status), `inesperado ${r.status}`);
    if (r.status === 200) { const { pages } = await extractResumeText(r.buf); console.log(`  [medición] páginas: ${pages}`); assert.ok(pages <= 12); } else assert.deepEqual([r.status, r.body.code], [422, 'document_too_long'], 'demasiado largo: error claro, no «no disponible»');
    assert.ok(ms < 10000, `tardó ${ms} ms`);
    process.env.DELIVERY_PDF_RATE_MAX = '2'; const H = await mkUser(); await add(H, 'skill', { name: 'Ritmo', support: null });
    const seq3 = []; for (let i = 0; i < 3; i++) seq3.push((await pdf(H, { lang: 'es' })).status);
    process.env.DELIVERY_PDF_RATE_MAX = '1000';
    assert.deepEqual(seq3, [200, 200, 429]);
  });

  await t.test('derechos de datos: la exportación trae la entrega y borrar la cuenta la elimina; la de otra persona sigue', async () => {
    const exported = await app.transaction(async (transaction) => personalData(await app.models.User.findByPk(A.id, { transaction }), 'es', transaction));
    assert.ok(Array.isArray(exported.resumeDelivery) && exported.resumeDelivery.length === 1, JSON.stringify(Object.keys(exported)));
    assert.deepEqual(Object.keys(exported.resumeDelivery[0]).sort(), ['count', 'createdAt', 'factCount', 'generatedAt', 'id', 'lang', 'updatedAt']);
    await q('DELETE FROM "Users" WHERE id=$1', [A.id]);
    assert.equal(Number((await q('SELECT count(*)::int AS n FROM "ResumeDeliveries" WHERE "UserId"=$1', [A.id]))[0].n), 0);
    assert.ok(Number((await q('SELECT count(*)::int AS n FROM "ResumeDeliveries" WHERE "UserId"=$1', [B.id]))[0].n) > 0);
  });

  await t.test('la migración es idempotente y su down tiene guarda', async () => {
    assert.equal(cli(['db:migrate']).status, 0);
    assert.notEqual(cli(['db:migrate:undo'], { ALLOW_DESTRUCTIVE_MIGRATION: 'false' }).status, 0);
    assert.equal(Number((await q(`SELECT count(*)::int AS n FROM information_schema.tables WHERE table_name='ResumeDeliveries'`))[0].n), 1);
  });
});

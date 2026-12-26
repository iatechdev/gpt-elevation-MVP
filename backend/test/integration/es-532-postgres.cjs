// ES-532 (HU-09) · «Agregar nueva experiencia»: POST /api/user/resume-facts agrega una experiencia confirmada sin pisar lo existente, idempotente, con propietario verificado en el servidor.
// HTTP REAL, JWT real y PostgreSQL REAL (migraciones reales). Datos sintéticos; 0 llamadas a IA.
//   ES532_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54352/postgres node --test test/integration/es-532-postgres.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { once } = require('node:events');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { Client } = require('pg');
const { Sequelize } = require('sequelize');

const backend = path.resolve(__dirname, '..', '..');
const ctx = (extra = {}) => ({ preferredLanguage: 'es', residenceCountry: null, targetMarket: null, timeZone: null, profession: 'Diseñadora', interests: null, availabilityMinutesPerWeek: null,
  careerGoal: null, careerConstraints: null, sector: null, totalYearsExperience: null, experience: [], education: [], declaredSkills: [], languages: [], ...extra });

test('ES-532 PostgreSQL + HTTP: agregar una experiencia a una hoja ya cargada', { timeout: 300000 }, async (t) => {
  assert.ok(process.env.ES532_TEST_DATABASE_URL, 'Se requiere ES532_TEST_DATABASE_URL (clúster desechable en loopback)');
  const target = new URL(process.env.ES532_TEST_DATABASE_URL);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname), 'Solo loopback');
  const dbName = `es532_test_${crypto.randomBytes(8).toString('hex')}`;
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
  const migrated = spawnSync('npx', ['sequelize-cli', 'db:migrate'], { cwd: backend, encoding: 'utf8', shell: process.platform === 'win32',
    env: { ...process.env, DATABASE_URL: urlFor(dbName), DB_SSL: 'false', NODE_ENV: 'test' } });
  assert.equal(migrated.status, 0, `Fallaron las migraciones: ${(migrated.stdout + migrated.stderr).slice(-600)}`);

  app = new Sequelize(urlFor(dbName), { logging: false, dialectOptions: { ssl: false }, pool: { max: 8, min: 0, acquire: 8000 } });
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  process.env.DATA_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
  process.env.NODE_ENV = 'test';
  const dbModule = require.resolve('../../database');
  require.cache[dbModule] = { id: dbModule, filename: dbModule, loaded: true, exports: { sequelize: app } };
  require('../../associations')();
  const { issueToken } = require('../../utils/sessions');
  const { verificarToken } = require('../../middlewares/auth');
  const facts = require('../../utils/resumeFacts');
  const express = require('express');
  const api = express(); api.use(express.json());
  api.use('/api/participant-context', verificarToken, require('../../routes/participantContext'));
  api.use('/api/user/resume-facts', verificarToken, require('../../routes/resumeFacts'));
  api.use('/api/user/camino', verificarToken, require('../../routes/camino'));
  server = api.listen(0, '127.0.0.1'); await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  db = new Client({ connectionString: urlFor(dbName), ssl: false }); await db.connect();
  const q = async (text, params) => (await db.query(text, params)).rows;

  const columns = await q(`SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='Users' AND is_nullable='NO' AND column_default IS NULL AND column_name <> 'id'`);
  let seq = 0;
  async function mkUser() {
    seq += 1; const names = []; const values = [];
    for (const c of columns) {
      let v;
      if (c.column_name === 'role') v = 'user'; else if (c.column_name === 'name') v = `Sintético ${seq}`;
      else if (c.data_type.includes('char') || c.data_type === 'text') v = c.column_name === 'email' ? `canario-${seq}-${dbName}@example.test` : `sintetico-${seq}-${c.column_name}`;
      else if (c.data_type === 'integer') v = 0; else if (c.data_type === 'boolean') v = true; else if (c.data_type.startsWith('timestamp')) v = new Date(); else v = '{}';
      names.push(`"${c.column_name}"`); values.push(v);
    }
    const id = (await q(`INSERT INTO "Users" (${names.join(',')}) VALUES (${values.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id`, values))[0].id;
    await q('UPDATE "Users" SET role=$2, active=true WHERE id=$1', [id, 'user']);
    return { id, token: issueToken({ id, role: 'user' }) };
  }
  const call = async (who, method, route, body) => {
    const headers = { Authorization: `Bearer ${who.token}` }; let payload;
    if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(base + route, { method, headers, body: payload });
    const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch { /* no JSON */ }
    return { status: res.status, body: json, text };
  };
  const save = (who, context, expectedVersion, action = 'continue') => call(who, 'PUT', '/api/participant-context', { schemaVersion: 2, expectedVersion, action, context });
  const step1 = async (who) => (await call(who, 'GET', '/api/user/camino')).body.steps[0];
  const list = async (who) => (await call(who, 'GET', '/api/user/resume-facts')).body;

  const A = await mkUser(); const B = await mkUser();
  const post = (who, value, requestId = crypto.randomUUID(), kind = 'experience') => call(who, 'POST', '/api/user/resume-facts', { requestId, kind, value });
  const seed = ctx({ experience: [{ role: 'Analista', organization: 'Estudio Norte', startYear: 2018, endYear: 2020, isCurrent: false }], languages: [{ name: 'Español', level: 'nativo' }] });
  assert.equal((await save(A, seed, 0)).status, 200);
  const before = (await list(A)).facts;
  const nueva = { role: 'Coordinación de logística', organization: 'Transportes Andina', startYear: 2021, endYear: null, isCurrent: true };

  await t.test('agrega una experiencia confirmada «Lo dijiste tú» sin tocar lo existente ni pedir el PDF', async () => {
    const res = await post(A, nueva); assert.equal(res.status, 201, res.text);
    assert.equal(res.body.fact.status, 'confirmed'); assert.equal(res.body.fact.origin, 'person'); assert.equal(res.body.fact.value.role, 'Coordinación de logística');
    const after = (await list(A)).facts;
    assert.equal(after.length, before.length + 1);
    for (const old of before) { const now = after.find((f) => f.id === old.id); assert.deepEqual([now.version, now.status, now.value], [old.version, old.status, old.value], 'lo existente no cambia'); }
    assert.equal((await facts.getConfirmedFacts(A.id)).some((f) => f.value.role === 'Coordinación de logística'), true, 'Hablar, Mapa y Entrega la leen de aquí');
    assert.deepEqual(await step1(A), { key: 'resume', state: 'done', reason: null });
    assert.equal((await q('SELECT count(*)::int AS n FROM "ParticipantResumes" WHERE "UserId"=$1', [A.id]))[0].n, 0, 'no hizo falta subir ninguna hoja');
  });

  await t.test('idempotente por requestId: reintentar tras un fallo de red no duplica', async () => {
    const id = crypto.randomUUID(); const value = { ...nueva, role: 'Líder de proyecto', startYear: 2022 };
    const one = await post(A, value, id); assert.equal(one.status, 201);
    const two = await post(A, value, id); assert.equal(two.status, 200); assert.equal(two.body.created, false);
    assert.equal(two.body.fact.id, one.body.fact.id);
    assert.equal((await list(A)).facts.filter((f) => f.value.role === 'Líder de proyecto').length, 1);
  });

  await t.test('duplicado 409, contacto 422, entrada inválida 400 (nunca 5xx) y nada queda guardado', async () => {
    const count = async () => (await list(A)).facts.length; const n = await count();
    assert.equal((await post(A, nueva)).status, 409);
    assert.equal((await post(A, { ...nueva, role: 'Gerente, escribe a ana@example.test' })).status, 422);
    for (const bad of [{ role: '' }, { role: 'x'.repeat(121) }, { role: 'Ok', startYear: 1900 }, { role: 'Ok', startYear: 2025, endYear: 2020 }, { role: 'Ok', isCurrent: true, endYear: 2024 }, { role: 'Ok', extra: 1 }, 'texto', null]) {
      const r = await post(A, bad); assert.ok(r.status === 400, JSON.stringify(bad) + ' => ' + r.status + ' ' + r.text.slice(0, 120));
    }
    assert.equal((await post(A, { ...nueva, role: 'Otro cargo' }, 'no válido!')).status, 400);
    assert.equal(await count(), n);
  });

  await t.test('propietario: B no ve ni afecta lo de A, y cada una tiene lo suyo', async () => {
    assert.equal((await list(B)).facts.length, 0);
    assert.equal((await post(B, nueva)).status, 201, 'la misma experiencia en otra persona es un dato distinto');
    const a = (await list(A)).facts.filter((f) => f.value.role === 'Coordinación de logística');
    assert.equal(a.length, 1);
    const patch = await call(B, 'PATCH', '/api/user/resume-facts/' + a[0].id, { action: 'remove', expectedVersion: a[0].version });
    assert.equal(patch.status, 404, 'un ID ajeno no se puede tocar');
    assert.equal((await list(A)).facts.filter((f) => f.value.role === 'Coordinación de logística').length, 1);
  });

  await t.test('lo que la persona quitó y vuelve a agregar se reactiva como suyo (sin duplicar)', async () => {
    const mine = (await list(A)).facts.find((f) => f.value.role === 'Líder de proyecto');
    assert.equal((await call(A, 'PATCH', '/api/user/resume-facts/' + mine.id, { action: 'remove', expectedVersion: mine.version })).status, 200);
    assert.equal((await list(A)).facts.some((f) => f.value.role === 'Líder de proyecto'), false);
    const again = await post(A, { ...nueva, role: 'Líder de proyecto', startYear: 2022 }); assert.equal(again.status, 201, again.text);
    assert.equal((await list(A)).facts.filter((f) => f.value.role === 'Líder de proyecto').length, 1);
  });

  await t.test('tope de datos: el 300 entra y el 301 da 409 sin romper nada', async () => {
    const C = await mkUser();
    const total = async () => Number((await q('SELECT count(*) AS n FROM "ResumeFacts" WHERE "UserId"=$1', [C.id]))[0].n);
    const rows = Array.from({ length: 299 }, (_, i) => ({ id: crypto.randomUUID(), fp: 'fp' + i + crypto.randomBytes(12).toString('hex') }));
    for (const r of rows) await q('INSERT INTO "ResumeFacts" ("UserId", kind, origin, status, fingerprint, payload, "requestId", version, "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, $7, 1, now(), now())', [C.id, 'skill', 'person', 'confirmed', r.fp, 'x', r.id]);
    assert.equal(await total(), 299);
    assert.equal((await post(C, { role: 'Cargo 300' })).status, 201);
    assert.equal((await post(C, { role: 'Cargo 301' })).status, 409);
    assert.equal(await total(), 300);
  });
});

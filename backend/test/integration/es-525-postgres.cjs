// ES-525 · Perfil llenado a mano: lo que la persona escribe y guarda en «Tu punto de partida» cuenta como dato confirmado («Lo dijiste tú») y el paso 1 del camino avanza.
// HTTP REAL, JWT real y PostgreSQL REAL (migraciones reales). Datos sintéticos; 0 llamadas a IA.
//   ES525_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54352/postgres node --test test/integration/es-525-postgres.cjs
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

test('ES-525 PostgreSQL + HTTP: el perfil escrito a mano confirma datos y el paso 1 avanza', { timeout: 300000 }, async (t) => {
  assert.ok(process.env.ES525_TEST_DATABASE_URL, 'Se requiere ES525_TEST_DATABASE_URL (clúster desechable en loopback)');
  const target = new URL(process.env.ES525_TEST_DATABASE_URL);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname), 'Solo loopback');
  const dbName = `es525_test_${crypto.randomBytes(8).toString('hex')}`;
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
  const handMade = ctx({
    experience: [{ role: 'Diseñadora', organization: 'Estudio Norte', startYear: 2020, endYear: null, isCurrent: true }],
    education: [{ kind: 'education', title: 'Diseño Industrial', institution: null, year: 2016 }],
    declaredSkills: [{ name: 'Power BI', support: null, resumeVersion: null }, { name: 'SQL', support: null, resumeVersion: 7 }],
    languages: [{ name: 'Español', level: 'nativo' }],
  });

  await t.test('antes: sin nada escrito el paso 1 sigue en curso', async () => {
    assert.deepEqual(await step1(A), { key: 'resume', state: 'now', reason: null });
  });

  await t.test('guardar el perfil a mano crea datos confirmados («Lo dijiste tú») y el paso 1 queda listo', async () => {
    const res = await save(A, handMade, 0); assert.equal(res.status, 200, res.text);
    assert.deepEqual(await step1(A), { key: 'resume', state: 'done', reason: null });
    const l = await list(A);
    assert.equal(l.facts.length, 4, 'experiencia, formación, habilidad escrita y idioma');
    assert.ok(l.facts.every((f) => f.status === 'confirmed' && f.origin === 'person'));
    assert.equal(l.facts.some((f) => f.value.name === 'SQL'), false, 'lo que aún lleva marca de sugerido de una hoja no se confirma solo');
    assert.equal((await facts.getConfirmedFacts(A.id)).length, 4);
  });

  await t.test('un BORRADOR no confirma nada; solo «continuar» (guardado explícito)', async () => {
    const E = await mkUser();
    const res = await save(E, handMade, 0, 'save_draft'); assert.equal(res.status, 200, res.text);
    assert.deepEqual((await list(E)).facts, []);
    assert.equal((await step1(E)).state, 'now', 'un borrador no mueve el camino ni siquiera por la recuperación de cuentas antiguas');
    assert.equal((await save(E, handMade, 1)).status, 200);
    assert.equal((await list(E)).facts.length, 4);
  });

  await t.test('guardar otra vez no duplica ni resucita lo que la persona quitó en «Lo que entendimos»', async () => {
    const before = (await list(A)).facts;
    const skill = before.find((f) => f.value.name === 'Power BI');
    const gone = await call(A, 'PATCH', `/api/user/resume-facts/${skill.id}`, { action: 'remove', expectedVersion: skill.version }); assert.equal(gone.status, 200, gone.text);
    const res = await save(A, handMade, 1); assert.equal(res.status, 200, res.text);
    const after = (await list(A)).facts;
    assert.equal(after.length, before.length - 1, 'no se duplica y lo quitado sigue quitado');
    assert.equal(after.some((f) => f.value.name === 'Power BI'), false);
  });

  await t.test('editar o quitar en el PERFIL se refleja en los datos de origen manual (sin huérfanos); volver a escribirlo lo reactiva', async () => {
    const F = await mkUser();
    assert.equal((await save(F, handMade, 0)).status, 200);
    assert.equal((await list(F)).facts.length, 4);
    assert.equal((await save(F, { ...handMade, languages: [{ name: 'Español', level: 'avanzado' }], education: [] }, 1)).status, 200);
    let l = (await list(F)).facts;
    assert.equal(l.some((x) => x.kind === 'education'), false, 'quitada del perfil → ya no es un dato confirmado');
    assert.equal(l.find((x) => x.kind === 'language').value.level, 'avanzado', 'el detalle editado se actualiza');
    assert.equal(l.length, 3);
    assert.equal((await save(F, { ...handMade, education: [{ kind: 'education', title: 'Otra formación', institution: null, year: null }] }, 2)).status, 200);
    l = (await list(F)).facts; assert.equal(l.some((x) => x.value.title === 'Diseño Industrial'), false); assert.ok(l.some((x) => x.value.title === 'Otra formación'));
    assert.equal((await save(F, handMade, 3)).status, 200);
    l = (await list(F)).facts; assert.ok(l.some((x) => x.value.title === 'Diseño Industrial'), 'vuelve al escribirlo otra vez'); assert.equal(l.some((x) => x.value.title === 'Otra formación'), false);
    assert.equal(l.filter((x) => x.kind === 'education').length, 1);
  });

  await t.test('lo que la persona editó en «Lo que entendimos» no lo toca el perfil', async () => {
    const G = await mkUser();
    assert.equal((await save(G, handMade, 0)).status, 200);
    const exp = (await list(G)).facts.find((x) => x.kind === 'experience');
    const fixed = await call(G, 'PATCH', `/api/user/resume-facts/${exp.id}`, { action: 'correct', expectedVersion: exp.version, value: { ...exp.value, role: 'Directora de diseño' } }); assert.equal(fixed.status, 200, fixed.text);
    assert.equal((await save(G, { ...handMade, experience: [] }, 1)).status, 200);
    assert.ok((await list(G)).facts.some((x) => x.value.role === 'Directora de diseño'), 'su corrección sigue ahí aunque el perfil ya no lo liste');
  });

  await t.test('lo escrito por una persona no aparece en otra', async () => {
    assert.deepEqual((await list(B)).facts, []);
    assert.equal((await step1(B)).state, 'now');
  });

  await t.test('cuenta anterior a la corrección (perfil guardado, sin datos): el paso 1 se recupera al consultar el camino, con consultas y guardado simultáneos sin duplicar', async () => {
    const C = await mkUser();
    const ParticipantContext = require('../../ParticipantContext'); const { encriptarV2 } = require('../../utils/crypto');
    await ParticipantContext.create({ UserId: C.id, version: 1, completedAt: new Date(), content: encriptarV2(JSON.stringify(handMade)) });
    assert.deepEqual((await list(C)).facts, []);
    const results = await Promise.all([step1(C), step1(C), step1(C), save(C, handMade, 1)]);
    assert.deepEqual(results[0], { key: 'resume', state: 'done', reason: null }); assert.equal(results[3].status, 200, results[3].text);
    const l = (await list(C)).facts; assert.equal(l.length, 4, 'sin duplicados');
    assert.equal((await q('SELECT count(*)::int AS n FROM "ResumeFacts" WHERE "UserId"=$1', [C.id]))[0].n, 4);
  });

  await t.test('cuenta antigua: un perfil sin guardar con «continuar» no se adopta', async () => {
    const H = await mkUser();
    const ParticipantContext = require('../../ParticipantContext'); const { encriptarV2 } = require('../../utils/crypto');
    await ParticipantContext.create({ UserId: H.id, version: 1, completedAt: null, content: encriptarV2(JSON.stringify(handMade)) });
    assert.equal((await step1(H)).state, 'now'); assert.deepEqual((await list(H)).facts, []);
  });

await t.test('Q2: borrar la hoja no destruye lo «quitado» por la persona, así que el dato del perfil no reaparece', async () => {
    const J = await mkUser();
    assert.equal((await save(J, handMade, 0)).status, 200);
    const exp = (await list(J)).facts.find((x) => x.kind === 'experience');
    // el mismo dato lo sugirió además una hoja (versión 5) y la persona lo quitó en «Lo que entendimos»
    const gone = await call(J, 'PATCH', `/api/user/resume-facts/${exp.id}`, { action: 'remove', expectedVersion: exp.version }); assert.equal(gone.status, 200, gone.text);
    await q('UPDATE "ResumeFacts" SET origin=\'resume\', "resumeVersion"=5, "requestId"=NULL WHERE id=$1', [exp.id]);
    await facts.releaseForResume(J.id, 5);
    assert.equal((await q('SELECT count(*)::int AS n FROM "ResumeFacts" WHERE id=$1 AND status=\'removed\'', [exp.id]))[0].n, 1, 'la fila quitada se conserva');
    assert.equal((await save(J, handMade, 1)).status, 200); await step1(J);
    assert.equal((await list(J)).facts.some((x) => x.kind === 'experience'), false, 'no reaparece como «Lo dijiste tú»');
  });

  await t.test('exportación y eliminación de cuenta cubren los datos de origen manual', async () => {
    const I = await mkUser(); assert.equal((await save(I, handMade, 0)).status, 200);
    const { personalData } = require('../../utils/personalData');
    const exported = await app.transaction(async (transaction) => personalData(await app.models.User.findByPk(I.id, { transaction }), 'es', transaction));
    assert.equal(exported.resumeFacts.length, 4); assert.ok(exported.resumeFacts.every((x) => x.origin === 'person' && x.status === 'confirmed' && x.payload && typeof x.payload === 'object'));
    await q('DELETE FROM "Users" WHERE id=$1', [I.id]);
    assert.equal((await q('SELECT count(*)::int AS n FROM "ResumeFacts" WHERE "UserId"=$1', [I.id]))[0].n, 0);
  });

  await t.test('datos de contacto escritos a mano no se vuelven datos confirmados', async () => {
    const D = await mkUser();
    const res = await save(D, ctx({ education: [{ kind: 'education', title: 'Escríbeme a ana@example.test', institution: null, year: null }] }), 0); assert.equal(res.status, 200, res.text);
    assert.deepEqual((await list(D)).facts, []);
  });
});

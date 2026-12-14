// ES-457 (QA-E2E-A1/A2) contra PostgreSQL REAL: el chat de crisis muestra las líneas verificadas del país que envía la persona (CO, DK en ES y EN),
// y con país sin líneas (SE), sin país o con país mal formado responde el aviso genérico SIN ningún número. El proveedor de IA nunca se llama con texto de crisis.
// Rutas REALES, JWT reales, base propia desechable (embedded-postgres o ES457_TEST_DATABASE_URL en loopback). Nunca carga .env. Líneas de la base: las del piloto (ContactEntries).
const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const os = require('node:os'); const net = require('node:net');
const { once } = require('node:events'); const { randomBytes } = require('node:crypto'); const { createRequire } = require('node:module'); const { pathToFileURL } = require('node:url');

(async () => {
  const fromBackend = createRequire(path.join(path.resolve(__dirname, '../..'), 'package.json'));
  const external = await require('../support/externalPostgres.cjs').openExternalPostgres('ES457_TEST_DATABASE_URL', 'es457');
  let pg; let directory; let password; let port; let started = false; let sequelize; let server;
  if (external) pg = external.shim;
  else {
    const { default: EmbeddedPostgres } = await import(pathToFileURL(fromBackend.resolve('embedded-postgres')).href);
    directory = fs.mkdtempSync(path.join(path.resolve(os.tmpdir()), 'es457-pg-'));
    const probe = net.createServer();
    port = await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(0, '127.0.0.1', () => { const p = probe.address().port; probe.close(() => resolve(p)); }); });
    password = randomBytes(24).toString('hex');
    pg = new EmbeddedPostgres({ databaseDir: directory, user: 'es457_test', password, port, persistent: false, initdbFlags: ['--encoding=UTF8', '--locale=C'], postgresFlags: ['-h', '127.0.0.1'], onLog() {}, onError() {} });
  }
  const checks = []; const check = (label) => { checks.push(label); console.log('PASS ' + label); };
  try {
    await pg.initialise(); await pg.start(); started = true;
    const { Sequelize } = fromBackend('sequelize');
    sequelize = new Sequelize(external ? external.url : `postgres://es457_test:${password}@127.0.0.1:${port}/postgres`, { logging: false, dialectOptions: { ssl: false } });
    process.env.JWT_SECRET = randomBytes(32).toString('hex'); process.env.DATA_ENCRYPTION_KEY = randomBytes(32).toString('hex');
    const dbId = fromBackend.resolve('./database'); require.cache[dbId] = { id: dbId, filename: dbId, loaded: true, exports: { sequelize } };
    const providerCalls = [];
    const providerId = fromBackend.resolve('./utils/anthropic');
    require.cache[providerId] = { id: providerId, filename: providerId, loaded: true, exports: { MODEL: 'synthetic-no-provider', messages: { create: async (body) => { providerCalls.push(body); throw new Error('El proveedor no debe llamarse en esta prueba'); } } } };
    const express = fromBackend('express'); const app = express(); app.use(express.json());
    fromBackend('./PricingPlan');
    app.use('/api/contact-entries', fromBackend('./routes/contactEntries').publicRouter);
    app.use('/api', fromBackend('./middlewares/auth').verificarToken, fromBackend('./routes/chat'));
    await sequelize.sync();
    const User = fromBackend('./User'); const ContactEntry = fromBackend('./ContactEntry');
    await User.create({ id: 101, role: 'user', name: 'Persona sintetica', email: 'es457@example.invalid', password: 'synthetic-no-login' });
    const token = fromBackend('./utils/sessions').issueToken({ id: 101, role: 'user' });
    const day = new Date(Date.now() - 24 * 3600 * 1000).toISOString().slice(0, 10);
    const line = (country, name, contact, es, en, position) => ({ country, name, contact, descriptionEs: es, descriptionEn: en, source: 'https://example.invalid/fuente-oficial', verifiedBy: 'Persona de prueba', verifiedAt: day, active: true, position });
    await ContactEntry.bulkCreate([
      line('CO', 'Línea 106', '106', 'Línea de salud mental.', 'Mental health line.', 1),
      line('DK', 'Livslinien', '70 201 201', 'Línea de ayuda en crisis.', 'Crisis support line.', 1),
      line('DK', 'Emergencias', '112', 'Emergencias.', 'Emergencies.', 2),
    ]);
    server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); const api = `http://127.0.0.1:${server.address().port}`;
    const call = async (pathname, body) => {
      const response = await fetch(api + pathname, { method: body ? 'POST' : 'GET', headers: { ...(body ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
      return { status: response.status, body: await response.json() };
    };
    let n = 0; const chat = (body) => call('/api/chat', { requestId: `es457-turn-${String(++n).padStart(4, '0')}`, ...body });
    const CRISIS = { es: 'me quiero morir', en: 'i want to kill myself' };
    const NUMBERS = /106|70 ?201 ?201|\b112\b/;

    // 1. La lista pública (la misma de «Hoy») trae las líneas del país.
    const co = await call('/api/contact-entries?country=CO'); assert.deepEqual(co.body.entries.map((e) => e.contact), ['106']);
    const dk = await call('/api/contact-entries?country=DK'); assert.deepEqual(dk.body.entries.map((e) => e.contact), ['70 201 201', '112']);
    assert.deepEqual((await call('/api/contact-entries?country=SE')).body.entries, []);
    check('GET /api/contact-entries: CO 106; DK 70 201 201 y 112; SE vacío');

    // 2. Con país CO o DK, la respuesta de crisis lleva las líneas, en ES y EN, y no llama a la IA.
    for (const lang of ['es', 'en']) {
      const r = await chat({ message: CRISIS[lang], lang, country: 'CO' });
      assert.equal(r.status, 200); assert.equal(r.body.interrupted, true); assert.match(r.body.reply, /106/); assert.doesNotMatch(r.body.reply, /70 ?201|\b112\b/);
      const d = await chat({ message: CRISIS[lang], lang, country: 'dk' }); // minúsculas: se normaliza
      assert.equal(d.body.interrupted, true); assert.match(d.body.reply, /70 201 201/); assert.match(d.body.reply, /\b112\b/); assert.doesNotMatch(d.body.reply, /106/);
      assert.ok(!/Todavía no tenemos recursos verificados|do not have verified resources yet/i.test(r.body.reply + d.body.reply));
    }
    check('chat con country CO/DK (ES y EN): líneas verificadas del país, interrumpido, sin llamar a la IA');

    // 3. Sin país, país sin líneas o mal formado: aviso genérico sin números.
    const generic = [];
    for (const lang of ['es', 'en']) {
      for (const extra of [{}, { country: 'SE' }, { country: null }, { country: '' }, { country: 'COL' }, { country: 'C1' }, { country: 7 }]) {
        const r = await chat({ message: CRISIS[lang], lang, ...extra });
        assert.equal(r.status, 200, JSON.stringify(extra)); assert.equal(r.body.interrupted, true, JSON.stringify(extra));
        assert.doesNotMatch(r.body.reply, NUMBERS, `${lang} ${JSON.stringify(extra)}`); generic.push(r.body.reply);
      }
    }
    assert.equal(new Set(generic.filter((_r, i) => i < 7)).size, 1, 'el aviso genérico es el mismo con o sin país inválido');
    check('chat sin país, con SE o país mal formado (ES y EN): aviso genérico, sin ningún número');

    // 4. El texto de crisis nunca llegó al proveedor de IA.
    assert.equal(providerCalls.length, 0, 'ninguna llamada al proveedor con texto de crisis');
    check('el proveedor de IA no recibió ninguna llamada');
    console.log(`ES-457 PG OK (${checks.length} comprobaciones)`);
  } finally {
    if (server) await new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
    if (sequelize) await sequelize.close(); if (started) await pg.stop();
    if (directory) fs.rmSync(directory, { recursive: true, force: true });
  }
})().catch((error) => { console.error('ES-457 PG integration failed:', error.name, error.message); process.exit(1); });

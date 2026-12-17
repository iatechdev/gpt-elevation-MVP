// ES-481 contra Postgres REAL: la siembra de las líneas de ayuda del piloto (CO y DK) en ContactEntries y lo que muestra la respuesta de crisis.
// Crea y borra SOLO su propia base aleatoria en un servidor de loopback. Nunca carga .env ni usa DATABASE_URL. No llama a ningún proveedor.
// Uso (en backend/):  ES481_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54329/postgres npm run test:support-resources:pg
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const express = require('express');
const { Sequelize } = require('sequelize');

test('ES-481 PostgreSQL: siembra idempotente y reversible de CO y DK; la respuesta de crisis muestra los recursos vigentes', { timeout: 180000 }, async (t) => {
  const source = process.env.ES481_TEST_DATABASE_URL;
  assert.ok(source, 'ES481_TEST_DATABASE_URL debe apuntar a un PostgreSQL local desechable.');
  const target = new URL(source);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname), 'Solo se permite PostgreSQL en loopback.');
  const dbName = `es481_test_${randomBytes(8).toString('hex')}`;
  assert.match(dbName, /^es481_test_[a-f0-9]{16}$/);
  const admin = new Sequelize(source, { logging: false, dialectOptions: { ssl: false } });
  let sequelize; let created = false; let server;
  t.after(async () => {
    if (server) { server.close(); server.closeAllConnections(); }
    if (sequelize) await sequelize.close();
    if (created) await admin.query(`DROP DATABASE "${dbName}"`); // dbName lo genera este archivo, nunca viene de fuera
    await admin.close();
  });
  await admin.query(`CREATE DATABASE "${dbName}"`);
  created = true;
  target.pathname = '/' + dbName;
  sequelize = new Sequelize(target.toString(), { logging: false, dialectOptions: { ssl: false }, pool: { max: 6, min: 0, acquire: 8000 } });
  const dbModule = require.resolve('../../database');
  require.cache[dbModule] = { id: dbModule, filename: dbModule, loaded: true, exports: { sequelize } };

  const base = require('../../migrations/20261107020000-es193-contact-entries.cjs');
  const seed = require('../../migrations/20261217010000-es481-support-resources-seed.cjs');
  const data = require('../../migrations/data/es481-support-resources.json');
  const { loadSafetyRegistry, validateFields, publicShape, publishedEntries } = require('../../utils/contactEntries');
  const { buildSafetyReply, buildSupportNote } = require('../../utils/safety');
  const ContactEntry = require('../../ContactEntry');
  const rows = () => sequelize.query('SELECT "country", "contact", "name", "active", "position", "updatedBy" FROM "ContactEntries" ORDER BY "country", "position"', { type: 'SELECT' });
  const audits = async () => (await sequelize.query('SELECT count(*)::int AS n FROM "ContactEntryAudits"', { type: 'SELECT' }))[0].n;
  const NOW = new Date('2026-12-20T12:00:00Z');
  const replyFor = async (country, lang, now = NOW) => buildSafetyReply({ lang, country, registry: await loadSafetyRegistry(now), now });

  await base.up(sequelize);

  await t.test('los datos: exactamente las 4 líneas aprobadas, cada una con fuente oficial y válida para las reglas de ES-193', () => {
    assert.deepEqual(data.entries.map((e) => `${e.country} ${e.contact}`), ['CO 106', 'CO 123', 'DK 70 201 201', 'DK 112']);
    assert.equal(data.verifiedAt, '2026-12-17'); assert.equal(data.verifiedBy, 'Infra-Claude (lectura de página oficial); carga autorizada por Mauricio Roldán');
    for (const e of data.entries) {
      assert.match(e.source, /^https:\/\/(minsalud\.gov\.co|www\.policia\.gov\.co|www\.livslinien\.dk|politi\.dk)\//, e.name);
      const checked = validateFields({ country: e.country, name: e.name, contact: e.contact, descriptionEs: e.descriptionEs, descriptionEn: e.descriptionEn, source: e.source, verifiedBy: data.verifiedBy, verifiedAt: data.verifiedAt });
      assert.equal(checked.error, undefined, e.name);
      assert.ok(e.descriptionEs && e.descriptionEn, e.name);
    }
    assert.doesNotMatch(JSON.stringify(data.entries.filter((e) => e.name === 'Línea de emergencias 123')), /\bnica\b|\búnica\b/i); // la Policía no la llama «única»
    assert.match(data.entries.find((e) => e.name === 'Livslinien').descriptionEs, /09:00 a 05:00/); // horario exacto
  });

  await t.test('up siembra las 4 filas activas con su auditoría; una segunda ejecución no duplica nada', async () => {
    await seed.up(sequelize);
    const first = await rows();
    assert.deepEqual(first.map((r) => `${r.country} ${r.contact} ${r.name} ${r.active} ${r.position}`), [
      'CO 106 Línea 106 true 0', 'CO 123 Línea de emergencias 123 true 1', 'DK 70 201 201 Livslinien true 0', 'DK 112 Alarm 112 true 1']);
    assert.equal(await audits(), 4);
    await seed.up(sequelize); await seed.up({ sequelize }); // contrato doble
    assert.equal((await rows()).length, 4); assert.equal(await audits(), 4);
  });

  await t.test('CO y DK muestran sus recursos en la respuesta de crisis, en ES y EN, y cada país solo los suyos', async () => {
    for (const lang of ['es', 'en']) {
      const co = await replyFor('CO', lang); const dk = await replyFor('dk', lang);
      for (const line of ['• Línea 106: 106', '• Línea de emergencias 123: 123']) assert.ok(co.includes(line), `${lang} CO ${line}`);
      for (const line of ['• Livslinien: 70 201 201', '• Alarm 112: 112']) assert.ok(dk.includes(line), `${lang} DK ${line}`);
      assert.ok(!co.includes('Livslinien') && !co.includes('70 201 201') && !dk.includes('Línea 106'), lang);
      assert.match(co, lang === 'es' ? /Recursos verificados en tu país:/ : /Verified resources in your country:/);
    }
    assert.match(await replyFor('CO', 'es'), /no es un servicio de emergencias/); assert.match(await replyFor('DK', 'en'), /not an emergency or health service/);
    assert.match(buildSupportNote({ lang: 'es', country: 'CO', registry: await loadSafetyRegistry(NOW), now: NOW }), /Línea 106: 106/); // la nota de riesgo medio también
  });

  await t.test('otro país, sin país o con país mal formado: solo el texto general, sin ningún número', async () => {
    for (const country of ['ES', 'MX', 'US', null, undefined, '', 'COL', 'C', 5, {}]) {
      for (const lang of ['es', 'en']) {
        const reply = await replyFor(country, lang);
        assert.doesNotMatch(reply, /\d/, `${JSON.stringify(country)} ${lang}`);
        assert.match(reply, lang === 'es' ? /Busca la línea de ayuda o los servicios de emergencia oficiales de tu país/ : /Look for the official helpline or emergency services in your country/);
      }
    }
  });

  await t.test('la lectura pública devuelve las entradas del país con los textos ES/EN y sin procedencia', async () => {
    const { publicRouter } = require('../../routes/contactEntries');
    const app = express(); app.use('/api/contact-entries', publicRouter);
    server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
    const get = async (query) => (await (await fetch(`http://127.0.0.1:${server.address().port}/api/contact-entries${query}`)).json()).entries;
    const dk = await get('?country=DK');
    assert.deepEqual(dk.map((e) => e.name), ['Livslinien', 'Alarm 112']);
    assert.deepEqual(Object.keys(dk[0]).sort(), ['contact', 'country', 'description', 'id', 'name']);
    assert.match(dk[0].description.es, /09:00 a 05:00/); assert.match(dk[0].description.en, /09:00 to 05:00/);
    assert.equal((await get('?country=CO')).length, 2); assert.deepEqual(await get('?country=ES'), []);
    assert.equal(publicShape((await publishedEntries({ country: 'CO', now: NOW }))[0]).name, 'Línea 106');
  });

  await t.test('con la verificación vencida dejan de mostrarse: vigentes hasta el 15-jun-2027 y no desde el 16', async () => {
    assert.match(await replyFor('CO', 'es', new Date('2027-06-15T00:00:00Z')), /Línea 106: 106/);
    for (const day of ['2027-06-16T00:00:00Z', '2027-09-01T00:00:00Z']) {
      for (const country of ['CO', 'DK']) {
        const reply = await replyFor(country, 'es', new Date(day));
        assert.doesNotMatch(reply, /\d/, `${country} ${day}`); assert.match(reply, /Busca la línea de ayuda/);
      }
    }
    // Reverificar desde Contenido (ES-193) las vuelve a mostrar.
    await sequelize.query(`UPDATE "ContactEntries" SET "verifiedAt" = '2027-06-10' WHERE "country" = 'CO'`);
    assert.match(await replyFor('CO', 'es', new Date('2027-09-01T00:00:00Z')), /Línea 106: 106/);
    await sequelize.query(`UPDATE "ContactEntries" SET "verifiedAt" = '2026-12-17' WHERE "country" = 'CO'`);
  });

  await t.test('una fila vencida (o desactivada) de la lista no se muestra aunque las demás sí', async () => {
    await sequelize.query(`UPDATE "ContactEntries" SET "verifiedAt" = '2026-01-01' WHERE "contact" = '112'`);
    await sequelize.query(`UPDATE "ContactEntries" SET "active" = false WHERE "contact" = '123'`);
    const dk = await replyFor('DK', 'es'); const co = await replyFor('CO', 'es');
    assert.ok(dk.includes('Livslinien: 70 201 201') && !dk.includes('Alarm 112')); assert.ok(co.includes('Línea 106: 106') && !co.includes('123'));
    await sequelize.query(`UPDATE "ContactEntries" SET "verifiedAt" = '2026-12-17' WHERE "contact" = '112'`);
    await sequelize.query(`UPDATE "ContactEntries" SET "active" = true WHERE "contact" = '123'`);
  });

  await t.test('down: exige el permiso explícito y borra SOLO lo sembrado y no editado; no toca filas ajenas ni editadas', async () => {
    const queryInterface = sequelize.getQueryInterface();
    delete process.env.ALLOW_DESTRUCTIVE_MIGRATION;
    await assert.rejects(() => seed.down(queryInterface), /ALLOW_DESTRUCTIVE_MIGRATION/);
    assert.equal((await rows()).length, 4);
    await ContactEntry.create({ country: 'ZZ', name: 'Ajena', contact: '555 0100', active: true, updatedBy: 'otra persona' });
    await sequelize.query(`UPDATE "ContactEntries" SET "updatedBy" = 'Superadmin', "name" = 'Línea 106 (editada)' WHERE "contact" = '106'`); // editada desde Contenido
    process.env.ALLOW_DESTRUCTIVE_MIGRATION = 'true'; t.after(() => { delete process.env.ALLOW_DESTRUCTIVE_MIGRATION; });
    await seed.down(queryInterface);
    assert.deepEqual((await rows()).map((r) => `${r.country} ${r.contact}`).sort(), ['CO 106', 'ZZ 555 0100']);
    assert.equal(await audits(), 1); // solo queda la de la fila editada
    await seed.down(queryInterface); // idempotente
    assert.equal((await rows()).length, 2);
  });

  await t.test('up no pisa ni duplica una fila existente del mismo país y contacto, aunque esté inactiva o editada', async () => {
    await seed.up(sequelize);
    const all = await rows();
    assert.equal(all.filter((r) => r.contact === '106').length, 1);
    assert.equal(all.find((r) => r.contact === '106').name, 'Línea 106 (editada)');
    assert.deepEqual(all.map((r) => `${r.country} ${r.contact}`).sort(), ['CO 106', 'CO 123', 'DK 112', 'DK 70 201 201', 'ZZ 555 0100']);
  });
});

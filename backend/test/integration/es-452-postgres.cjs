// ES-452 · Publicar una versión nueva de los documentos legales sobre una ya vigente, repetirlo sin efectos, volver a la anterior, y que quien aceptó la versión anterior sigue entrando.
// Servidor REAL (server.js) y PostgreSQL REAL. 0 IA, datos sintéticos.
//   ES452_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54339/postgres node --test test/integration/es-452-postgres.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startRealApi } = require('../support/realApi.cjs');

test('ES-452 PostgreSQL + HTTP: publicación nueva, idempotencia, vuelta atrás y cuentas con la versión anterior', { timeout: 300000 }, async (t) => {
  const { q, http, app, mkUser } = await startRealApi(t, { envVar: 'ES452_TEST_DATABASE_URL', prefix: 'es452' });
  await require('../../migrations/20261120010000-es336-legal-documents.cjs').up(app);
  const { seedLegal } = require('../../scripts/seedLegal.cjs');
  const { publishLegal, restoreLegal } = require('../../scripts/publishLegal.cjs');
  const { TERMS } = require('../../utils/terms');
  const seed = require('../../seeds/legalSeed.json');

  const OLD = '2026-11-v2';
  const text = (label) => ({ title: label, sections: [{ paragraphs: [`Texto anterior ${label}.`] }] });
  const oldSeed = { version: OLD, changeKind: 'material', documents: ['privacy', 'terms', 'cookies'].flatMap((docKey) => ['es', 'en'].map((lang) => ({ docKey, lang, content: text(`${docKey}-${lang}`) }))) };
  const statuses = async () => (await q('SELECT "version", "status" FROM "LegalReleases" ORDER BY "id"')).map((r) => `${r.version}:${r.status}`);
  const titleOf = async (docKey) => (await http(null, 'GET', `/api/legal/${docKey}?lang=es`)).body.content.title;

  assert.equal((await seedLegal(app, { seed: oldSeed, termsVersion: OLD })).seeded, true);
  const user = await mkUser('user');
  await q('UPDATE "Users" SET "termsVersion" = $1, "acceptedAt" = now() WHERE "id" = $2', [OLD, user.id]);

  await t.test('la semilla inicial NO reemplaza una publicación vigente (por eso hace falta publishLegal)', async () => {
    assert.deepEqual(await seedLegal(app), { seeded: false, reason: 'already_published', version: OLD });
  });

  await t.test('un fallo a mitad no deja nada a medias', async () => {
    const broken = { ...seed, documents: [...seed.documents, ...seed.documents.slice(0, 1)] };
    await assert.rejects(publishLegal(app, { seed: broken }), (e) => e.code === 'invalid_seed');
    await assert.rejects(publishLegal(app, { seed, termsVersion: 'otra' }), (e) => e.code === 'version_mismatch');
    assert.deepEqual(await statuses(), [`${OLD}:published`]);
  });

  await t.test('publica la versión nueva, archiva la anterior y conserva los documentos que la semilla no trae', async () => {
    const out = await publishLegal(app);
    assert.deepEqual(out, { published: true, version: TERMS.version, replaced: OLD, documents: 6, carried: ['cookies'] });
    assert.deepEqual(await statuses(), [`${OLD}:archived`, `${TERMS.version}:published`]);
    const privacy = await http(null, 'GET', '/api/legal/privacy?lang=es');
    assert.equal(privacy.body.version, TERMS.version);
    assert.deepEqual(privacy.body.content, seed.documents.find((d) => d.docKey === 'privacy' && d.lang === 'es').content);
    assert.equal(await titleOf('cookies'), 'cookies-es');
  });

  await t.test('repetir no cambia nada; la misma versión con otro texto se rechaza', async () => {
    assert.deepEqual(await publishLegal(app), { published: false, reason: 'already_published', version: TERMS.version });
    const edited = { ...seed, documents: seed.documents.map((d) => ({ ...d, content: { ...d.content, title: 'Otro' } })) };
    await assert.rejects(publishLegal(app, { seed: edited }), (e) => e.code === 'content_differs');
    assert.deepEqual(await statuses(), [`${OLD}:archived`, `${TERMS.version}:published`]);
  });

  await t.test('la cuenta que aceptó la versión anterior sigue usando la plataforma y conserva su aceptación', async () => {
    assert.equal((await http(user, 'GET', '/api/consents')).status, 200);
    assert.equal((await http(user, 'GET', '/api/mood/history')).status, 200);
    assert.equal((await q('SELECT "termsVersion" FROM "Users" WHERE "id" = $1', [user.id]))[0].termsVersion, OLD);
  });

  await t.test('vuelta atrás: el texto anterior vuelve como publicación nueva, y repetirla no cambia nada', async () => {
    const out = await restoreLegal(app, OLD);
    assert.equal(out.version, `${OLD}-r1`); assert.equal(out.replaced, TERMS.version); assert.equal(out.documents, 6);
    assert.equal(await titleOf('privacy'), 'privacy-es');
    assert.deepEqual(await restoreLegal(app, OLD), { published: false, reason: 'already_published', version: `${OLD}-r1` });
    await assert.rejects(restoreLegal(app, 'no-existe'), (e) => e.code === 'not_archived');
    assert.deepEqual(await statuses(), [`${OLD}:archived`, `${TERMS.version}:archived`, `${OLD}-r1:published`]);
  });

  await t.test('dos publicaciones a la vez: queda una sola vigente', async () => {
    const next = { ...seed, version: 'piloto-9.9' };
    const results = await Promise.all([publishLegal(app, { seed: next, termsVersion: 'piloto-9.9' }), publishLegal(app, { seed: next, termsVersion: 'piloto-9.9' })]);
    assert.deepEqual(results.map((r) => r.published).sort(), [false, true]);
    assert.equal((await statuses()).filter((s) => s.endsWith(':published')).length, 1);
  });
});

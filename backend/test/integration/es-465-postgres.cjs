// ES-465 · Catálogo esm_* (cargos y competencias de Colombia): migración que aplica, no duplica y revierte; conteos; lectura HTTP con sesión. PostgreSQL REAL + server.js REAL.
// Todo dato es el del catálogo (borrador editorial, sin personas); los usuarios son sintéticos. Sin IA, sin correo, solo loopback.
//   ES465_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54465/postgres node --test test/integration/es-465-postgres.cjs
// @pg-env ES465_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54465/postgres
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startRealApi } = require('../support/realApi.cjs');
const { TABLES } = require('../../seeds/esm/schema.cjs');

const MIGRATION = '../../migrations/20261215010000-es465-esm-catalog.cjs';
const EXPECTED = {
  esm_occupations: 6, esm_occupation_i18n: 12, esm_competencies: 52, esm_competency_i18n: 104, esm_proficiency_scales: 1, esm_proficiency_levels: 4,
  esm_competency_level_descriptors: 416, esm_sources: 5, esm_occupation_tasks: 15, esm_task_competency_mappings: 59, esm_occupation_requirements: 22,
  esm_job_postings: 12, esm_job_posting_competencies: 34, esm_job_posting_observations: 12, esm_occupation_task_evidence: 41,
};

test('ES-465 PostgreSQL + HTTP: catálogo esm_* importado, idempotente, reversible y de solo lectura', { timeout: 600000 }, async (t) => {
  const { q, http, mkUser, app } = await startRealApi(t, { envVar: 'ES465_TEST_DATABASE_URL', prefix: 'es465' });
  const counts = async () => Object.fromEntries(await Promise.all(TABLES.map(async (tb) => [tb.name, Number((await q(`SELECT count(*) n FROM "${tb.name}"`))[0].n)])));
  const user = await mkUser('user');

  await t.test('tras db:migrate: 15 tablas y los conteos del respaldo (6 cargos, 52 competencias, 416 descriptores)', async () => {
    assert.deepEqual(await counts(), EXPECTED);
    const langs = await q('SELECT language_code, count(*)::int n FROM esm_competency_level_descriptors GROUP BY 1 ORDER BY 1');
    assert.deepEqual(langs, [{ language_code: 'en', n: 208 }, { language_code: 'es', n: 208 }]);
    assert.deepEqual((await q("SELECT DISTINCT occupation_status FROM esm_occupations")).map((r) => r.occupation_status), ['draft']);
  });

  await t.test('ES-117: las 15 tablas tienen RLS activa', async () => {
    const rows = await q("SELECT relname, relrowsecurity FROM pg_class WHERE relname LIKE 'esm\\_%' AND relkind='r'");
    assert.equal(rows.length, 15); assert.ok(rows.every((r) => r.relrowsecurity === true), JSON.stringify(rows.filter((r) => !r.relrowsecurity)));
  });

  await t.test('sin salario ni empleador en el esquema', async () => {
    const cols = await q("SELECT table_name, column_name FROM information_schema.columns WHERE table_name LIKE 'esm\\_%' AND (column_name ILIKE '%salary%' OR column_name ILIKE '%employer%')");
    assert.deepEqual(cols, []);
  });

  await t.test('segunda ejecución del up: no duplica y no pisa una edición', async () => {
    await q("UPDATE esm_occupation_i18n SET title='EDITADO' WHERE occupation_id='CO_CUSTOMER_SERVICE_AGENT' AND language_code='es'");
    await require(MIGRATION).up({ sequelize: app });
    await require(MIGRATION).up({ sequelize: app });
    assert.deepEqual(await counts(), EXPECTED);
    assert.equal((await q("SELECT title FROM esm_occupation_i18n WHERE occupation_id='CO_CUSTOMER_SERVICE_AGENT' AND language_code='es'"))[0].title, 'EDITADO');
    await q("DELETE FROM esm_occupation_i18n WHERE occupation_id='CO_CUSTOMER_SERVICE_AGENT' AND language_code='es'");
    await require(MIGRATION).up({ sequelize: app });
    assert.equal((await q("SELECT title FROM esm_occupation_i18n WHERE occupation_id='CO_CUSTOMER_SERVICE_AGENT' AND language_code='es'"))[0].title, 'Agente de servicio y atención al cliente');
  });

  await t.test('la integridad se hace cumplir: no hay huérfanos y las claves foráneas rechazan datos sueltos', async () => {
    const orphans = await q(`SELECT count(*)::int n FROM esm_competency_level_descriptors d LEFT JOIN esm_competencies c USING (competency_id) WHERE c.competency_id IS NULL`);
    assert.equal(orphans[0].n, 0);
    await assert.rejects(q("INSERT INTO esm_occupation_i18n (occupation_id, language_code, title) VALUES ('NO_EXISTE', 'es', 'x')"), /foreign key/);
    await assert.rejects(q("INSERT INTO esm_occupation_i18n (occupation_id, language_code, title) VALUES ('CO_DATA_ANALYST_BI', 'fr', 'x')"), /check/);
  });

  await t.test('HTTP: sin sesión 401; con sesión lista 6 cargos en borrador con el aviso de muestra', async () => {
    assert.equal((await http(null, 'GET', '/api/esm/occupations')).status, 401);
    assert.equal((await http(null, 'GET', '/api/esm/occupations/CO_DATA_ANALYST_BI')).status, 401);
    const out = await http(user, 'GET', '/api/esm/occupations');
    assert.equal(out.status, 200, JSON.stringify(out.body));
    assert.equal(out.body.status, 'borrador');
    assert.equal(out.body.occupations.length, 6);
    assert.ok(out.body.occupations.every((o) => o.title.es && o.title.en && o.country === 'CO'));
    assert.match(out.body.notice.es, /muestra intencional/); assert.match(out.body.notice.en, /intentional sample/);
  });

  await t.test('HTTP: ficha de un cargo con tareas, competencias con niveles ES/EN, requisitos, anuncios y fuentes; sin salario ni empleador', async () => {
    const out = await http(user, 'GET', '/api/esm/occupations/CO_CUSTOMER_SERVICE_AGENT');
    assert.equal(out.status, 200, JSON.stringify(out.body));
    const b = out.body;
    assert.equal(b.status, 'borrador');
    assert.ok(b.tasks.length > 0 && b.requirements.length > 0 && b.competencies.length > 0 && b.sampleAds.length > 0 && b.sources.length > 0);
    for (const c of b.competencies) {
      assert.equal(c.levels.length, 4, c.id);
      assert.deepEqual(c.levels.map((l) => l.levelCode), ['awareness', 'foundational', 'applied', 'adaptive']);
      assert.ok(c.levels.every((l) => l.descriptor.es && l.descriptor.en) && c.label.es && c.label.en);
    }
    assert.ok(b.requirements.every((r) => r.sampleSize === null || r.sampleSize > 0));
    const json = JSON.stringify(b);
    assert.ok(!/"(salary|employer)\w*"/i.test(json), "clave de salario o empleador");
    assert.ok(!/@/.test(json));
    // Los cuatro cargos de entrada y las dos variantes con IA resuelven
    for (const o of (await http(user, 'GET', '/api/esm/occupations')).body.occupations) assert.equal((await http(user, 'GET', `/api/esm/occupations/${o.id}`)).status, 200, o.id);
  });

  await t.test('HTTP: id inexistente o con forma inválida: 404 estable; solo GET (escritura rechazada)', async () => {
    for (const id of ['NO_EXISTE', encodeURIComponent("x'; DROP TABLE esm_occupations;--"), 'a'.repeat(200)]) {
      const out = await http(user, 'GET', `/api/esm/occupations/${id}`);
      assert.equal(out.status, 404, id); assert.equal(out.body.code, 'occupation_not_found');
    }
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal([404, 405].includes((await http(user, method, '/api/esm/occupations/CO_DATA_ANALYST_BI', { title: 'x' })).status), true, method);
    assert.deepEqual(await counts(), EXPECTED);
  });

  await t.test('down: sin ALLOW_DESTRUCTIVE_MIGRATION se niega; con él revierte limpio y el up vuelve a cargar todo', async () => {
    const qi = app.getQueryInterface();
    delete process.env.ALLOW_DESTRUCTIVE_MIGRATION;
    await assert.rejects(require(MIGRATION).down(qi), /ALLOW_DESTRUCTIVE_MIGRATION/);
    assert.deepEqual(await counts(), EXPECTED);
    process.env.ALLOW_DESTRUCTIVE_MIGRATION = 'true';
    try {
      await require(MIGRATION).down(qi);
      await require(MIGRATION).down(qi); // repetir tampoco falla
    } finally { delete process.env.ALLOW_DESTRUCTIVE_MIGRATION; }
    assert.deepEqual(await q("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name LIKE 'esm\\_%'"), []);
    assert.equal(Number((await q('SELECT count(*) n FROM "Users"'))[0].n) >= 1, true, 'las tablas de la aplicación siguen intactas');
    await require(MIGRATION).up({ sequelize: app });
    assert.deepEqual(await counts(), EXPECTED);
  });
});

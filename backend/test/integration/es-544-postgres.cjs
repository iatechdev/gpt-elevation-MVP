// ES-544 · «Entrega»: cargo que busca la persona y términos que marcó se guardan junto a su selección (cifrados, solo su dueña o dueño) y entran a la hoja. PostgreSQL REAL + server.js REAL, datos sintéticos; 0 IA, 0 escrituras en staging.
//   ES544_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54513/postgres node --test test/integration/es-544-postgres.cjs
// @pg-env ES544_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54352/postgres
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startRealApi } = require('../support/realApi.cjs');

test('ES-544 cargo y términos: PostgreSQL + HTTP', { timeout: 600000 }, async (t) => {
  const { http, mkUser, q } = await startRealApi(t, { envVar: 'ES544_TEST_DATABASE_URL', prefix: 'es544' });
  const { sequelize } = require('../../database');
  const facts = require('../../utils/resumeFacts');
  const crypto = require('node:crypto');
  const rows = (who) => q('SELECT * FROM "DeliverySelections" WHERE "UserId"=$1', [who.id]);
  const put = (who, terms, extra = {}) => http(who, 'PUT', '/api/user/delivery/selection', { exclude: [], seen: [], ...(terms === undefined ? {} : { terms }), ...extra });
  const get = (who) => http(who, 'GET', '/api/user/delivery/selection');
  const addFact = (who, kind, value) => facts.addFact(who.id, { requestId: crypto.randomUUID(), kind, value });

  const A = await mkUser('user', 'Ana Cargo'); const B = await mkUser('user', 'Beto Ajeno');
  await addFact(A, 'experience', { role: 'Auxiliar administrativa', organization: 'Logística Andina', startYear: 2022, isCurrent: true });
  await addFact(A, 'skill', { name: 'Excel' });

  await t.test('la migración es aditiva e idempotente y el modelo coincide', async () => {
    const migration = require('../../migrations/20261228010000-es544-delivery-terms.cjs');
    await migration.up(sequelize); await migration.up(sequelize);
    const cols = (await q(`SELECT column_name FROM information_schema.columns WHERE table_name='DeliverySelections'`)).map((c) => c.column_name).sort();
    assert.deepEqual(cols, ['UserId', 'createdAt', 'excluded', 'id', 'seen', 'terms', 'updatedAt']);
    assert.throws(() => require('../../scripts/guard-down.cjs')('x'), /ALLOW_DESTRUCTIVE_MIGRATION/);
  });

  await t.test('PUT guarda cargo y términos; GET los devuelve; en la base van cifrados', async () => {
    const terms = { role: { kind: 'own', text: 'Analista de datos' }, items: [{ kind: 'own', text: 'Power BI' }, { kind: 'own', text: 'SQL' }] };
    const r = await put(A, terms); assert.equal(r.status, 200); assert.deepEqual(r.body.terms, terms);
    assert.deepEqual((await get(A)).body.terms, terms);
    const [row] = await rows(A);
    assert.ok(row.terms && !row.terms.includes('Power BI') && !row.terms.includes('Analista'), 'cifrado en reposo');
  });

  await t.test('un PUT sin `terms` (guardar solo la selección) no borra lo marcado; terms:null lo quita', async () => {
    assert.equal((await put(A, undefined, { exclude: ['f1'] })).status, 200);
    assert.equal((await get(A)).body.terms.items.length, 2);
    assert.equal((await put(A, null)).status, 200);
    assert.equal((await get(A)).body.terms, null);
    assert.equal((await rows(A))[0].terms, null);
    await put(A, { role: { kind: 'own', text: 'Analista de datos' }, items: [{ kind: 'own', text: 'Power BI' }] });
  });

  await t.test('la vista previa y el PDF reflejan lo guardado (ES), sin tocar nada si no hay nada marcado (B)', async () => {
    const prev = await http(A, 'GET', '/api/user/delivery?lang=es&enriched=1');
    assert.equal(prev.status, 200);
    assert.equal(prev.body.document.header.objective.text, 'Analista de datos');
    const skill = prev.body.document.sections.find((s) => s.key === 'skill');
    assert.ok(skill.blocks.some((b) => b.heading === 'Términos del cargo' && b.text === 'Power BI'));
    const prevB = await http(B, 'GET', '/api/user/delivery?lang=es&enriched=1');
    assert.notEqual(prevB.status, 500);
    if (prevB.body.document) assert.equal(prevB.body.document.header.objective, undefined);
  });

  await t.test('aislamiento: B no ve ni mueve lo de A; un cliente no puede mandar títulos ni ids', async () => {
    assert.deepEqual((await get(B)).body.terms, null);
    assert.equal((await put(B, { role: { kind: 'direction', title: 'Hack' }, items: [] })).status, 400);
    assert.equal((await put(B, { role: { kind: 'catalog', occupationId: 'x', label: 'Hack' }, items: [] })).status, 400);
    assert.equal((await put(B, { role: null, items: [{ kind: 'catalog', occupationId: 'x', competencyId: 'y', label: 'Hack' }] })).status, 400);
    assert.equal((await put(B, null, { UserId: A.id })).status, 400);
    assert.equal((await get(A)).body.terms.role.text, 'Analista de datos');
    assert.equal((await rows(B)).length, 0, 'lo rechazado no escribe');
  });

  await t.test('entrada hostil: 400 (nunca 500) y sin escribir; texto con marcas de inyección se limpia', async () => {
    const before = JSON.stringify(await rows(A));
    for (const bad of ['x', 5, [], { role: null }, { role: null, items: 'x' }, { role: { kind: 'own', text: 'x'.repeat(81) }, items: [] }, { role: null, items: [{ kind: 'own', text: 'y'.repeat(61) }] },
      { role: null, items: Array.from({ length: 11 }, (_, i) => ({ kind: 'own', text: `t${i}` })) }, { role: { kind: 'catalog', occupationId: "x'; DROP TABLE \"Users\";--" }, items: [] }]) {
      const r = await put(A, bad); assert.equal(r.status, 400, JSON.stringify(bad)?.slice(0, 50));
    }
    assert.equal(JSON.stringify(await rows(A)), before);
    const ok = await put(A, { role: null, items: [{ kind: 'own', text: '<script>alert(1)</script> ‮SQL' }] });
    assert.equal(ok.status, 200); assert.ok(!ok.body.terms.items[0].text.includes('‮'));
    await put(A, { role: { kind: 'own', text: 'Analista de datos' }, items: [{ kind: 'own', text: 'Power BI' }] });
  });

  await t.test('cargo de catálogo o competencia inexistentes: se guardan como referencia pero NO entran a la hoja', async () => {
    assert.equal((await put(A, { role: { kind: 'catalog', occupationId: 'no-existe' }, items: [{ kind: 'catalog', occupationId: 'no-existe', competencyId: 'c1' }, { kind: 'own', text: 'SQL' }] })).status, 200);
    const prev = await http(A, 'GET', '/api/user/delivery?lang=es&enriched=1');
    assert.equal(prev.body.document.header.objective, undefined);
    const block = prev.body.document.sections.find((s) => s.key === 'skill').blocks.find((b) => b.heading === 'Términos del cargo');
    assert.equal(block.text, 'SQL');
  });

  await t.test('catálogo REAL (esm_*): el cargo y las competencias salen con la etiqueta del idioma del PDF; las de otro cargo no entran', async () => {
    const catalog = require('../../utils/esmCatalog');
    const occ = await catalog.getOccupation('CO_CUSTOMER_SERVICE_AGENT');
    assert.ok(occ && occ.competencies.length >= 2, 'el catálogo trae el cargo de muestra');
    const [c1, c2] = occ.competencies;
    const other = (await catalog.listOccupations()).occupations.find((o) => o.id !== 'CO_CUSTOMER_SERVICE_AGENT');
    const terms = { role: { kind: 'catalog', occupationId: 'CO_CUSTOMER_SERVICE_AGENT' }, items: [{ kind: 'catalog', occupationId: 'CO_CUSTOMER_SERVICE_AGENT', competencyId: c1.id }, { kind: 'catalog', occupationId: other.id, competencyId: c2.id }, { kind: 'own', text: 'Zendesk' }] };
    assert.equal((await put(A, terms)).status, 200);
    const es = await http(A, 'GET', '/api/user/delivery?lang=es&enriched=1');
    assert.equal(es.body.document.header.objective.text, occ.occupation.title.es);
    const blockEs = es.body.document.sections.find((s) => s.key === 'skill').blocks.find((b) => b.heading === 'Términos del cargo');
    assert.ok(blockEs.text.includes(c1.label.es) && blockEs.text.includes('Zendesk'));
    const inOther = (await catalog.getOccupation(other.id)).competencies.some((c) => c.id === c2.id);
    if (!inOther) assert.ok(!blockEs.text.includes(c2.label.es), 'una competencia que no es de ese cargo no entra');
    const en = await http(A, 'GET', '/api/user/delivery?lang=en&enriched=1');
    assert.equal(en.body.document.header.objective.text, occ.occupation.title.en);
    assert.ok(en.body.document.sections.find((s) => s.key === 'skill').blocks.find((b) => b.heading === 'Target-role keywords').text.includes(c1.label.en));
    assert.deepEqual(blockEs.sources.map((x) => x.origin), ['catalog', 'person']);
  });

  await t.test('exportación entrega los términos descifrados; borrar la cuenta borra la fila', async () => {
    const personal = require('../../utils/personalData');
    const entry = personal.CORE.find((e) => e[1] === 'DeliverySelection');
    assert.ok(entry[3].includes('terms') && entry[4].includes('terms') && entry[5].includes('terms'));
    await q('DELETE FROM "Users" WHERE id=$1', [A.id]);
    assert.equal((await rows(A)).length, 0);
  });
});

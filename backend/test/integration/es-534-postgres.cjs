// ES-534 · «Entrega»: la selección de la hoja se conserva entre recargas y sesiones (solo su dueña o dueño). PostgreSQL REAL + server.js REAL, datos sintéticos; 0 IA, 0 escrituras en staging.
//   ES534_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54352/postgres node --test test/integration/es-534-postgres.cjs
// @pg-env ES534_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54352/postgres
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { startRealApi } = require('../support/realApi.cjs');

test('ES-534 selección de la hoja: PostgreSQL + HTTP', { timeout: 600000 }, async (t) => {
  const { http, mkUser, q } = await startRealApi(t, { envVar: 'ES534_TEST_DATABASE_URL', prefix: 'es534' });
  const evidence = require('../../utils/evidence');
  const { sequelize } = require('../../database');
  const rid = () => `es534-${crypto.randomUUID().slice(0, 12)}`;
  const payload = (title) => ({ title, situation: `Situación de ${title}`, responsibility: { text: `Me encargué de ${title}` }, actions: [{ text: `Acción de ${title}` }], delivered: { text: `Entregué ${title}` }, observedEffect: { known: false } });
  const logro = async (who, title) => (await evidence.create(who.id, { payload: payload(title), status: 'confirmed', requestId: rid() })).id;
  const get = (who) => http(who, 'GET', '/api/user/delivery/selection');
  // `seen` lo manda la pantalla (los logros que mostró). Por defecto: todos los de la persona hoy (lo que vería una pantalla al día); las pruebas de pantalla vieja lo pasan a mano.
  const seenOf = async (who) => (await q('SELECT id FROM "Evidence" WHERE "UserId"=$1', [who.id])).map((r) => `e${r.id}`);
  const put = async (who, body) => http(who, 'PUT', '/api/user/delivery/selection', body && typeof body === 'object' && !Array.isArray(body) && 'exclude' in body && !('seen' in body) && !('UserId' in body) && !('extra' in body) ? { ...body, seen: await seenOf(who) } : body);
  const rows = (who) => q('SELECT * FROM "DeliverySelections" WHERE "UserId"=$1', [who.id]);

  const A = await mkUser('user', 'Ana Selecciona'); const B = await mkUser('user', 'Beto Ajeno'); const C = await mkUser('user', 'Carla Nueva');
  const aIds = []; for (let i = 1; i <= 8; i += 1) aIds.push(await logro(A, `Logro ${i} de Ana`)); // ids crecientes: los 6 más recientes son los últimos
  const bId = await logro(B, 'CANARIO-Beto');
  const keys = (ids) => ids.map((id) => `e${id}`);

  await t.test('la migración es aditiva, idempotente y con RLS; el modelo coincide', async () => {
    const migration = require('../../migrations/20261226000000-es534-delivery-selection.cjs');
    await migration.up(sequelize); await migration.up(sequelize); await require('../../migrations/20261228010000-es544-delivery-terms.cjs').up(sequelize); // idempotente (+ ES-544)
    const [r] = await q(`SELECT relrowsecurity FROM pg_class WHERE relname='DeliverySelections'`);
    assert.equal(r.relrowsecurity, true);
    const cols = (await q(`SELECT column_name FROM information_schema.columns WHERE table_name='DeliverySelections'`)).map((c) => c.column_name).sort();
    assert.deepEqual(cols, ['UserId', 'createdAt', 'excluded', 'id', 'seen', 'terms', 'updatedAt']);
    assert.throws(() => require('../../scripts/guard-down.cjs')('x'), /ALLOW_DESTRUCTIVE_MIGRATION/); // el down sin permiso no corre
  });

  await t.test('sin fila: por defecto los 6 más recientes entran y los 2 más viejos quedan fuera; GET no escribe nada', async () => {
    const res = await get(A);
    assert.equal(res.status, 200);
    assert.equal(res.body.saved, false);
    assert.deepEqual(res.body.exclude, keys(aIds.slice(0, 2)).sort());
    assert.equal((await rows(A)).length, 0, 'leer no guarda');
  });

  await t.test('PUT guarda y se conserva entre «sesiones»: otra sesión de la misma persona lee lo mismo; reemplazo idempotente', async () => {
    const mine = [`e${aIds[7]}`, `e${aIds[6]}`, 'f12', 'kcomunicacion'];
    const r1 = await put(A, { exclude: mine }); assert.equal(r1.status, 200); assert.equal(r1.body.saved, true);
    const r2 = await put(A, { exclude: [...mine].reverse() }); assert.equal(r2.status, 200);
    assert.equal((await rows(A)).length, 1, 'una fila por persona');
    const again = await get(A);
    assert.equal(again.body.saved, true);
    assert.deepEqual(again.body.exclude, [...mine].sort()); // ya había 6 incluidos y nada nuevo: no se toca
    const [row] = await rows(A);
    assert.deepEqual(JSON.parse(row.seen).sort(), keys(aIds).sort());
    assert.ok(!JSON.stringify(row).includes('Logro 1'), 'solo claves, nada de texto');
  });

  await t.test('incluir todo (lista vacía) también se conserva: no vuelven los 6 por defecto', async () => {
    assert.equal((await put(A, { exclude: [] })).status, 200);
    assert.deepEqual((await get(A)).body.exclude, []);
  });

  await t.test('logro nuevo: entra solo mientras haya menos de 6 incluidos; con 6 o más queda fuera', async () => {
    assert.equal((await put(A, { exclude: keys(aIds.slice(0, 2)) })).status, 200); // 6 incluidos
    const nuevo = await logro(A, 'Logro 9 de Ana');
    const r = await get(A);
    assert.ok(r.body.exclude.includes(`e${nuevo}`), 'con 6 incluidos, el nuevo queda fuera');
    assert.ok(!r.body.seen.includes(`e${nuevo}`));
    // ahora la persona incluye solo 3: el siguiente nuevo SÍ entra
    assert.equal((await put(A, { exclude: keys(aIds.slice(0, 5)).concat(`e${nuevo}`) })).status, 200); // incluidos: 3
    const otro = await logro(A, 'Logro 10 de Ana');
    const r2 = await get(A);
    assert.ok(!r2.body.exclude.includes(`e${otro}`), 'con 3 incluidos, el nuevo entra');
  });

  await t.test('QA2-534-M1: `seen` es lo que la pantalla mostró; un logro que apareció después (6→7) sigue la regla de «nuevo» y no entra solo', async () => {
    const D = await mkUser('user', 'Dora Seis');
    const six = []; for (let i = 1; i <= 6; i += 1) six.push(await logro(D, `Logro ${i} de Dora`));
    assert.equal((await put(D, { exclude: [] })).status, 200); // 6 incluidos, la pantalla vio los 6
    const septimo = await logro(D, 'Logro 7 de Dora'); // aparece (otra pestaña, Hablar) con la pantalla ya abierta
    // la pantalla vieja guarda un cambio sin saber del séptimo: manda lo que tenía
    assert.equal((await put(D, { exclude: [], seen: keys(six) })).status, 200);
    const [row] = await rows(D);
    assert.deepEqual(JSON.parse(row.seen).sort(), keys(six).sort(), 'el séptimo no se marca como visto');
    const r = await get(D);
    assert.ok(r.body.exclude.includes(`e${septimo}`), 'con 6 incluidos, el séptimo queda fuera');
    assert.equal(r.body.exclude.length, 1);
    // una pantalla que sí lo vio y lo incluyó (7) conserva su elección
    assert.equal((await put(D, { exclude: [], seen: keys([...six, septimo]) })).status, 200);
    assert.deepEqual((await get(D)).body.exclude, []);
    // claves ajenas, viejas o repetidas en `seen` se ignoran; mal formadas dan 400
    assert.equal((await put(D, { exclude: [], seen: [...keys(six), `e${bId}`, 'e999999991', `e${six[0]}`] })).status, 200);
    assert.deepEqual(JSON.parse((await rows(D))[0].seen).sort(), keys(six).sort());
    for (const bad of [['f1'], ['x'], [5], 'e1', null]) assert.equal((await put(D, { exclude: [], seen: bad })).status, 400, JSON.stringify(bad));
    assert.equal((await put(D, { exclude: [] , seen: undefined })).status, 400, 'seen es obligatorio');
  });

  await t.test('un logro que ya no existe se ignora al leer y se poda al guardar', async () => {
    const [ghost] = [999999991];
    const res = await put(A, { exclude: [`e${aIds[0]}`, `e${ghost}`, 'f5'] });
    assert.equal(res.status, 200);
    assert.ok(!res.body.exclude.includes(`e${ghost}`) && res.body.exclude.includes('f5'));
    const [row] = await rows(A);
    assert.ok(!row.excluded.includes(String(ghost)));
  });

  await t.test('aislamiento A/B: cada persona solo ve y escribe lo suyo; ni ids ni cuerpo mueven la fila ajena', async () => {
    assert.equal((await put(B, { exclude: [`e${bId}`] })).status, 200);
    const mineA = (await get(A)).body.exclude;
    assert.ok(!JSON.stringify(mineA).includes(String(bId)));
    const gb = await get(B);
    assert.deepEqual(gb.body.exclude, [`e${bId}`]);
    assert.equal((await put(B, { exclude: [], UserId: A.id, userId: A.id })).status, 400); // esquema cerrado: nada de ids
    assert.deepEqual((await get(A)).body.exclude, mineA, 'la selección de A no cambió');
    assert.ok(!(await get(B)).body.exclude.some((k) => k.startsWith('e') && aIds.map((i) => `e${i}`).includes(k)), 'B no ve logros de A');
    assert.equal((await rows(A)).length, 1); assert.equal((await rows(B)).length, 1);
  });

  await t.test('entrada inválida y hostil: 400, nunca 500, y no se escribe', async () => {
    const before = JSON.stringify(await rows(A));
    for (const bad of [undefined, {}, { exclude: 'f1' }, { exclude: ['x1'] }, { exclude: ['f0'] }, { exclude: ['f1;drop table'] }, { exclude: [5] }, { exclude: null }, { exclude: ['f1'], extra: 1 }, [], { exclude: Array.from({ length: 501 }, (_, i) => `f${i + 1}`) }]) {
      const r = await put(A, bad);
      assert.equal(r.status, 400, JSON.stringify(bad)?.slice(0, 60));
    }
    assert.equal((await put(A, { exclude: ['f1', 'f1', 'f1'] })).status, 200); // repetir es un conjunto
    assert.notEqual(JSON.stringify(await rows(A)), before); // el último válido sí escribió
    assert.equal((await put(A, { exclude: Array.from({ length: 500 }, (_, i) => `f${i + 1}`) })).status, 200); // 500 distintas: tope
  });

  await t.test('rol que no es persona 403; sin evidencias GET no falla', async () => {
    const pro = await mkUser('therapist');
    assert.equal((await get(pro)).status, 403); assert.equal((await put(pro, { exclude: [] })).status, 403);
    const r = await get(C);
    assert.equal(r.status, 200); assert.deepEqual(r.body, { saved: false, exclude: [], seen: [], terms: null });
  });

  await t.test('exportación incluye la selección propia; borrar la cuenta la borra (cascada)', async () => {
    const personal = require('../../utils/personalData');
    assert.ok(personal.CORE.some((e) => JSON.stringify(e).includes('DeliverySelection')), 'registrada en personalData (exportación y borrado)');
    await q('DELETE FROM "Users" WHERE id=$1', [B.id]);
    assert.equal((await rows(B)).length, 0);
  });
});

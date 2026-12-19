// ES-494 · Entrega v2 (servidor): `exclude` por línea (GET, PDF, traducción) y `selection` (todo lo elegible, con categoría, respaldo y nivel solo informativo).
// PostgreSQL REAL + server.js REAL + proveedor de IA DOBLE (ninguna llamada real), datos sintéticos.
//   ES494_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54471/postgres npm run test:delivery-exclude:pg
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { startRealApi } = require('../support/realApi.cjs');

test('ES-494 PostgreSQL + HTTP: exclude por línea y selection', { timeout: 600000 }, async (t) => {
  const { base, http, mkUser, provider } = await startRealApi(t, { envVar: 'ES494_TEST_DATABASE_URL', prefix: 'es494' });
  const facts = require('../../utils/resumeFacts');
  const evidence = require('../../utils/evidence'); const skillMap = require('../../utils/skillMap'); const catalog = require('../../utils/skillCatalog');
  const { extractResumeText } = require('../../utils/resumePdf');
  process.env.DELIVERY_PDF_RATE_MAX = '1000'; process.env.DELIVERY_TRANSLATION_RATE_MAX = '1000';
  const rid = () => `es494-${crypto.randomUUID().slice(0, 12)}`;
  const add = async (who, kind, value) => (await facts.addFact(who.id, { requestId: rid(), kind, value })).fact.id;
  const get = (who, qs = '') => http(who, 'GET', `/api/user/delivery?lang=es&enriched=1${qs}`);
  const propose = (who, body = {}) => http(who, 'POST', '/api/user/delivery/translation', { sourceLang: 'es', targetLang: 'en', approveAi: true, enriched: true, ...body });
  const pdf = async (who, body) => {
    const res = await fetch(`${base}/api/user/delivery/resume.pdf`, { method: 'POST', headers: { Authorization: `Bearer ${who.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const buf = Buffer.from(await res.arrayBuffer());
    let json = null; if ((res.headers.get('content-type') || '').includes('json')) json = JSON.parse(buf.toString('utf8'));
    return { status: res.status, buf, body: json };
  };
  const text = async (buf) => (await extractResumeText(buf)).text;
  const prompt = () => JSON.parse(provider.requests.at(-1)).messages[0].content;
  const sent = () => { const p = prompt(); const b = p.match(/<(UNTRUSTED_[0-9A-F]{16})>\n/)[1]; return p.split(`<${b}>\n`)[1].split(`\n</${b}>`)[0]; };
  provider.reply = (args) => {
    const body = typeof args.messages?.[0]?.content === 'string' ? args.messages[0].content : '';
    const b = body.match(/<(UNTRUSTED_[0-9A-F]{16})>\n/)[1];
    const items = JSON.parse(body.split(`<${b}>\n`)[1].split(`\n</${b}>`)[0]);
    return JSON.stringify({ items: items.map((i) => ({ id: i.id, text: `EN: ${i.text}` })) });
  };

  const levels = Object.fromEntries([1, 2, 3, 4].map((k) => [k, { es: `nivel ${k}`, en: `level ${k}` }]));
  const def = (es, en, territories) => ({ type: 'transversal', labels: { es, en }, territories, rubric: { levels, source: 'Fuente sintética', verifiedBy: 'Revisor sintético', verifiedAt: '2026-10-01' } });
  const draft = await catalog.createDraft();
  await catalog.upsertSkill(draft.id, 'comunicacion', def('Comunicación', 'Communication', ['com', 'dir']));
  await catalog.upsertSkill(draft.id, 'organizacion', def('Organización', 'Organization', []));
  await catalog.publish(draft.id, 1);
  const payload = (title) => ({ title, situation: `Situación de ${title}`, responsibility: { text: `Me encargué de ${title}` }, actions: [{ text: `Acción de ${title}` }], delivered: { text: `Entregué ${title}` }, observedEffect: { known: false } });
  const newEvidence = async (who, title) => { const out = await evidence.create(who.id, { payload: payload(title), status: 'confirmed', requestId: rid() }); return { id: out.id, version: out.version }; };
  const assess = (who, skillKey, ev, level = 2) => skillMap.selfAssess(who.id, { skillKey, level, evidenceRefs: [{ evidenceId: ev.id, version: ev.version }], requestId: rid() });

  const A = await mkUser('user', 'Ana Selecciona'); const B = await mkUser('user', 'Beto Ajeno');
  const fExp = await add(A, 'experience', { role: 'Auxiliar administrativa', organization: 'Logística Ñuñoa', startYear: 2019, endYear: null, isCurrent: true });
  const fSkill = await add(A, 'skill', { name: 'Excel' });
  const fAch = await add(A, 'achievement', { text: 'Reduje el cierre de mes de 5 a 4 días.' });
  const e1 = await newEvidence(A, 'Ordené el archivo del área'); const e2 = await newEvidence(A, 'Coordiné el pedido');
  await assess(A, 'comunicacion', e1, 2); await assess(A, 'organizacion', e2, 1);
  const bFact = await add(B, 'achievement', { text: 'CANARIO-DeBeto' }); const bEv = await newEvidence(B, 'CANARIO-EvidenciaBeto'); await assess(B, 'comunicacion', bEv);
  assert.ok(fExp && fSkill && fAch && bFact);
  const all = (res) => JSON.stringify(res.body.document);

  await t.test('selection: todo lo elegible con su clave por origen, categoría principal, respaldo y nivel solo informativo (el nivel no entra al documento)', async () => {
    const res = await get(A);
    assert.equal(res.status, 200);
    const s = res.body.selection;
    assert.deepEqual(s.facts.map((f) => [f.key, f.section, f.label, f.excluded]), [[`f${fExp}`, 'experience', 'Auxiliar administrativa', false], [`f${fSkill}`, 'skill', 'Excel', false], [`f${fAch}`, 'achievement', 'Reduje el cierre de mes de 5 a 4 días.', false]]);
    assert.deepEqual(s.stories.map((x) => [x.key, x.title, x.origin, x.excluded]), [[`e${e1.id}`, 'Ordené el archivo del área', 'map', false], [`e${e2.id}`, 'Coordiné el pedido', 'map', false]]);
    const com = s.keywords.find((k) => k.key === 'kcomunicacion'); const org = s.keywords.find((k) => k.key === 'korganizacion');
    assert.deepEqual([com.label, com.territory, com.level, com.backerCount, com.backers.map((b) => [b.key, b.title])], ['Comunicación', { id: 'dir', label: 'Dirección & Liderazgo' }, 2, 1, [[`e${e1.id}`, 'Ordené el archivo del área']]]);
    assert.deepEqual([org.territory, org.level], [null, 1]);
    assert.equal(JSON.stringify(res.body.document).includes('"level"'), false);
    assert.equal((await get(A, '&exclude=')).body.selection.facts.length, 3);
    // sin enriched no hay selection y el contrato de ES-471 no cambia
    const v1 = await http(A, 'GET', '/api/user/delivery?lang=es');
    assert.equal(v1.body.selection, undefined);
  });

  await t.test('exclude en el GET: lo excluido sale del documento y se marca en selection; es solo del enriquecido y entra por esquema cerrado', async () => {
    const res = await get(A, `&exclude=f${fAch},e${e2.id},kcomunicacion`);
    assert.equal(res.status, 200);
    const doc = all(res);
    assert.ok(!doc.includes('Reduje el cierre') && !doc.includes('Coordiné el pedido') && !doc.includes('Comunicación'));
    assert.ok(doc.includes('Excel') && doc.includes('Ordené el archivo del área'));
    const s = res.body.selection;
    assert.deepEqual([s.facts.find((f) => f.key === `f${fAch}`).excluded, s.stories.find((x) => x.key === `e${e2.id}`).excluded, s.keywords.find((k) => k.key === 'kcomunicacion').excluded, s.stories.find((x) => x.key === `e${e1.id}`).excluded], [true, true, true, false]);
    for (const bad of ['x1', 'f0', 'f-1', 'e', 'kA', 'f1;drop', `f${fAch},`, 'f1,'.repeat(501)]) assert.equal((await get(A, `&exclude=${encodeURIComponent(bad)}`)).status, 400, bad);
    assert.equal((await http(A, 'GET', `/api/user/delivery?lang=es&exclude=f${fAch}`)).status, 400); // sin enriched
    // Criterio único (QA2-542-01): la exclusión es un conjunto; repetir no cambia nada, ni en la lista ni en varios parámetros.
    const once = await get(A, `&exclude=f${fAch}`);
    for (const qs of [`&exclude=f${fAch},f${fAch}`, `&exclude=f${fAch}&exclude=f${fAch}`, `&exclude=f${fAch}&exclude=${fAch === 0 ? 'f0' : 'f' + fAch}`]) assert.deepEqual((await get(A, qs)).body.document, once.body.document, qs);
    assert.equal((await get(A, `&exclude=f${fAch}&exclude=${encodeURIComponent('x')}`)).status, 400);
    assert.equal((await pdf(A, { lang: 'es', enriched: true, exclude: [`f${fAch}`, `f${fAch}`] })).status, 200);
  });

  await t.test('QA2-542-02/04: excluir TODOS los logros que respaldan una palabra clave la retira del documento, de las tarjetas, del perfil y del PDF', async () => {
    const res = await get(A, `&exclude=e${e1.id}`);
    const doc = all(res);
    assert.ok(!doc.includes('Comunicación') && !doc.includes('Ordené el archivo del área'), 'la palabra clave sin respaldo no puede quedar');
    assert.ok(doc.includes('Organización'));
    assert.ok(!res.body.document.sections.find((s) => s.key === 'profile').blocks[0].text.includes('Comunicación'));
    const both = await get(A, `&exclude=e${e1.id},e${e2.id}`);
    const text0 = all(both);
    assert.ok(!text0.includes('Comunicación') && !text0.includes('Organización') && !text0.includes('Capacidades con respaldo'), 'sin ningún respaldo no hay frase de capacidades');
    assert.equal(both.body.document.sections.some((s) => s.key === 'contribution'), false);
    const pdfBody = await text((await pdf(A, { lang: 'es', enriched: true, exclude: [`e${e1.id}`, `e${e2.id}`] })).buf);
    assert.ok(!pdfBody.includes('Comunicación') && !pdfBody.includes('Capacidades con respaldo') && pdfBody.includes('Excel'));
    // selection sigue mostrando todo (con lo excluido marcado) para que la persona pueda volver a incluirlo
    assert.equal(both.body.selection.keywords.length, 2);
    // QA2-542-05: el servidor la marca; withoutBacking distingue «sin respaldo» de «la quitó la persona»
    const kw = (res, key) => res.body.selection.keywords.find((k) => k.key === key);
    assert.deepEqual([kw(res, 'kcomunicacion').excluded, kw(res, 'kcomunicacion').withoutBacking, kw(res, 'korganizacion').excluded, kw(res, 'korganizacion').withoutBacking], [true, true, false, false]);
    assert.deepEqual([kw(both, 'korganizacion').excluded, kw(both, 'korganizacion').withoutBacking], [true, true]);
    const byHand = await get(A, '&exclude=kcomunicacion');
    assert.deepEqual([kw(byHand, 'kcomunicacion').excluded, kw(byHand, 'kcomunicacion').withoutBacking], [true, false]);
    assert.deepEqual([kw(await get(A), 'kcomunicacion').excluded, kw(await get(A), 'kcomunicacion').withoutBacking], [false, false]);
  });

  await t.test('propietario: una clave ajena o vieja se ignora (no revela ni quita nada) y no abre datos de otra persona', async () => {
    const own = await get(A);
    const foreign = await get(A, `&exclude=f${bFact},e${bEv.id},kcomunicacion`.replace('kcomunicacion', 'knoexiste'));
    assert.deepEqual(foreign.body.document, own.body.document); // nada cambió
    const b = await get(B);
    assert.ok(!JSON.stringify(b.body).includes('Reduje el cierre'));
    // la clave de B aplicada por A no afecta a B ni a A; la de A aplicada por B tampoco quita lo de B
    const bx = await get(B, `&exclude=f${fAch},e${e1.id}`);
    assert.deepEqual(bx.body.document, b.body.document);
  });

  await t.test('exclude en el PDF: lo excluido no está en el archivo; excluir todo lo de la hoja es 409; formas inválidas, 400', async () => {
    const full = await text((await pdf(A, { lang: 'es', enriched: true })).buf);
    assert.ok(full.includes('Reduje el cierre') && full.includes('Coordiné el pedido'));
    const out = await pdf(A, { lang: 'es', enriched: true, exclude: [`f${fAch}`, `e${e2.id}`] });
    assert.equal(out.status, 200);
    const body = await text(out.buf);
    assert.ok(!body.includes('Reduje el cierre') && !body.includes('Coordiné el pedido') && body.includes('Ordené el archivo del área'));
    const none = await pdf(A, { lang: 'es', enriched: true, exclude: [`f${fExp}`, `f${fSkill}`, `f${fAch}`] });
    assert.deepEqual([none.status, none.body.code], [409, 'nothing_confirmed']); // D4: sin hoja de vida confirmada no hay documento
    for (const bad of ['f1', {}, ['x'], [1], [`f${fAch}`, `f${fAch}`, 'ñ']]) assert.equal((await pdf(A, { lang: 'es', enriched: true, exclude: bad })).status, 400, JSON.stringify(bad));
    assert.equal((await pdf(A, { lang: 'es', exclude: [`f${fAch}`] })).status, 400); // sin enriched
  });

  await t.test('exclude en la traducción: lo excluido NO viaja a la IA; el PDF debe llevar la misma exclusión (ids por origen); otra exclusión = source_changed', async () => {
    const before = provider.calls;
    const out = await propose(A, { exclude: [`f${fAch}`, `e${e2.id}`] });
    assert.equal(out.status, 200, JSON.stringify(out.body));
    assert.equal(provider.calls, before + 1);
    const wire = sent();
    assert.ok(!wire.includes('Reduje el cierre') && !wire.includes('Coordiné el pedido') && wire.includes('Ordené el archivo del área'));
    assert.ok(!out.body.items.some((i) => i.id === `f${fAch}` || i.id.startsWith(`e${e2.id}`)));
    const review = { sourceHash: out.body.sourceHash, sourceLang: 'es', reviewed: true, items: out.body.items.map((i) => ({ id: i.id, text: i.translation })) };
    const same = await pdf(A, { lang: 'en', enriched: true, exclude: [`f${fAch}`, `e${e2.id}`], translation: review });
    assert.equal(same.status, 200, JSON.stringify(same.body));
    const body = await text(same.buf);
    assert.ok(body.includes('EN: Ordené el archivo del área') && !body.includes('Reduje el cierre') && !body.includes('Coordiné el pedido'));
    const other = await pdf(A, { lang: 'en', enriched: true, translation: review }); // sin la exclusión: otro conjunto de textos
    assert.deepEqual([other.status, other.body.code], [409, 'source_changed']);
    // excluir una palabra clave o apagar el perfil no cambia los textos traducibles: el mismo hash sirve
    const noKey = await pdf(A, { lang: 'en', enriched: true, exclude: [`f${fAch}`, `e${e2.id}`, 'kcomunicacion'], profile: { include: false }, translation: review });
    assert.equal(noKey.status, 200, JSON.stringify(noKey.body));
    assert.equal((await propose(A, { exclude: ['x'] })).status, 400);
    assert.equal((await propose(A, { enriched: false, exclude: [`f${fAch}`] })).status, 400);
  });

  await t.test('sin sesión 401; otro rol 403; la traducción de B no ve lo de A', async () => {
    assert.equal((await http(null, 'GET', '/api/user/delivery?lang=es&enriched=1&exclude=f1')).status, 401);
    assert.equal((await http(await mkUser('professional'), 'GET', '/api/user/delivery?lang=es&enriched=1')).status, 403);
    const out = await propose(B, { exclude: [`f${bFact}`] });
    assert.deepEqual([out.status, out.body.code], [409, 'nothing_confirmed']); // B quitó lo único confirmado
  });
});

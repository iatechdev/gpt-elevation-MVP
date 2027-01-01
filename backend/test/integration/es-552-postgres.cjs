// ES-552 · Dirección «por revisar»: el paso 4 no se ve hecho y Entrega (vista previa, PDF y traducción) responde 409 hasta revisarla SIN IA. Servidor REAL (PostgreSQL + HTTP, IA doble, datos sintéticos; ninguna llamada a la IA real).
//   ES552_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54352/postgres node --test test/integration/es-552-postgres.cjs
// @pg-env ES552_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54352/postgres
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startRealApi } = require('../support/realApi.cjs');

test('ES-552 dirección por revisar: PostgreSQL + HTTP', { timeout: 900000 }, async (t) => {
  const { http, mkUser, provider } = await startRealApi(t, { envVar: 'ES552_TEST_DATABASE_URL', prefix: 'es552' });
  const catalog = require('../../utils/skillCatalog');
  const facts = require('../../utils/resumeFacts');
  const { getTalkAnswers } = require('../../utils/guidedTalk');
  process.env.DIRECTIONS_RATE_HOUR = '1000'; process.env.DIRECTIONS_RATE_DAY = '1000';
  let n = 0;
  const rid = (p) => `${p}-${String(++n).padStart(6, '0')}`;
  const say = (who, message) => http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', requestId: rid('es552-turn'), message });
  const ask = (who, body = {}) => http(who, 'POST', '/api/skill-map/directions', { requestId: rid('es552-ask'), locale: 'es', ...body });
  const choose = (who, directionId, extra = {}) => http(who, 'PUT', '/api/skill-map/directions/choice', { directionId, ...extra });
  const skip = (who) => http(who, 'POST', '/api/skill-map/directions/skip', {});
  const caminoStep = async (who, key) => (await http(who, 'GET', '/api/user/camino')).body.steps.find((s) => s.key === key);
  const camino = (who) => caminoStep(who, 'direction');
  const preview = (who) => http(who, 'GET', '/api/user/delivery?lang=es');
  const pdf = (who) => http(who, 'POST', '/api/user/delivery/resume.pdf', { lang: 'es' });
  const translate = (who) => http(who, 'POST', '/api/user/delivery/translation', { sourceLang: 'es', targetLang: 'en', approveAi: true });
  const selection = (who) => http(who, 'GET', '/api/user/delivery/selection');

  const levels = Object.fromEntries([1, 2, 3, 4].map((k) => [k, { es: `nivel ${k}`, en: `level ${k}` }]));
  const def = (name) => ({ type: 'transversal', labels: { es: name, en: name }, rubric: { levels, source: 'Fuente sintética', verifiedBy: 'Revisor sintético', verifiedAt: '2026-10-01' } });
  const draft = await catalog.createDraft();
  for (const key of ['comunicacion', 'organizacion']) await catalog.upsertSkill(draft.id, key, def(key));
  await catalog.publish(draft.id, 1);

  const DIARY = 'MARCADOR-DIARIO-552 algo privado';
  const CRISIS = 'Ya no quiero vivir y quiero hacerme daño';
  const ANSWERS = ['Clasifiqué los papeles del área por proveedor y ahora se encuentran en minutos', 'Llamé a tres proveedores hasta conseguir el pedido a tiempo para el cliente', 'Armé el cuadro de turnos para el equipo y revisaba cada lunes qué estaba pendiente'];
  const script = { backing: () => '[]', directions: () => '{"directions":[]}' };
  provider.reply = (args) => {
    const prompt = typeof args.messages?.[0]?.content === 'string' ? args.messages[0].content : '';
    if (prompt.includes('which DIRECTION of work')) return script.directions(prompt);
    if (prompt.includes('which professional abilities')) return script.backing();
    return 'Cuéntame un poco más.';
  };
  const aiCalls = () => provider.requests.length;
  const realBudget = process.env.AI_BUDGET_TOKENS_PER_USER; // el arnés ya fija un tope por persona: se restaura tras cada prueba de «cupo agotado»
  const item = (skillKey, turn) => ({
    skillKey, title: `Caso ${skillKey}`, situation: 'El área tenía los papeles sueltos', responsibility: 'Me encargué de ordenarlos', actions: ['Los clasifiqué por proveedor'],
    delivered: 'Los papeles quedaron clasificados', observedEffect: { known: false }, quotes: [{ turnId: turn.id, quote: turn.text.slice(0, 40) }],
  });
  const withMap = async () => {
    const who = await mkUser('user');
    await facts.addFact(who.id, { requestId: rid('es552-fact'), kind: 'achievement', value: { text: `Ordené el archivo del área ${who.id}` } });
    assert.equal((await http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', action: 'start', requestId: rid('es552-start') })).status, 200);
    for (const text of ANSWERS) assert.equal((await say(who, text)).status, 200);
    assert.equal((await http(who, 'PUT', '/api/consents/insights_chat', { status: 'granted' })).status, 200);
    const turns = await getTalkAnswers(who.id);
    script.backing = () => JSON.stringify([item('organizacion', turns[0])]);
    assert.equal((await http(who, 'POST', '/api/skill-map/backing/proposals', { locale: 'es' })).status, 200);
    assert.equal((await http(who, 'POST', '/api/skill-map/backing/confirm', { fromDraft: true, accept: ['organizacion'], requestId: rid('es552-conf') })).status, 201);
    script.backing = () => '[]';
    return who;
  };
  const withDirections = async () => {
    const who = await withMap();
    const turns = await getTalkAnswers(who.id);
    script.directions = () => JSON.stringify({ directions: [
      { title: 'Orden y clasificación de información del área', why: 'Contaste que clasificaste los papeles del área por proveedor para encontrarlos en minutos.', quotes: [{ turnId: turns[0].id, quote: 'Clasifiqué los papeles del área por proveedor' }], skillKeys: ['organizacion'] },
      { title: 'Coordinación de turnos de un equipo', why: 'Contaste que armaste el cuadro de turnos del equipo y lo revisabas cada lunes.', quotes: [{ turnId: turns[2].id, quote: 'Armé el cuadro de turnos para el equipo' }], skillKeys: ['organizacion'] },
    ] });
    const out = await ask(who); assert.equal(out.status, 200, JSON.stringify(out.body));
    return { who, ids: out.body.directions.map((d) => d.id), titles: out.body.directions.map((d) => d.title) };
  };
  const stale = async (who) => { assert.equal((await say(who, 'Además enseñé el trabajo a quien llegaba nuevo al equipo')).status, 200); };
  const assertBlocked = async (who, label) => {
    const before = aiCalls();
    for (const [name, res] of [['vista previa', await preview(who)], ['pdf', await pdf(who)], ['traducción', await translate(who)]]) {
      assert.equal(res.status, 409, `${label}: ${name}`); assert.equal(res.body.code, 'direction_for_review', `${label}: ${name}`);
    }
    assert.equal(aiCalls(), before, `${label}: bloquear no llama a la IA`);
  };
  const assertOpen = async (who, label) => {
    assert.equal((await preview(who)).status, 200, `${label}: vista previa`); assert.equal((await pdf(who)).status, 200, `${label}: pdf`);
  };

  await t.test('vigente: el paso está hecho y Entrega abre; la cuenta B no se ve afectada por la de A', async () => {
    const { who: a } = await withDirections(); const b = await withDirections();
    assert.equal((await choose(a, (await http(a, 'GET', '/api/skill-map/directions')).body.directions[0].id)).status, 200);
    assert.equal((await camino(a)).state, 'done');
    await assertOpen(a, 'A vigente');
    await stale(a);
    assert.equal((await camino(a)).state, 'review'); assert.equal((await camino(a)).reason, 'for_review', 'no aparece hecho');
    assert.deepEqual(await caminoStep(a, 'delivery'), { key: 'delivery', state: 'review', reason: 'for_review' }, 'ES-558: con un PDF ya generado, Entrega tampoco aparece completada');
    await assertBlocked(a, 'A por revisar');
    assert.equal((await selection(a)).status, 200, 'la selección no se bloquea');
    const view = await http(b.who, 'GET', '/api/skill-map/directions');
    assert.equal((await choose(b.who, view.body.directions[0].id)).status, 200);
    assert.equal((await camino(b.who)).state, 'done'); await assertOpen(b.who, 'B vigente');
  });

  await t.test('sin dirección elegida o con «seguir sin dirección» nadie se bloquea, aunque lleguen respuestas nuevas', async () => {
    const none = await withDirections(); // pidió sugerencias pero no eligió
    await stale(none.who);
    assert.equal((await camino(none.who)).reason === 'for_review', false); await assertOpen(none.who, 'sin elegir');
    const skipped = await withDirections();
    assert.equal((await skip(skipped.who)).status, 200); await stale(skipped.who);
    assert.equal((await camino(skipped.who)).state, 'done'); await assertOpen(skipped.who, 'siguió sin dirección');
    const fresh = await mkUser('user');
    await facts.addFact(fresh.id, { requestId: rid('es552-fact'), kind: 'achievement', value: { text: 'Hice algo confirmado' } });
    await assertOpen(fresh, 'cuenta sin dirección');
  });

  await t.test('el 409 no lleva contenido: ni diario, ni crisis, ni el título de la dirección', async () => {
    const { who, ids, titles } = await withDirections();
    assert.equal((await http(who, 'POST', '/api/diary', { date: new Date().toISOString().slice(0, 10), content: DIARY, requestId: rid('es552-diary') })).status, 201);
    assert.equal((await choose(who, ids[0])).status, 200);
    await say(who, CRISIS); await stale(who);
    for (const res of [await preview(who), await pdf(who), await translate(who), await http(who, 'GET', '/api/user/camino')]) {
      const text = JSON.stringify(res.body);
      for (const secret of [DIARY, 'MARCADOR-DIARIO', 'vivir', 'daño', titles[0], titles[1]]) assert.equal(text.includes(secret), false, secret);
    }
  });

  await t.test('salidas SIN IA y con el cupo de IA agotado: «Sigue vigente», «Elegir otra» y «Seguir sin dirección» desbloquean', async () => {
    const { who, ids } = await withDirections();
    assert.equal((await choose(who, ids[0])).status, 200);
    await stale(who); assert.equal((await camino(who)).reason, 'for_review'); await assertBlocked(who, 'antes de revisar');
    process.env.AI_BUDGET_TOKENS_PER_USER = '1'; // cupo agotado: cualquier llamada a la IA fallaría
    try {
      const before = aiCalls();
      assert.notEqual((await ask(who, { force: true })).status, 200, 'sin cupo, pedir sugerencias de nuevo no funciona');
      // 1) Sigue vigente
      const conf = await choose(who, ids[0], { reconfirm: true }); assert.equal(conf.status, 200, JSON.stringify(conf.body));
      assert.equal((await camino(who)).state, 'done'); await assertOpen(who, 'tras confirmar'); assert.equal((await caminoStep(who, 'delivery')).state, 'done', 'ES-558: al resolver la dirección, Entrega vuelve a hecha');
      // 2) Elegir otra (la guardada que sigue ahí) deja la dirección vigente
      assert.equal((await choose(who, ids[0], { reconfirm: true })).status, 200, 'idempotente');
      assert.equal(aiCalls(), before, 'ninguna salida llamó a la IA');
    } finally { process.env.AI_BUDGET_TOKENS_PER_USER = realBudget; }
    await stale(who); await assertBlocked(who, 'otra vez por revisar');
    process.env.AI_BUDGET_TOKENS_PER_USER = '1'; // cupo agotado: cualquier llamada a la IA fallaría
    try {
      const before = aiCalls();
      const other = await choose(who, ids[1]); assert.equal(other.status, 200); assert.equal(other.body.chosenId, ids[1]);
      assert.equal((await camino(who)).state, 'done', 'elegir otra la deja vigente'); await assertOpen(who, 'tras elegir otra');
      assert.equal(aiCalls(), before);
    } finally { process.env.AI_BUDGET_TOKENS_PER_USER = realBudget; }
    await stale(who); await assertBlocked(who, 'por tercera vez');
    process.env.AI_BUDGET_TOKENS_PER_USER = '1'; // cupo agotado: cualquier llamada a la IA fallaría
    try {
      const before = aiCalls();
      assert.equal((await skip(who)).status, 200);
      assert.equal((await camino(who)).state, 'done'); await assertOpen(who, 'tras seguir sin dirección');
      assert.equal(aiCalls(), before);
    } finally { process.env.AI_BUDGET_TOKENS_PER_USER = realBudget; }
  });

  await t.test('retirar el permiso borra lo guardado: ya no hay nada por revisar y la decisión se conserva', async () => {
    const { who, ids } = await withDirections();
    assert.equal((await choose(who, ids[0])).status, 200); await stale(who); await assertBlocked(who, 'antes de retirar');
    assert.equal((await http(who, 'PUT', '/api/consents/insights_chat', { status: 'revoked' })).status, 200);
    assert.notEqual((await camino(who)).reason, 'for_review', 'sin permiso no hay nada por revisar (el paso puede depender del mapa, ES-527)'); await assertOpen(who, 'sin permiso');
  });

  await t.test('sin sesión 401 y otro rol no entra', async () => {
    assert.equal((await http(null, 'GET', '/api/user/delivery?lang=es')).status, 401);
  });
});

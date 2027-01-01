// [QA-Claude-3] PR #589 (ES-539, opción B1): «Confirmar esta dirección» (PUT /api/skill-map/directions/choice con reconfirm:true) contra el servidor REAL + PostgreSQL desechable propio, IA doble (cero llamadas a Claude), datos sintéticos.
// Casos PROPIOS (distintos de es-513-postgres.cjs): qué cambia EXACTAMENTE en la fila, concurrencia, cambio de capacidades, borrado, ids hostiles, elegir otra mientras está «por revisar», A/B de filas, roles.
// Uso (node 22, worktree de QA con el PR fusionado): QA_WT=C:/Users/Usuario/tools/qa3/wt ES539Q_TEST_DATABASE_URL=postgres://elevation:elevation_local@127.0.0.1:54341/postgres node --test qa/e539-reconfirm-pg.cjs
const { test } = require('node:test'); const assert = require('node:assert/strict'); const path = require('node:path')
const WT = process.env.QA_WT || 'C:/Users/Usuario/tools/qa3/wt'; const B = path.join(WT, 'backend')
const { startRealApi } = require(path.join(B, 'test/support/realApi.cjs'))
test('ES-539 reconfirmar (QA propio): PostgreSQL + HTTP', { timeout: 900000 }, async (t) => {
  const { http, mkUser, q, provider } = await startRealApi(t, { envVar: 'ES539Q_TEST_DATABASE_URL', prefix: 'es539q' })
  const catalog = require(path.join(B, 'utils/skillCatalog')); const facts = require(path.join(B, 'utils/resumeFacts')); const { getTalkAnswers } = require(path.join(B, 'utils/guidedTalk'))
  process.env.DIRECTIONS_RATE_HOUR = '1000'; process.env.DIRECTIONS_RATE_DAY = '1000'
  let n = 0; const rid = (p) => `${p}-${String(++n).padStart(6, '0')}`
  const say = (who, message) => http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', requestId: rid('q-turn'), message })
  const consent = (who, status) => http(who, 'PUT', '/api/consents/insights_chat', { status })
  const read = (who) => http(who, 'GET', '/api/skill-map/directions')
  const ask = (who, body = {}) => http(who, 'POST', '/api/skill-map/directions', { requestId: rid('q-ask'), locale: 'es', ...body })
  const choose = (who, directionId) => http(who, 'PUT', '/api/skill-map/directions/choice', { directionId })
  const confirm = (who, directionId, extra = {}) => http(who, 'PUT', '/api/skill-map/directions/choice', { directionId, reconfirm: true, ...extra })
  const rows = (who) => q('SELECT * FROM "DirectionSuggestions" WHERE "UserId"=$1', [who.id])
  const levels = Object.fromEntries([1, 2, 3, 4].map((k) => [k, { es: `nivel ${k}`, en: `level ${k}` }]))
  const def = (name) => ({ type: 'transversal', labels: { es: name, en: name }, rubric: { levels, source: 'Fuente sintética', verifiedBy: 'Revisor sintético', verifiedAt: '2026-10-01' } })
  const draft = await catalog.createDraft(); for (const key of ['comunicacion', 'organizacion', 'liderazgo']) await catalog.upsertSkill(draft.id, key, def(key)); await catalog.publish(draft.id, 1)
  const ANSWERS = ['Clasifiqué los papeles del área por proveedor y ahora se encuentran en minutos', 'Llamé a tres proveedores hasta conseguir el pedido a tiempo para el cliente', 'Armé el cuadro de turnos para el equipo y revisaba el avance cada lunes']
  const script = { backing: () => '[]', directions: () => JSON.stringify({ directions: [] }) }
  const BOT = 'Cuéntame un poco más.'
  provider.reply = (args) => { const prompt = typeof args.messages?.[0]?.content === 'string' ? args.messages[0].content : ''; if (prompt.includes('which DIRECTION of work')) return script.directions(prompt); if (prompt.includes('which professional abilities')) return script.backing(); return BOT }
  const dirCalls = () => provider.requests.filter((r) => r.includes('which DIRECTION of work')).length
  const item = (skillKey, turn) => ({ skillKey, title: `Caso ${skillKey}`, situation: 'El área tenía los papeles sueltos', responsibility: 'Me encargué de ordenarlos', actions: ['Los clasifiqué por proveedor'], delivered: 'Los papeles quedaron clasificados', observedEffect: { known: false }, quotes: [{ turnId: turn.id, quote: turn.text.slice(0, 40) }] })
  const withMap = async () => { const who = await mkUser('user'); await facts.addFact(who.id, { requestId: rid('q-fact'), kind: 'achievement', value: { text: `Ordené el archivo del área ${who.id}` } })
    assert.equal((await http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', action: 'start', requestId: rid('q-start') })).status, 200)
    for (const text of ANSWERS) assert.equal((await say(who, text)).status, 200); assert.equal((await consent(who, 'granted')).status, 200)
    const turns = await getTalkAnswers(who.id); script.backing = () => JSON.stringify([item('organizacion', turns[0])])
    assert.equal((await http(who, 'POST', '/api/skill-map/backing/proposals', { locale: 'es' })).status, 200); assert.equal((await http(who, 'POST', '/api/skill-map/backing/confirm', { fromDraft: true, accept: ['organizacion'], requestId: rid('q-conf') })).status, 201); script.backing = () => '[]'; return who }
  const good = async (who) => { const turns = await getTalkAnswers(who.id); return { directions: [
    { title: 'Orden y clasificación de información del área', why: 'Contaste que clasificaste los papeles del área por proveedor para encontrarlos en minutos.', quotes: [{ turnId: turns[0].id, quote: 'Clasifiqué los papeles del área por proveedor' }], skillKeys: ['organizacion'] },
    { title: 'Coordinación de turnos de un equipo', why: 'Contaste que armaste el cuadro de turnos del equipo y lo revisabas cada lunes.', quotes: [{ turnId: turns[2].id, quote: 'Armé el cuadro de turnos para el equipo' }], skillKeys: ['organizacion'] } ] } }
  const setup = async () => { const who = await withMap(); script.directions = async () => JSON.stringify(await good(who)); const first = await ask(who); assert.equal(first.status, 200); return { who, ids: first.body.directions.map((d) => d.id), titles: first.body.directions.map((d) => d.title) } }

  await t.test('Q1 qué cambia EXACTAMENTE en la fila al confirmar: solo sourceHash (y updatedAt); payload, version, locale, chosenId, decidedAt, generatedAt quedan idénticos; 0 llamadas a la IA', async () => {
    const { who, ids } = await setup(); assert.equal((await choose(who, ids[0])).status, 200); assert.equal((await say(who, 'Además enseñé el trabajo a quien llegaba nuevo al equipo')).status, 200); assert.equal((await read(who)).body.state, 'for_review')
    const before = (await rows(who))[0]; const calls = dirCalls(); const res = await confirm(who, ids[0]); assert.equal(res.status, 200); const after = (await rows(who))[0]
    for (const col of Object.keys(before)) { if (['sourceHash', 'updatedAt'].includes(col)) continue; assert.deepEqual(after[col], before[col], `la columna ${col} no debe cambiar`) }
    assert.notEqual(after.sourceHash, before.sourceHash, 'sourceHash se renueva'); assert.equal(dirCalls(), calls, 'sin IA'); assert.equal((await read(who)).body.state, 'ready')
  })
  await t.test('Q2 idempotente de verdad: confirmar estando «al día» no escribe (updatedAt igual) y la respuesta es la misma', async () => {
    const { who, ids } = await setup(); await choose(who, ids[1]); const a = await confirm(who, ids[1]); const r1 = (await rows(who))[0]; await new Promise((r) => setTimeout(r, 30)); const b = await confirm(who, ids[1]); const r2 = (await rows(who))[0]
    assert.equal(a.status, 200); assert.equal(b.status, 200); assert.deepEqual(a.body, b.body); assert.equal(String(r1.updatedAt), String(r2.updatedAt), 'no hay escritura si no hay nada que renovar')
  })
  await t.test('Q3 concurrencia: 6 confirmaciones simultáneas desde «por revisar» → todas 200, un solo estado final «ready», una sola elegida', async () => {
    const { who, ids } = await setup(); await choose(who, ids[0]); await say(who, 'Además coordiné la agenda del trimestre con tres áreas distintas'); assert.equal((await read(who)).body.state, 'for_review')
    const out = await Promise.all(Array.from({ length: 6 }, () => confirm(who, ids[0]))); assert.deepEqual(out.map((o) => o.status), [200, 200, 200, 200, 200, 200]); const rs = await rows(who); assert.equal(rs.length, 1); assert.equal(rs[0].chosenId, ids[0]); assert.equal((await read(who)).body.state, 'ready')
  })
  await t.test('Q4 confirmar y volver a cambiar las respuestas: otra vez «por revisar» (la confirmación no congela el estado)', async () => {
    const { who, ids } = await setup(); await choose(who, ids[0]); await say(who, 'Un logro más: acompañé a dos personas nuevas en su primer mes'); assert.equal((await read(who)).body.state, 'for_review'); assert.equal((await confirm(who, ids[0])).status, 200); assert.equal((await read(who)).body.state, 'ready')
    await say(who, 'Y otro más: organicé el archivo compartido del área con un criterio claro'); assert.equal((await read(who)).body.state, 'for_review', 'un cambio posterior vuelve a marcarla'); assert.equal((await confirm(who, ids[0])).status, 200); assert.equal((await read(who)).body.state, 'ready')
  })
  await t.test('Q5 elegir OTRA mientras está «por revisar» (sin reconfirm): la elección cambia pero el estado SIGUE «for_review» en el servidor (el cliente decide confirmar); y reconfirm sobre la anterior ya no vale (409)', async () => {
    const { who, ids } = await setup(); await choose(who, ids[0]); await say(who, 'Otro ejemplo: preparé el informe mensual para la dirección'); assert.equal((await read(who)).body.state, 'for_review')
    const c = await choose(who, ids[1]); assert.equal(c.body.chosenId, ids[1]); assert.equal((await read(who)).body.state, 'for_review'); assert.equal((await confirm(who, ids[0])).status, 409); assert.equal((await confirm(who, ids[1])).status, 200); assert.equal((await read(who)).body.state, 'ready')
  })
  await t.test('Q6 quitar la elección y confirmar: 400 (id null no vale) o 409; sin elegida no se puede confirmar; la fila no cambia', async () => {
    const { who, ids } = await setup(); await choose(who, ids[0]); await choose(who, null); const before = (await rows(who))[0]
    assert.equal((await confirm(who, ids[0])).status, 409); assert.equal((await confirm(who, null)).status, 400); const after = (await rows(who))[0]; assert.deepEqual(after.sourceHash, before.sourceHash); assert.equal(after.chosenId, null)
  })
  await t.test('Q7 tras borrar las sugerencias (DELETE) no hay nada que confirmar (404) y nada se crea', async () => {
    const { who, ids } = await setup(); await choose(who, ids[0]); assert.equal((await http(who, 'DELETE', '/api/skill-map/directions')).status >= 200, true); const out = await confirm(who, ids[0]); assert.ok([404, 409].includes(out.status), 'respuesta ' + out.status); const rs = await rows(who); assert.ok(rs.length === 0 || rs[0].chosenId === null || rs[0].payload === null)
  })
  await t.test('Q8 ids hostiles con reconfirm: SQL, ruta, muy largo, tipos raros, objetos → 400/404, sin 500 y sin cambiar la fila', async () => {
    const { who, ids } = await setup(); await choose(who, ids[0]); const before = (await rows(who))[0]
    for (const bad of ["d-0'; DROP TABLE \"DirectionSuggestions\"; --", '../../etc/passwd', 'd-' + 'a'.repeat(5000), 123, { $ne: null }, [ids[0]], true, '', ' ', 'D-000000000000', ids[0] + ' ', '\u200B' + ids[0]]) { const r = await confirm(who, bad); assert.ok([400, 404].includes(r.status), `id ${JSON.stringify(bad).slice(0, 30)} → ${r.status}`) }
    for (const extra of [{ reconfirm: null }, { reconfirm: 0 }, { reconfirm: [true] }, { reconfirm: { a: 1 } }, { userId: 99 }, { chosenId: 'x' }]) { const r = await http(who, 'PUT', '/api/skill-map/directions/choice', { directionId: ids[0], reconfirm: true, ...extra }); assert.ok([400].includes(r.status) || (extra.reconfirm === undefined), `extra ${JSON.stringify(extra)} → ${r.status}`) }
    const after = (await rows(who))[0]; assert.equal(after.chosenId, before.chosenId); assert.equal(after.version, before.version); assert.equal((await rows(who)).length, 1)
  })
  await t.test('Q9 A/B de filas: B confirma el id de A (404/409) y la fila de A no cambia; la confirmación de A no toca la fila de B', async () => {
    const A = await setup(); const Bx = await setup(); await choose(A.who, A.ids[0]); await choose(Bx.who, Bx.ids[1]); await say(A.who, 'Un ejemplo nuevo para A: coordiné la mudanza de la oficina'); await say(Bx.who, 'Un ejemplo nuevo para B: llevé la caja chica del área')
    const aBefore = (await rows(A.who))[0], bBefore = (await rows(Bx.who))[0]; assert.ok([404, 409].includes((await confirm(Bx.who, A.ids[0])).status)); assert.equal((await rows(A.who))[0].sourceHash, aBefore.sourceHash)
    assert.equal((await confirm(A.who, A.ids[0])).status, 200); assert.equal((await rows(Bx.who))[0].sourceHash, bBefore.sourceHash, 'la fila de B queda como estaba'); assert.equal((await read(Bx.who)).body.state, 'for_review')
  })
  await t.test('Q10 sin sesión 401; sin rol de persona 403 (admin); método y cuerpo vacío no rompen (400)', async () => {
    const { ids } = await setup(); assert.equal((await confirm(null, ids[0])).status, 401); assert.equal((await confirm(await mkUser('admin'), ids[0])).status, 403); const who = await mkUser('user')
    assert.equal((await http(who, 'PUT', '/api/skill-map/directions/choice', {})).status, 400); assert.equal((await http(who, 'PUT', '/api/skill-map/directions/choice', { reconfirm: true })).status, 400)
  })
  await t.test('Q11 el cambio de ESTADO por capacidades: confirmar una capacidad nueva en el mapa pone «por revisar»; confirmar la dirección lo resuelve sin IA', async () => {
    const { who, ids } = await setup(); await choose(who, ids[0]); const turns = await getTalkAnswers(who.id); script.backing = () => JSON.stringify([item('comunicacion', turns[1])])
    assert.equal((await http(who, 'POST', '/api/skill-map/backing/proposals', { locale: 'es' })).status, 200); const c = await http(who, 'POST', '/api/skill-map/backing/confirm', { fromDraft: true, accept: ['comunicacion'], requestId: rid('q-conf2') }); assert.equal(c.status, 201); script.backing = () => '[]'
    assert.equal((await read(who)).body.state, 'for_review', 'una capacidad confirmada nueva cambia lo que la dirección usó'); const calls = dirCalls(); assert.equal((await confirm(who, ids[0])).status, 200); assert.equal(dirCalls(), calls); assert.equal((await read(who)).body.state, 'ready')
  })
})

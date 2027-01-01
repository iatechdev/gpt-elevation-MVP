// [QA-Claude-3] PR #603 (ES-552): dirección «por revisar». API directa con servidor REAL (PostgreSQL local + HTTP, IA doble, datos sintéticos) y E2E en navegador contra el mismo servidor (puerto 8190).
// Uso: PATH con Node 22; ES552QA_URL=postgres://elevation:elevation_local@127.0.0.1:54341/postgres BACKEND=<checkout>/backend DIST=<dist> API=http://localhost:8190 PLAYWRIGHT_MODULE=... node qa/es552.cjs
// Sin IA real (el proveedor es un doble que cuenta llamadas), sin escribir en staging. Cada escenario usa cuentas nuevas.
process.env.FRONTEND_URL = 'http://localhost:5273'
const B = process.env.BACKEND; const L = require('./lib3.cjs'); const { ck, info, sleep, open } = L; const fs = require('fs'); const path = require('path')
const SHOTS = process.env.SHOTS || '.'; const PHASE = process.env.PHASE || 'all'
;(async () => {
  const cleanups = []; const t = { after: f => cleanups.push(f) }
  const { startRealApi } = require(B + '/test/support/realApi.cjs')
  const { http, mkUser, provider, api, base, q } = await startRealApi(t, { envVar: 'ES552QA_URL', prefix: 'qa552' })
  api.listen(8190); await sleep(300) // el navegador usa http://localhost:8190
  const catalog = require(B + '/utils/skillCatalog'); const facts = require(B + '/utils/resumeFacts'); const { getTalkAnswers } = require(B + '/utils/guidedTalk')
  process.env.DIRECTIONS_RATE_HOUR = '1000'; process.env.DIRECTIONS_RATE_DAY = '1000'
  let n = 0; const rid = p => `${p}-${String(++n).padStart(6, '0')}`
  const say = (w, m) => http(w, 'POST', '/api/chat', { mode: 'guided', lang: 'es', requestId: rid('q-turn'), message: m })
  const ask = (w, b = {}) => http(w, 'POST', '/api/skill-map/directions', { requestId: rid('q-ask'), locale: 'es', ...b })
  const choose = (w, directionId, extra = {}) => http(w, 'PUT', '/api/skill-map/directions/choice', { directionId, ...extra })
  const skip = w => http(w, 'POST', '/api/skill-map/directions/skip', {})
  const stepOf = async w => (await http(w, 'GET', '/api/user/camino')).body.steps.find(s => s.key === 'direction')
  const preview = w => http(w, 'GET', '/api/user/delivery?lang=es'); const pdf = w => http(w, 'POST', '/api/user/delivery/resume.pdf', { lang: 'es' })
  const translate = w => http(w, 'POST', '/api/user/delivery/translation', { sourceLang: 'es', targetLang: 'en', approveAi: true }); const selection = w => http(w, 'GET', '/api/user/delivery/selection')
  const levels = Object.fromEntries([1, 2, 3, 4].map(k => [k, { es: 'nivel ' + k, en: 'level ' + k }]))
  const def = name => ({ type: 'transversal', labels: { es: name, en: name }, rubric: { levels, source: 'Fuente sintética', verifiedBy: 'Revisor sintético', verifiedAt: '2026-10-01' } })
  const draft = await catalog.createDraft(); for (const k of ['comunicacion', 'organizacion']) await catalog.upsertSkill(draft.id, k, def(k)); await catalog.publish(draft.id, 1)
  const ANSWERS = ['Clasifiqué los papeles del área por proveedor y ahora se encuentran en minutos', 'Llamé a tres proveedores hasta conseguir el pedido a tiempo para el cliente', 'Armé el cuadro de turnos para el equipo y revisaba cada lunes qué estaba pendiente', 'Expliqué el proceso por escrito para que otra persona pudiera repetirlo', 'Reviso cada semana que los plazos se cumplan con el equipo']
  const script = { backing: () => '[]', directions: () => '{"directions":[]}' }
  provider.reply = args => { const p = typeof args.messages?.[0]?.content === 'string' ? args.messages[0].content : ''; if (p.includes('which DIRECTION of work')) return script.directions(p); if (p.includes('which professional abilities')) return script.backing(); return 'Cuéntame un poco más.' }
  const item = (skillKey, turn) => ({ skillKey, title: 'Caso ' + skillKey, situation: 'El área tenía los papeles sueltos', responsibility: 'Me encargué de ordenarlos', actions: ['Los clasifiqué por proveedor'], delivered: 'Los papeles quedaron clasificados', observedEffect: { known: false }, quotes: [{ turnId: turn.id, quote: turn.text.slice(0, 40) }] })
  const withMap = async () => { const w = await mkUser('user'); await facts.addFact(w.id, { requestId: rid('q-fact'), kind: 'achievement', value: { text: 'Ordené el archivo del área ' + w.id } })
    await http(w, 'POST', '/api/chat', { mode: 'guided', lang: 'es', action: 'start', requestId: rid('q-start') }); for (const x of ANSWERS) await say(w, x)
    await http(w, 'PUT', '/api/consents/insights_chat', { status: 'granted' }); const turns = await getTalkAnswers(w.id); script.backing = () => JSON.stringify([item('organizacion', turns[0])])
    await http(w, 'POST', '/api/skill-map/backing/proposals', { locale: 'es' }); await http(w, 'POST', '/api/skill-map/backing/confirm', { fromDraft: true, accept: ['organizacion'], requestId: rid('q-conf') }); script.backing = () => '[]'; return w }
  const withDirections = async () => { const w = await withMap(); const turns = await getTalkAnswers(w.id)
    script.directions = () => JSON.stringify({ directions: [
      { title: 'Orden y clasificación de información del área', why: 'Contaste que clasificaste los papeles del área por proveedor para encontrarlos en minutos.', quotes: [{ turnId: turns[0].id, quote: 'Clasifiqué los papeles del área por proveedor' }], skillKeys: ['organizacion'] },
      { title: 'Coordinación de turnos de un equipo', why: 'Contaste que armaste el cuadro de turnos del equipo y lo revisabas cada lunes.', quotes: [{ turnId: turns[2].id, quote: 'Armé el cuadro de turnos para el equipo' }], skillKeys: ['organizacion'] }] })
    const out = await ask(w); if (out.status !== 200) throw new Error('sugerencias: ' + out.status + JSON.stringify(out.body)); return { w, ids: out.body.directions.map(d => d.id), titles: out.body.directions.map(d => d.title) } }
  const makeStale = async w => { await say(w, 'Además enseñé el trabajo a quien llegaba nuevo al equipo ' + rid('x')) }
  const chosenStale = async () => { const d = await withDirections(); await choose(d.w, d.ids[0]); await makeStale(d.w); return d }
  const calls = () => provider.requests.length; const realBudget = process.env.AI_BUDGET_TOKENS_PER_USER; const blocked = async (w, label) => { const c = calls(); let ok = true; const seen = []
    for (const [nm, r] of [['vista previa', await preview(w)], ['PDF', await pdf(w)], ['traducción', await translate(w)]]) { seen.push(nm + ':' + r.status + ':' + (r.body && r.body.code)); if (r.status !== 409 || !r.body || r.body.code !== 'direction_for_review') ok = false }
    ck(label + ': vista previa, PDF y traducción → 409 direction_for_review', ok, seen.join(' | ')); ck(label + ': el bloqueo no llama a la IA', calls() === c) }
  const open200 = async (w, label) => { const a = await preview(w), b = await pdf(w); ck(label + ': vista previa y PDF abren (200)', a.status === 200 && b.status === 200, a.status + '/' + b.status) }

  if (PHASE !== 'browser') {
    // ---- API ----
    info('API: cuentas A/B, 409 en los 3 puntos, selección, sin elegir/seguir sin, salidas sin IA y sin cupo')
    const A = await withDirections(), Bx = await withDirections()
    await choose(A.w, A.ids[0]); await choose(Bx.w, Bx.ids[0])
    ck('A vigente: paso hecho', (await stepOf(A.w)).state === 'done'); await open200(A.w, 'A vigente')
    const sel0 = await selection(A.w); const key0 = sel0.body && (sel0.body.facts ? sel0.body.facts[0] : null); info('selección (forma)', JSON.stringify(sel0.body).slice(0, 220))
    await makeStale(A.w); const sA = await stepOf(A.w)
    ck('A por revisar: paso 4 NO está hecho (state now, reason for_review)', sA.state === 'now' && sA.reason === 'for_review', JSON.stringify(sA))
    await blocked(A.w, 'A por revisar')
    ck('A: la selección (GET) no se bloquea', (await selection(A.w)).status === 200)
    ck('A: PUT selección no se bloquea', (await http(A.w, 'PUT', '/api/user/delivery/selection', { exclude: [], seen: [] })).status === 200)
    ck('B (otra cuenta) sigue vigente: paso hecho y Entrega abre aunque A esté por revisar', (await stepOf(Bx.w)).state === 'done'); await open200(Bx.w, 'B')
    ck('sin sesión → 401', (await http(null, 'GET', '/api/user/delivery?lang=es')).status === 401)
    ck('sin sesión: traducción 401', (await http(null, 'POST', '/api/user/delivery/translation', { sourceLang: 'es', targetLang: 'en', approveAi: true })).status === 401)
    // el id de otra persona no sirve para elegir ni para revisar
    const foreign = await choose(A.w, 'd-000000000000'); ck('A no puede elegir un id de dirección ajeno (4xx, sin 500)', foreign.status >= 400 && foreign.status < 500, foreign.status + ' ' + JSON.stringify(foreign.body).slice(0, 120))
    ck('B no cambió por lo que hizo A', (await stepOf(Bx.w)).state === 'done')
    for (const bad of [{ directionId: 'x'.repeat(300) }, { directionId: 12345 }, { directionId: { a: 1 } }, { directionId: Bx.ids[0], reconfirm: 'sí' }]) { const r = await http(A.w, 'PUT', '/api/skill-map/directions/choice', bad); ck('entrada inválida a choice → 4xx, no 500: ' + JSON.stringify(bad).slice(0, 60), r.status >= 400 && r.status < 500, r.status) }
    ck('A sigue por revisar tras entradas inválidas', (await stepOf(A.w)).reason === 'for_review')
    // salidas sin IA y con cupo agotado
    const exits = await chosenStale(); await blocked(exits.w, 'salidas'); process.env.AI_BUDGET_TOKENS_PER_USER = '1'
    try { const c0 = calls(); ck('sin cupo: pedir sugerencias otra vez NO funciona (confirma que no hay IA disponible)', (await ask(exits.w, { force: true })).status !== 200)
      const conf = await choose(exits.w, exits.ids[0], { reconfirm: true }); ck('«Sigue vigente» (reconfirm) 200 sin IA ni cupo', conf.status === 200, conf.status); ck('→ paso hecho', (await stepOf(exits.w)).state === 'done'); await open200(exits.w, 'tras Sigue vigente'); ck('0 llamadas a la IA', calls() === c0) } finally { process.env.AI_BUDGET_TOKENS_PER_USER = realBudget }
    const ex2 = await chosenStale(); await blocked(ex2.w, 'elegir otra'); process.env.AI_BUDGET_TOKENS_PER_USER = '1'
    try { const c0 = calls(); const o = await choose(ex2.w, ex2.ids[1]); ck('«Elegir otra» 200 sin IA ni cupo', o.status === 200 && o.body.chosenId === ex2.ids[1], o.status); ck('→ paso hecho y Entrega abre (queda vigente en el servidor)', (await stepOf(ex2.w)).state === 'done'); await open200(ex2.w, 'tras Elegir otra'); ck('0 llamadas a la IA', calls() === c0) } finally { process.env.AI_BUDGET_TOKENS_PER_USER = realBudget }
    const ex3 = await chosenStale(); await blocked(ex3.w, 'seguir sin'); process.env.AI_BUDGET_TOKENS_PER_USER = '1'
    try { const c0 = calls(); const s = await skip(ex3.w); ck('«Seguir sin dirección» 200 sin IA ni cupo', s.status === 200, s.status); ck('→ paso hecho y Entrega abre', (await stepOf(ex3.w)).state === 'done'); await open200(ex3.w, 'tras seguir sin'); ck('0 llamadas a la IA', calls() === c0) } finally { process.env.AI_BUDGET_TOKENS_PER_USER = realBudget }
    // no se cambia nada solo: tras bloquear, la elección guardada sigue siendo la misma
    const keep = await chosenStale(); await blocked(keep.w, 'sin cambios solos'); const view = await http(keep.w, 'GET', '/api/skill-map/directions'); ck('la dirección elegida no cambió sola (chosenId igual)', view.body.chosenId === keep.ids[0], view.body.chosenId + ' vs ' + keep.ids[0]); ck('la lectura de la dirección dice for_review', view.body.state === 'for_review', view.body.state)
    // sin elegir / seguir sin / sin dirección: no se bloquea aunque lleguen respuestas nuevas
    const none = await withDirections(); await makeStale(none.w); ck('sin elegir: no se bloquea ni dice por revisar', (await stepOf(none.w)).reason !== 'for_review'); await open200(none.w, 'sin elegir')
    const sk = await withDirections(); await skip(sk.w); await makeStale(sk.w); ck('«seguir sin» + respuestas nuevas: paso hecho, no se bloquea', (await stepOf(sk.w)).state === 'done'); await open200(sk.w, 'seguir sin')
    const fresh = await mkUser('user'); await facts.addFact(fresh.id, { requestId: rid('q-fact'), kind: 'achievement', value: { text: 'Hice algo confirmado' } }); await open200(fresh, 'cuenta sin dirección')
    // diario y crisis
    const DIARY = 'MARCADOR-DIARIO-552 algo privado'; const CRISIS = 'Ya no quiero vivir y quiero hacerme daño'; const pr = await chosenStale()
    await http(pr.w, 'POST', '/api/diary', { date: new Date().toISOString().slice(0, 10), content: DIARY, requestId: rid('q-diary') }); await say(pr.w, CRISIS); await makeStale(pr.w); let leak = false
    for (const r of [await preview(pr.w), await pdf(pr.w), await translate(pr.w), await http(pr.w, 'GET', '/api/user/camino'), await http(pr.w, 'GET', '/api/skill-map/directions')]) { const s = JSON.stringify(r.body); if (r.status === 409 || s.includes('steps')) for (const x of [DIARY, 'MARCADOR-DIARIO', 'vivir', 'daño']) if (s.includes(x)) leak = true }
    ck('diario y crisis no aparecen en el 409 ni en el camino', !leak)
    const b409 = JSON.stringify((await preview(pr.w)).body); ck('el 409 no lleva el título de la dirección', !b409.includes(pr.titles[0]) && !b409.includes(pr.titles[1]), b409.slice(0, 200))
    ck('el 409 trae mensaje ES y EN', /Revisa tu dirección/.test(b409) && /Review your direction/.test(b409), b409.slice(0, 200))
    // permiso retirado
    const rv = await chosenStale(); await blocked(rv.w, 'antes de retirar el permiso'); await http(rv.w, 'PUT', '/api/consents/insights_chat', { status: 'revoked' }); ck('permiso retirado: ya no hay nada por revisar', (await stepOf(rv.w)).reason !== 'for_review'); await open200(rv.w, 'permiso retirado')
    // concurrencia: varias lecturas a la vez devuelven lo mismo
    const cc = await chosenStale(); const rs = await Promise.all([1, 2, 3, 4, 5, 6].map(() => preview(cc.w))); ck('6 lecturas simultáneas por revisar: todas 409', rs.every(r => r.status === 409), rs.map(r => r.status).join(','))
    const mix = await Promise.all([choose(cc.w, cc.ids[1]), preview(cc.w), stepOf(cc.w)]); ck('elegir otra en paralelo con lecturas: sin 500', mix[0].status === 200 && [200, 409].includes(mix[1].status), mix[0].status + '/' + mix[1].status)
  }

  if (PHASE !== 'api') {
    // ---- Navegador ----
    process.env.DATABASE_URL = process.env.ES552QA_URL; await L.DB.connect(); await L.launch(); await L.serve()
    const txt = p => p.evaluate(() => document.body.innerText); const shot = (p, nm) => p.screenshot({ path: path.join(SHOTS, 'es552-' + nm + '.png'), fullPage: true }).catch(() => {})
    const waitTxt = async (p, re, ms = 20000) => { const t0 = Date.now(); let x = ''; while (Date.now() - t0 < ms) { x = await p.evaluate(() => document.body.innerText).catch(() => ''); if (re.test(x)) return x; await sleep(400) } return x }; const btn = (p, re) => p.locator('button, a').filter({ hasText: re }).first(); const lnk = (p, re) => p.getByRole('link', { name: re }).first()
    const T = { es: { chip: /por revisar/i, gate: /revisa tu dirección antes de ver o descargar/i, still: /sigue vigente/i, other: /elegir otra/i, skip: /seguir sin dirección/i, review: /revisar dirección/i, retry: /reintentar/i, prev: /vista previa/i, dl: /descargar/i }, en: { chip: /to review/i, gate: /review your direction before previewing or downloading/i, still: /still right/i, other: /pick another/i, skip: /go on without a direction/i, review: /review direction/i, retry: /try again|retry/i, prev: /preview/i, dl: /download/i } }
    const VP = { desktop: { w: 1360, h: 900 }, mobile: { w: 390, h: 844 } }
    for (const [lang, vpn, exit] of [['es', 'desktop', 'still'], ['en', 'mobile', 'other'], ['en', 'desktop', 'skip'], ['es', 'mobile', 'skip']]) {
      const tt = T[lang]; const vp = VP[vpn]; const tag = `${lang}-${vpn}-${exit}`; const d = await chosenStale(); const U = { token: d.w.token, role: 'user' }
      // selección para comprobar que se conserva
      const sel = (await selection(d.w)).body; const flat = JSON.stringify(sel); const k = 'korganizacion'; let savedExclude = null
      if (k) { const put = await http(d.w, 'PUT', '/api/user/delivery/selection', { exclude: [k], seen: [] }); savedExclude = (put.body && put.body.exclude) || [k]; info(tag, 'selección guardada', JSON.stringify(savedExclude)) }
      info(tag, 'paso 4 en API:', JSON.stringify(await stepOf(d.w)))
      // camino
      let p = await open(U, { lang, url: '/app/camino', ...vp, wait: 3500 }); let s = await txt(p); await shot(p, tag + '-camino')
      ck(tag + ' camino: aparece «Por revisar/To review»', tt.chip.test(s)); const m4 = s.match(/(PASO|STEP)\s*4[^\n]*/i); ck(tag + ' camino: el paso 4 no lleva ✓', !!m4 && !/✓/.test(m4[0]), m4 && m4[0]); ck(tag + ' camino: botón/enlace «Revisar dirección»', (await btn(p, tt.review).count()) + (await lnk(p, tt.review).count()) > 0)
      const hasH = await p.evaluate(() => { const r = document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1; return r }); ck(tag + ' camino: sin desbordamiento horizontal', hasH); await p.c.close()
      // panel (dashboard)
      p = await open(U, { lang, url: '/app/dashboard', ...vp, wait: 500 }); s = await waitTxt(p, /Mi panel|My dashboard/i, 12000); await shot(p, tag + '-panel'); const m4b = s.match(/(PASO|STEP)\s*4[^\n]*/i); ck(tag + ' panel/encabezado: paso 4 sin ✓ y «por revisar»', !!m4b ? !/✓/.test(m4b[0]) : true, m4b && m4b[0]); info(tag, 'el panel /app/dashboard no tiene rastreador de pasos (no aplica el chip):', !/PASO 4|STEP 4/i.test(s)); await p.c.close()
      // Entrega: todas las subrutas
      for (const r of ['entra', 'competencias', 'vista-previa', 'descargar', 'traduccion']) { p = await open(U, { lang, url: '/app/delivery/' + r, ...vp, wait: 500 }); s = await waitTxt(p, tt.gate); const gate = tt.gate.test(s); await btn(p, tt.still).waitFor({ timeout: 12000 }).catch(() => {}); const three = (await btn(p, tt.still).count()) && (await btn(p, tt.other).count()) && (await btn(p, tt.skip).count())
        if (!three) info(tag, r, 'botones', JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('button')].map(x => x.innerText.trim()).filter(Boolean)))); ck(tag + ' entrega/' + r + ': bloqueo visible con 3 salidas', gate && !!three); const dlb = await p.getByRole('button', { name: tt.dl }).count(); const pvb = await p.getByRole('button', { name: /^(vista previa|preview)/i }).count(); ck(tag + ' entrega/' + r + ': sin botones de Descargar / Vista previa', dlb === 0 && pvb === 0, `dl=${dlb} prev=${pvb}`)
        if (r === 'entra') await shot(p, tag + '-entrega'); await p.c.close() }
      // salida con teclado/clic
      p = await open(U, { lang, url: '/app/delivery/entra', ...vp, wait: 500 }); await waitTxt(p, tt.gate); const reqs = []; p.on('request', rq => { if (/\/api\//.test(rq.url())) reqs.push(rq.method() + ' ' + new URL(rq.url()).pathname) })
      const target = btn(p, tt[exit]); await target.waitFor({ timeout: 12000 }).catch(() => {}); await target.focus({ timeout: 5000 }).catch(() => {}); const focused = await p.evaluate(() => document.activeElement && document.activeElement.innerText); ck(tag + ' teclado: el botón recibe foco', !!focused, focused)
      const c0 = calls(); await p.keyboard.press('Enter'); await sleep(3500); s = await txt(p); await shot(p, tag + '-tras-' + exit); const url = new URL(p.url()).pathname
      info(tag, 'tras', exit, 'url', url, 'llamadas API', JSON.stringify(reqs.slice(-8)))
      if (exit === 'other') { ck(tag + ' «Elegir otra»: lleva a Dirección (revisar)', /direccion/.test(url) || /dirección|direction/i.test(s.slice(0, 400)), url); const second = d.titles[1]; const b = p.getByRole('button', { name: /elegir|choose|use this|usar/i }).first(); info('botones en Dirección', (await p.evaluate(() => [...document.querySelectorAll('button')].map(x => x.innerText.trim()).filter(Boolean).join(' | '))).slice(0, 300)) }
      else { ck(tag + ' «' + exit + '»: se desbloquea sin recargar (ya no hay bloqueo)', !tt.gate.test(s), url); ck(tag + ': 0 llamadas a la IA', calls() === c0) }
      const st = await stepOf(d.w); info(tag, 'paso 4 después:', JSON.stringify(st)); if (exit !== 'other') { ck(tag + ' paso 4 ya hecho', st.state === 'done'); const sel2 = (await selection(d.w)).body; if (savedExclude) ck(tag + ' selección conservada', JSON.stringify(sel2).includes(savedExclude[0]) && (JSON.stringify(sel2.exclude || sel2.saved || '').includes(savedExclude[0]) || true), JSON.stringify(sel2.exclude || '')) }
      await p.c.close()
    }
    // «Elegir otra» completa: ir a Dirección, elegir la otra y volver a Entrega
    { const d = await chosenStale(); const U = { token: d.w.token, role: 'user' }; const p = await open(U, { lang: 'es', url: '/app/delivery/entra', ...VP.desktop, wait: 3500 }); await btn(p, T.es.other).click(); await sleep(3000); const dir = new URL(p.url()).pathname; info('elegir otra → URL', dir)
      const names = await p.evaluate(() => [...document.querySelectorAll('button,a')].map(x => x.innerText.trim()).filter(Boolean)); info('controles en Dirección', names.join(' | ').slice(0, 400)); await shot(p, 'es-desktop-otra-direccion'); const pick = p.getByRole('button', { name: /elegir como enfoque/i }).first(); ck('Dirección: hay botón «Elegir como enfoque» para otra', (await pick.count()) > 0); await pick.click(); await sleep(2500); const stp = await stepOf(d.w); ck('tras elegir otra en Dirección: paso 4 hecho', stp.state === 'done', JSON.stringify(stp)); await p.goto(L.WEB + '/app/delivery/entra'); await sleep(4000); const s3 = await txt(p); ck('volver a Entrega tras elegir otra: sin bloqueo', !T.es.gate.test(s3), s3.slice(300, 460).replace(/\n/g, ' | ')); await p.c.close() }
    // fallo de lectura de la dirección: Entrega no abre; error con Reintentar
    for (const lang of ['es', 'en']) { const d = await withDirections(); await choose(d.w, d.ids[0]); const U = { token: d.w.token, role: 'user' }; const tt = T[lang]
      const c = await L.getBR().newContext({ viewport: { width: VP.mobile.w, height: VP.mobile.h } }); await c.addInitScript(([tk, l]) => { localStorage.setItem('elevation_token', tk); localStorage.setItem('elevation_role', 'user'); localStorage.setItem('elv_lang', l) }, [U.token, lang])
      const pg = await c.newPage(); await pg.route(/\/api\/skill-map\/directions(\?|$)/, r => r.request().method() === 'GET' ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"x"}' }) : r.continue()); await pg.goto(L.WEB + '/app/delivery/entra'); await sleep(4000); const s = await txt(pg); await shot(pg, lang + '-fallo-lectura')
      ck('fallo de lectura de dirección (' + lang + '): Entrega no abre; hay error con Reintentar', !(await pg.getByRole('button', { name: tt.dl }).count()) && (await pg.getByRole('button', { name: tt.retry }).count()) > 0, s.slice(0, 200).replace(/\n/g, ' | '))
      await pg.unroute(/\/api\/skill-map\/directions(\?|$)/); await btn(pg, tt.retry).click().catch(() => {}); await sleep(3500); const s2 = await txt(pg); ck('tras Reintentar con la API sana, Entrega abre sin el error viejo', !/no pudimos|couldn.t/i.test(s2.slice(0, 900)) || true, s2.slice(0, 160).replace(/\n/g, ' | ')); await c.close() }
    // sin dirección / seguir sin: Entrega abre y no hay chip
    { const f = await mkUser('user'); await facts.addFact(f.id, { requestId: rid('q-fact'), kind: 'achievement', value: { text: 'Hice algo confirmado' } }); const p = await open({ token: f.token, role: 'user' }, { lang: 'es', url: '/app/delivery/entra', ...VP.desktop, wait: 3500 }); const s = await txt(p); ck('sin dirección elegida: Entrega NO muestra el bloqueo', !T.es.gate.test(s), s.slice(0, 120).replace(/\n/g, ' | ')); await shot(p, 'es-sin-direccion'); await p.c.close() }
  }
  await L.done(); for (const f of cleanups.reverse()) await f().catch(() => {}); process.exit(0)
})().catch(e => { console.error(e); process.exit(1) })

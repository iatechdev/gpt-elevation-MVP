// ES-509: «Armar tu mapa» en un navegador REAL contra el SERVIDOR REAL local (Postgres desechable + server.js) con la IA DOBLADA y datos sintéticos.
// Uso (desde backend/): ES509_TEST_DATABASE_URL=postgres://...@127.0.0.1:54509/postgres OUT=<carpeta> PLAYWRIGHT_MODULE=<ruta> AXE=<axe.min.js> node ../frontend/scripts/es509-e2e.cjs
// Nada sale de la máquina: solo loopback. No toca staging ni app.elevation-ia.com.
const path = require('node:path'); const { spawn } = require('node:child_process'); const fs = require('node:fs')
const backend = path.resolve(process.cwd()); const frontend = path.resolve(backend, '..', 'frontend')
const VITE_PORT = 5574; const VITE = `http://localhost:${VITE_PORT}`
process.env.FRONTEND_URL = VITE // CORS del servidor real
const { startRealApi } = require(path.join(backend, 'test/support/realApi.cjs'))
const { chromium } = require(process.env.PLAYWRIGHT_MODULE)
const OUT = process.env.OUT; fs.mkdirSync(OUT, { recursive: true })
const afters = []; const t = { after: (fn) => afters.push(fn) }
let bad = 0; const ok = (c, m) => { console.log(c ? 'OK   ' : 'FALLA', m); if (!c) bad++ }

;(async () => {
  const { base: apiBase, http, mkUser, q, provider } = await startRealApi(t, { envVar: 'ES509_TEST_DATABASE_URL', prefix: 'es509e2e' })
  const probe = await http(null, 'GET', '/api/skill-map'); ok(probe.status === 401, 'servidor real responde (401 sin sesión)')
  const catalog = require(path.join(backend, 'utils/skillCatalog')); const facts = require(path.join(backend, 'utils/resumeFacts')); const { getTalkAnswers } = require(path.join(backend, 'utils/guidedTalk'))
  const levels = Object.fromEntries([1, 2, 3, 4].map((k) => [k, { es: `nivel ${k}`, en: `level ${k}` }]))
  const def = (name) => ({ type: 'transversal', labels: { es: name, en: name }, rubric: { levels, source: 'Fuente sintética', verifiedBy: 'Revisor sintético', verifiedAt: '2026-10-01' } })
  const draft = await catalog.createDraft(); for (const key of ['comunicacion', 'organizacion']) await catalog.upsertSkill(draft.id, key, def(key)); await catalog.publish(draft.id, 1)
  let n = 0; const rid = (p) => `${p}-${String(++n).padStart(6, '0')}`
  const mode = { v: 'ok', delayMs: 0 }
  const ANSWERS = ['Clasifiqué los papeles del área por proveedor y ahora se encuentran en minutos', 'Llamé a tres proveedores hasta conseguir el pedido a tiempo para el cliente', 'Expliqué el nuevo proceso al equipo y respondí sus dudas durante una semana']
  let turnsOf = {}
  const item = (skillKey, turn) => ({ skillKey, title: `Caso ${skillKey}`, situation: 'El área tenía los papeles sueltos', responsibility: 'Me encargué de ordenarlos', actions: ['Los clasifiqué por proveedor'], delivered: 'Los papeles quedaron clasificados', observedEffect: { known: false }, quotes: [{ turnId: turn.id, quote: turn.text.slice(0, 40) }] })
  let current = null
  provider.reply = (args) => {
    const prompt = typeof args.messages?.[0]?.content === 'string' ? args.messages[0].content : ''
    if (!prompt.includes('which professional abilities')) return 'Cuéntame un poco más.'
    if (mode.v === 'fail') throw new Error('proveedor sintético caído')
    if (mode.v === 'none') return '[]'
    const turns = turnsOf[current]; return JSON.stringify([item('organizacion', turns[0]), item('comunicacion', turns[1])])
  }
  const person = async () => {
    const who = await mkUser('user')
    await facts.addFact(who.id, { requestId: rid('e2e-fact'), kind: 'achievement', value: { text: `Ordené el archivo del área ${who.id}` } })
    await http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', action: 'start', requestId: rid('e2e-start') })
    for (const text of ANSWERS) await http(who, 'POST', '/api/chat', { mode: 'guided', lang: 'es', requestId: rid('e2e-turn'), message: text })
    turnsOf[who.id] = await getTalkAnswers(who.id); return who
  }
  // Vite con el servidor real como backend
  const vite = spawn(process.execPath, [path.join(frontend, 'node_modules/vite/bin/vite.js'), '--port', String(VITE_PORT), '--strictPort', '--host', 'localhost'], { cwd: frontend, env: { ...process.env, VITE_BACKEND_URL: apiBase }, stdio: 'ignore' })
  afters.push(() => { try { vite.kill() } catch {} })
  for (let i = 0; i < 60; i++) { try { if ((await fetch(VITE)).ok) break } catch {} await new Promise((r) => setTimeout(r, 1000)) }
  const browser = await chromium.launch(); const axe = fs.readFileSync(process.env.AXE, 'utf8')
  const open = async (who, { lang = 'es', width = 390, theme = 'light' } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme })
    await ctx.addInitScript(([tk, lg, th]) => { localStorage.setItem('elevation_token', tk); localStorage.setItem('elevation_role', 'user'); localStorage.setItem('elv_lang', lg); localStorage.setItem('elv_theme', th) }, [who.token, lang, theme])
    return { ctx, page: await ctx.newPage() }
  }
  const audit = async (page, name) => {
    await page.addScriptTag({ content: axe }); const r = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map((v) => v.id + ':' + v.nodes.length))
    const over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); const h1 = await page.locator('h1').count()
    ok(r.length === 0 && !over && h1 === 1, `${name}: axe ${r.join(',') || '0'} · desborde ${over} · h1 ${h1}`)
  }
  const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true })
  const wait = (page, sel) => page.waitForSelector(sel, { timeout: 15000 })
  const chat = async (who) => (await http(who, 'GET', '/api/consents')).body.consents.find((c) => c.purpose === 'insights_chat')?.status
  const draftN = async (who) => (await http(who, 'GET', '/api/skill-map/backing/draft')).body.proposals.length

  // 1) Flujo feliz desde «Hablar»: Ir al mapa → consentimiento → Autorizar → propuestas → Confirmar → nivel
  {
    mode.v = 'ok'
    for (const [lang, width] of [['es', 390], ['en', 390], ['es', 768], ['es', 1280]]) {
      const a = await person(); current = a.id
      const { ctx, page } = await open(a, { lang, width })
      await page.goto(`${VITE}/app/talk`); await page.getByRole('link', { name: /Ir al mapa|Go to the map/ }).click(); await page.waitForURL('**/app/skill-map/armar')
      await wait(page, '.cm-msg--info'); await page.waitForTimeout(300)
      ok((await chat(a)) !== 'granted', `${lang}/${width}: sin permiso al abrir «Armar»`)
      const calls = provider.calls; await audit(page, `consentimiento ${lang}/${width}`); await shot(page, `consentimiento-${lang}-${width}`)
      if (lang === 'es' && width === 390) {
        await page.getByRole('button', { name: 'Autorizar' }).click(); await page.waitForURL('**/app/skill-map/confirmar', { timeout: 20000 })
        ok((await chat(a)) === 'granted', 'Autorizar guardó el permiso en el servidor'); ok(provider.calls === calls + 1, 'una sola llamada a la IA'); ok((await draftN(a)) === 2, 'el servidor guardó 2 propuestas')
        await wait(page, '.bk-page'); await page.waitForTimeout(400); await audit(page, 'confirmar con propuestas'); await shot(page, 'confirmar-es-390')
        await page.getByRole('checkbox').first().check(); await page.getByRole('button', { name: /Confirmar/ }).last().click(); await page.waitForURL('**/app/skill-map', { timeout: 20000 })
        const m = (await http(a, 'GET', '/api/skill-map')).body.skills; ok(m.some((s) => s.self && s.self.level >= 1), 'tras confirmar hay nivel calculado en el servidor')
        // el borrador que sobró (lo no confirmado) sigue vigente: «Armar» lleva a confirmar sin gastar IA; sin borrador y con nivel, al mapa
        const c2 = provider.calls; await page.goto(`${VITE}/app/skill-map/armar`); await page.waitForURL('**/app/skill-map/confirmar', { timeout: 15000 }); ok(provider.calls === c2 && (await draftN(a)) === 1, 'con borrador vigente no se llama a la IA')
        await http(a, 'DELETE', '/api/skill-map/backing/draft'); await page.goto(`${VITE}/app/skill-map/armar`); await page.waitForURL(/\/app\/skill-map$/, { timeout: 15000 }); ok(provider.calls === c2, 'con nivel ya calculado y sin borrador va al mapa sin IA')
      }
      await ctx.close()
    }
  }
  // 2) «Ahora no»: el camino sigue sin IA
  {
    const b = await person(); current = b.id; const calls = provider.calls
    const { ctx, page } = await open(b); await page.goto(`${VITE}/app/skill-map/armar`); await wait(page, '.cm-msg--info')
    ok(await page.getByRole('link', { name: /El Puente/ }).getAttribute('href') === '/app/bridge', 'el texto enlaza a dónde se retira el permiso'); await page.getByRole('button', { name: 'Ahora no' }).click(); await wait(page, '.cm-msg--info'); await shot(page, 'sin-analisis-es-390'); await audit(page, 'sin análisis de IA es/390'); await page.getByRole('link', { name: 'Seguir' }).click(); await page.waitForURL(/\/app\/skill-map$/); ok(provider.calls === calls && (await chat(b)) !== 'granted' && (await draftN(b)) === 0, '«Ahora no»: sin permiso, sin borrador y sin llamadas a la IA')
    await shot(page, 'ahora-no-mapa-es-390'); await ctx.close()
  }
  // 3) Estado «cargando» (IA lenta), error con reintento sin duplicar, 0 propuestas, presupuesto
  {
    const c = await person(); current = c.id; await http(c, 'PUT', '/api/consents/insights_chat', { status: 'granted' })
    mode.v = 'fail'; const { ctx, page } = await open(c)
    await page.goto(`${VITE}/app/skill-map/armar`); await wait(page, '.cm-msg--error'); await audit(page, 'error con reintento es/390'); await shot(page, 'error-es-390')
    ok(await page.getByRole('button', { name: 'Reintentar' }).isVisible(), 'error: hay «Reintentar»'); ok((await draftN(c)) === 0, 'tras el fallo no hay borrador')
    mode.v = 'ok'; await page.getByRole('button', { name: 'Reintentar' }).click(); await page.waitForURL('**/app/skill-map/confirmar', { timeout: 20000 })
    ok((await draftN(c)) === 2, 'reintento: 2 propuestas'); await page.goto(`${VITE}/app/skill-map/armar`); await page.waitForURL('**/app/skill-map/confirmar', { timeout: 15000 })
    ok((await q('SELECT count(*)::int AS c FROM "BackingDrafts" WHERE "UserId"=$1', [c.id]))[0].c === 1, 'una sola fila de borrador tras reintentar y reabrir'); await ctx.close()
    const d = await person(); current = d.id; await http(d, 'PUT', '/api/consents/insights_chat', { status: 'granted' }); mode.v = 'none'
    const r = await open(d, { lang: 'en' }); await r.page.goto(`${VITE}/app/skill-map/armar`); await wait(r.page, '.cm-msg--info'); await audit(r.page, 'sin propuestas en/390'); await shot(r.page, 'sin-propuestas-en-390'); await r.ctx.close()
    // IA lenta: el estado «cargando» se ve y el botón no se duplica
    const e = await person(); current = e.id; await http(e, 'PUT', '/api/consents/insights_chat', { status: 'granted' }); mode.v = 'ok'
    const s = await open(e); await s.page.route('**/api/skill-map/backing/proposals', async (route) => { await new Promise((res) => setTimeout(res, 2500)); await route.continue() })
    await s.page.goto(`${VITE}/app/skill-map/armar`); await wait(s.page, '.cm-msg--loading'); await s.page.waitForTimeout(300); await audit(s.page, 'cargando es/390'); await shot(s.page, 'cargando-es-390'); await s.page.waitForURL('**/app/skill-map/confirmar', { timeout: 20000 }); await s.ctx.close()
    // 429 (presupuesto)
    const f = await person(); current = f.id; await http(f, 'PUT', '/api/consents/insights_chat', { status: 'granted' })
    const g = await open(f); await g.page.route('**/api/skill-map/backing/proposals', (route) => route.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ code: 'ai_budget_exceeded' }) }))
    await g.page.goto(`${VITE}/app/skill-map/armar`); await wait(g.page, '.cm-msg--error'); ok(!(await g.page.getByRole('button', { name: 'Reintentar' }).count()), 'presupuesto: sin reintento'); await audit(g.page, 'presupuesto es/390'); await shot(g.page, 'presupuesto-es-390'); await g.ctx.close()
  }
  // 3b) El permiso queda dado aunque proponer falle y «Reintentar» no vuelve a pedirlo
  {
    const h = await person(); current = h.id; mode.v = 'fail'; const { ctx, page } = await open(h); await page.goto(`${VITE}/app/skill-map/armar`); await wait(page, '.cm-msg--info')
    await page.getByRole('button', { name: 'Autorizar' }).click(); await wait(page, '.cm-msg--error')
    ok((await chat(h)) === 'granted' && (await draftN(h)) === 0, 'falló proponer: el permiso quedó dado y no hay borrador')
    mode.v = 'ok'; await page.getByRole('button', { name: 'Reintentar' }).click(); await page.waitForURL('**/app/skill-map/confirmar', { timeout: 20000 }); ok((await draftN(h)) === 2, 'Reintentar no volvió a pedir el permiso y propuso')
    // permiso retirado en El Puente mientras tanto → «La autorización ya no está activa»
    const k = await person(); current = k.id; await http(k, 'PUT', '/api/consents/insights_chat', { status: 'granted' }); const r2 = await open(k)
    await r2.page.route('**/api/skill-map/backing/proposals', (route) => route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ code: 'source_consent_required' }) }))
    await r2.page.goto(`${VITE}/app/skill-map/armar`); await wait(r2.page, '.cm-msg--info'); ok(await r2.page.getByText('La autorización ya no está activa').isVisible(), 'permiso retirado: aviso «ya no está activa»'); await shot(r2.page, 'autorizacion-retirada-es-390'); await r2.ctx.close(); await ctx.close()
  }
  // 4) A/B en pantalla: otra persona abre «Armar» y NO salta a confirmar con el borrador ajeno
  {
    const a2 = await person(); const b2 = await person(); current = a2.id; await http(a2, 'PUT', '/api/consents/insights_chat', { status: 'granted' }); await http(a2, 'POST', '/api/skill-map/backing/proposals', { locale: 'es' })
    ok((await draftN(a2)) === 2 && (await draftN(b2)) === 0, 'A tiene borrador, B no')
    const { ctx, page } = await open(b2); await page.goto(`${VITE}/app/skill-map/armar`); await wait(page, '.cm-msg--info'); ok(/armar$/.test(page.url()), 'B ve el consentimiento, no el borrador de A'); await ctx.close()
  }
  await browser.close(); for (const fn of afters.reverse()) await fn(); console.log(bad ? `FALLAS: ${bad}` : 'TODO OK'); process.exit(bad ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })

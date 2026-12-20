// ES-510: prueba de navegador de «Tus permisos» (/app/permisos) contra un servidor LOCAL con Postgres real y personas sintéticas.
// Uso (Node 22 + Playwright): PLAYWRIGHT_MODULE=<ruta> PLAYWRIGHT_BROWSERS_PATH=<ruta> PG_URL=postgres://… BASE_URL=http://localhost:8210 node frontend/scripts/es510-browser.cjs
// Solo acepta localhost. Las contraseñas sintéticas se generan al vuelo y nunca se imprimen. Capturas en docs/evidence/ES-510/.
const fs = require('fs'), path = require('path'), crypto = require('crypto')
const BASE = (process.env.BASE_URL || 'http://localhost:8210').replace(/\/+$/, '')
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) { console.error('RECHAZADO: solo localhost'); process.exit(2) }
const OUT = process.env.OUT || path.join(__dirname, '../../docs/evidence/ES-510'); fs.mkdirSync(OUT, { recursive: true })
const { chromium } = require(process.env.PLAYWRIGHT_MODULE)
const AXE = fs.readFileSync(process.env.AXE || 'C:/Users/Usuario/tools/playwright/node_modules/axe-core/axe.min.js', 'utf8')
const { Client } = require(process.env.PG_MODULE || path.join(__dirname, '../../backend/node_modules/pg'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const results = []
const ck = (n, ok, d = '') => { results.push({ n, ok }); console.log((ok ? 'OK    ' : 'FALLA ') + n + (d !== '' ? '  | ' + String(d).slice(0, 200) : '')) }

async function api(method, url, { token, body } = {}) {
  const r = await fetch(BASE + url, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const text = await r.text(); let json = null; try { json = JSON.parse(text) } catch { /* no JSON */ }
  return { status: r.status, json }
}
const pw = () => 'Qa!' + crypto.randomBytes(9).toString('base64url') + 'x7'
async function person(tag) {
  const email = `qa-es510-${tag}-${Date.now()}@example.test`; const password = pw()
  const body = { name: 'QA Sintetica ' + tag.toUpperCase(), email, password, acceptedTerms: true, termsVersion: 'piloto-0.2', declaredAdult: true, adultDeclarationVersion: '2026-11-v1' }
  const r = await api('POST', '/api/register', { body })
  const login = await api('POST', '/api/login', { body: { email, password } })
  const token = login.json && login.json.token
  if (!token) throw new Error('no se pudo crear la persona sintética ' + tag + ' (' + r.status + '/' + login.status + ')')
  return { tag, email, token }
}
const consents = async (p) => Object.fromEntries(((await api('GET', '/api/consents', { token: p.token })).json.consents || []).map((c) => [c.purpose, c.status]))
const put = (p, purpose, status) => api('PUT', '/api/consents/' + purpose, { token: p.token, body: { status } })
const resumes = async (p) => ((await api('GET', '/api/user/resumes', { token: p.token })).json || {}).resumes || []

async function newPage(browser, p, { lang = 'es', scheme = 'light', w = 1280, h = 900 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, bypassCSP: true, locale: lang === 'es' ? 'es-CO' : 'en-US' })
  await ctx.addInitScript(([l, t, tok]) => { try { localStorage.setItem('elv_lang', l); localStorage.setItem('elv_theme', t); localStorage.setItem('elevation_token', tok) } catch { /* sin almacenamiento */ } }, [lang, scheme, p.token])
  const page = await ctx.newPage(); page.errs = []; page.bad = []; page.calls = []
  page.on('pageerror', (e) => page.errs.push(String(e.message).slice(0, 140)))
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) page.errs.push(m.text().slice(0, 140)) })
  page.on('response', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/')) page.calls.push(`${r.request().method()} ${u.pathname} ${r.status()}`); if (r.status() >= 500) page.bad.push(`${r.status()} ${u.pathname}`) })
  return page
}
async function axe(page) { await page.addScriptTag({ content: AXE }); return page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((v) => v.id + ':' + v.nodes.length + ':' + v.impact)) }
const open = async (page) => { await page.goto(BASE + '/app/permisos', { waitUntil: 'networkidle' }); await page.waitForSelector('#pm-talk, [role=alert]', { timeout: 15000 }) }
const visible = (page) => page.evaluate(() => document.querySelector('.pv-page')?.innerText || '')

;(async () => {
  const A = await person('a'); const B = await person('b'); const browser = await chromium.launch()
  const db = new Client({ connectionString: process.env.PG_URL }); await db.connect()
  const seedResume = async (p, n = 1) => {
    const id = (await db.query('select id from "Users" where email=$1', [p.email])).rows[0].id
    for (let v = 1; v <= n; v++) await db.query('insert into "ParticipantResumes" ("UserId", version, size, sha256, data, "createdAt", "updatedAt") values ($1,$2,5,$3,$4,now(),now())', [id, v, crypto.randomBytes(32).toString('hex'), Buffer.from('%PDF-1')])
  }

  // ── 1) Matriz visual y de accesibilidad: ES/EN × claro/oscuro × 390/768/1280 × 3 estados ──
  const states = { ninguno: [false, false], hablar: [true, false], ambos: [true, true] }
  for (const [name, [talk, resume]] of Object.entries(states)) {
    await put(A, 'insights_chat', talk ? 'granted' : 'revoked'); await put(A, 'resume_ai_reading', resume ? 'granted' : 'revoked')
    if (resume && !(await resumes(A)).length) await seedResume(A)
    for (const lang of ['es', 'en']) for (const scheme of ['light', 'dark']) for (const w of [390, 768, 1280]) {
      const page = await newPage(browser, A, { lang, scheme, w, h: w === 390 ? 844 : 900 }); const label = `${name} ${lang} ${scheme} ${w}`
      await open(page); await sleep(300)
      const text = await visible(page); const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      const violations = await axe(page)
      const small = await page.evaluate(() => [...document.querySelectorAll('.pv-page button, .pv-page a')].filter((e) => e.offsetParent && (e.getBoundingClientRect().height < 44)).map((e) => e.innerText.slice(0, 30)))
      ck(`${label}: axe 0`, violations.length === 0, violations.join(' '))
      ck(`${label}: sin desborde ni errores de JS/5xx`, overflow <= 0 && !page.errs.length && !page.bad.length, `+${overflow} ${page.errs.join('|')} ${page.bad.join('|')}`)
      ck(`${label}: objetivos ≥ 44 px`, small.length === 0, small.join(','))
      ck(`${label}: textos del idioma`, lang === 'es' ? /Tus permisos/.test(text) && /Tu cuenta/i.test(text) : /Your permissions/.test(text) && /Your account/i.test(text), text.slice(0, 60))
      if (name === 'ambos' || (name !== 'ambos' && lang === 'es' && scheme === 'light' && w === 1280)) await page.screenshot({ path: path.join(OUT, `permisos-${name}-${lang}-${scheme}-${w}.png`), fullPage: true })
      await page.context().close()
    }
  }

  // ── 2) Flujo real con servidor y Postgres: autorizar, retirar «Hablar», retirar hoja (borra), A/B ──
  await put(A, 'insights_chat', 'revoked'); await put(A, 'resume_ai_reading', 'revoked'); await put(B, 'insights_chat', 'granted')
  let page = await newPage(browser, A, { lang: 'es', scheme: 'light', w: 1280 }); await open(page)
  const noBtn = await page.getByRole('button', { name: 'Autorizar', exact: true }).count()
  ck('sin permisos: «Autorizar» y «Subir mi hoja de vida»', noBtn === 1 && (await page.getByRole('link', { name: 'Subir mi hoja de vida' }).count()) === 1)
  await page.getByRole('button', { name: 'Autorizar', exact: true }).click(); await page.waitForSelector('text=Autorizaste usar lo que respondiste.')
  ck('autorizar «Hablar»: el servidor lo guardó', (await consents(A)).insights_chat === 'granted')
  ck('autorizar: aviso role=status con foco en el aviso y chip «Autorizado»', await page.evaluate(() => document.activeElement?.classList.contains('pm-notice') && !!document.querySelector('.pm-notice [role=status].pv-nt')) && /Autorizado/.test(await visible(page)))
  await page.screenshot({ path: path.join(OUT, 'flujo-1-autorizado-es.png'), fullPage: true })
  const sinCall = page.calls.filter((c) => /PUT \/api\/consents\/insights_chat 200/.test(c)).length
  ck('autorizar: un solo PUT 200 a insights_chat', sinCall === 1, page.calls.join(' ; '))
  ck('A/B: B no cambió al autorizar A (B sigue con «Hablar» autorizado)', (await consents(B)).insights_chat === 'granted' && (await consents(B)).resume_ai_reading !== 'granted')
  await page.getByRole('button', { name: 'Retirar permiso' }).click(); await page.waitForSelector('text=Retiraste el permiso. La IA ya no lee lo que respondes en «Hablar».')
  ck('retirar «Hablar»: el servidor lo retiró', (await consents(A)).insights_chat === 'revoked')
  ck('retirar «Hablar»: vuelve «Autorizar» y chip «No autorizado»', (await page.getByRole('button', { name: 'Autorizar', exact: true }).count()) === 1 && /No autorizado/.test(await visible(page)))
  await page.screenshot({ path: path.join(OUT, 'flujo-2-retirado-es.png'), fullPage: true })
  ck('flujo sin 5xx ni errores de JS', !page.bad.length && !page.errs.length, page.errs.join('|'))
  await page.context().close()

  // Hoja de vida: retirar borra las hojas (diálogo existente)
  await put(A, 'resume_ai_reading', 'granted'); await seedResume(A, 2)
  ck('hoja: hay 2 hojas antes de retirar', (await resumes(A)).length === 2)
  page = await newPage(browser, A, { lang: 'es', scheme: 'light', w: 1280 }); await open(page)
  await page.getByRole('button', { name: 'Retirar mi autorización' }).click(); await page.waitForSelector('dialog[open]')
  const dlg = await page.locator('dialog[open]').innerText()
  ck('hoja: diálogo «¿Retirar tu autorización?» con «Sí, retirar y borrar»', /¿Retirar tu autorización\?/.test(dlg) && /Sí, retirar y borrar/.test(dlg))
  await page.screenshot({ path: path.join(OUT, 'flujo-3-dialogo-hoja-es.png') })
  ck('hoja: el foco queda dentro del diálogo', await page.evaluate(() => !!document.activeElement?.closest('dialog')))
  await page.keyboard.press('Escape'); await sleep(200)
  ck('hoja: Esc cierra sin retirar', (await consents(A)).resume_ai_reading === 'granted' && (await resumes(A)).length === 2)
  await page.getByRole('button', { name: 'Retirar mi autorización' }).click(); await page.getByRole('button', { name: 'Sí, retirar y borrar' }).click()
  await page.waitForSelector('text=Retiramos tu autorización y borramos tus hojas de vida.')
  ck('hoja: el servidor retiró el permiso y borró las 2 hojas', (await consents(A)).resume_ai_reading === 'revoked' && (await resumes(A)).length === 0)
  ck('hoja: B no se afectó', (await consents(B)).insights_chat === 'granted')
  await page.screenshot({ path: path.join(OUT, 'flujo-4-hoja-retirada-es.png'), fullPage: true })
  await page.context().close()

  // A/B: la pantalla de B muestra lo de B; B no puede cambiar lo de A (el titular sale del token)
  await put(A, 'insights_chat', 'revoked')
  page = await newPage(browser, B, { lang: 'en', scheme: 'light', w: 1280 }); await open(page)
  ck('A/B: la pantalla de B muestra «Hablar» autorizado y la hoja sin permiso', (await page.getByRole('button', { name: 'Withdraw permission' }).count()) === 1 && (await page.getByRole('link', { name: 'Upload my résumé' }).count()) === 1)
  const bodies = []; page.on('request', (r) => { if (r.method() === 'PUT') bodies.push(r.postData()) })
  await page.getByRole('button', { name: 'Withdraw permission' }).click(); await page.waitForSelector('text=You withdrew the permission.')
  ck('A/B: PUT sin id de persona en el cuerpo', bodies.length === 1 && !/user|id/i.test(bodies[0]), bodies.join(' '))
  ck('A/B: retirar como B no cambia a A ni lo contrario', (await consents(B)).insights_chat === 'revoked' && (await consents(A)).insights_chat === 'revoked' && (await consents(A)).resume_ai_reading === 'revoked')
  await put(A, 'insights_chat', 'granted'); ck('A/B: autorizar A no toca a B', (await consents(B)).insights_chat === 'revoked')
  await page.context().close()

  // ── 3) Estados de error (se simulan en el navegador con rutas interceptadas) ──
  await put(A, 'insights_chat', 'granted'); await put(A, 'resume_ai_reading', 'revoked')
  // 3a) no cargó + Reintentar
  page = await newPage(browser, A, { lang: 'es', scheme: 'light', w: 390, h: 844 }); let fail = true
  await page.route('**/api/consents', (route) => (fail ? route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }) : route.continue()))
  await page.goto(BASE + '/app/permisos', { waitUntil: 'networkidle' }); await page.waitForSelector('[role=alert]')
  ck('no cargó: «No pudimos cargar tus permisos.» + Reintentar', /No pudimos cargar tus permisos\./.test(await visible(page)) && (await page.getByRole('button', { name: 'Reintentar' }).count()) === 1)
  ck('no cargó: axe 0', (await axe(page)).length === 0)
  await page.screenshot({ path: path.join(OUT, 'estado-no-cargo-es-390.png') })
  fail = false; await page.getByRole('button', { name: 'Reintentar' }).click(); await page.waitForSelector('#pm-talk')
  ck('reintentar: carga las tarjetas', (await page.locator('#pm-talk').count()) === 1)
  // 3b) error al guardar (4xx definitivo)
  await page.route('**/api/consents/insights_chat', (route) => route.fulfill({ status: 400, contentType: 'application/json', body: '{"code":"invalid"}' }))
  await page.getByRole('button', { name: 'Retirar permiso' }).click(); await page.waitForSelector('text=No pudimos guardar tu decisión. Inténtalo de nuevo.')
  ck('error al guardar: aviso role=alert y el permiso sigue autorizado', (await page.locator('[role=alert].pv-nt--err').count()) === 1 && (await consents(A)).insights_chat === 'granted')
  await page.screenshot({ path: path.join(OUT, 'estado-error-guardar-es-390.png') })
  // 3c) retiro sin confirmar: el PUT se pierde (corte) y la relectura también falla
  await page.unroute('**/api/consents/insights_chat'); await page.unroute('**/api/consents')
  await page.route('**/api/consents/insights_chat', (route) => route.abort('connectionreset'))
  await page.route('**/api/consents', (route) => route.abort('connectionreset'))
  await page.getByRole('button', { name: 'Retirar permiso' }).click(); await page.waitForSelector('text=Sin confirmar')
  const t = await visible(page)
  ck('retiro sin confirmar: «Sin confirmar» + texto + «Comprobar»', /Sin confirmar\. No pudimos confirmar si se retiró el permiso\. Puede que la IA todavía pueda leer lo que respondes en «Hablar» hasta que lo compruebes\./.test(t) && (await page.getByRole('button', { name: 'Comprobar' }).count()) === 1, t.slice(0, 200))
  await page.screenshot({ path: path.join(OUT, 'estado-sin-confirmar-es-390.png') })
  // «Comprobar» con el servidor de vuelta: el PUT nunca llegó, así que el permiso sigue autorizado → se dice que no se retiró
  await page.unroute('**/api/consents/insights_chat'); await page.unroute('**/api/consents')
  await page.getByRole('button', { name: 'Comprobar' }).click(); await sleep(800)
  ck('Comprobar: lee el estado real y no afirma un retiro que no ocurrió', (await consents(A)).insights_chat === 'granted' && !/Retiraste el permiso/.test(await visible(page)), (await visible(page)).slice(0, 160))
  await page.context().close()
  // 3d) respuesta perdida pero el servidor SÍ aplicó: la relectura lo confirma
  page = await newPage(browser, A, { lang: 'en', scheme: 'light', w: 1280 }); await open(page)
  await page.route('**/api/consents/insights_chat', async (route) => { await route.fetch(); await route.abort('connectionreset') })
  await page.getByRole('button', { name: 'Withdraw permission' }).click(); await page.waitForSelector('text=You withdrew the permission.')
  ck('respuesta perdida con retiro aplicado: se relee y se confirma', (await consents(A)).insights_chat === 'revoked')
  await page.context().close()
  // 3e) cargando (role=status + skeleton)
  await put(A, 'insights_chat', 'granted')
  page = await newPage(browser, A, { lang: 'es', scheme: 'light', w: 390, h: 844 })
  await page.route('**/api/consents', async (route) => { await sleep(1500); await route.continue() })
  await page.goto(BASE + '/app/permisos', { waitUntil: 'commit' }); await page.waitForSelector('.pm-loading', { timeout: 8000 })
  ck('cargando: «Cargando tus permisos…» con role=status y skeleton', /Cargando tus permisos…/.test(await visible(page)) && (await page.locator('[role=status].pm-loading').count()) === 1 && (await page.locator('.pm-skel').count()) === 2)
  await page.screenshot({ path: path.join(OUT, 'estado-cargando-es-390.png') })
  await page.context().close()
  // 3f) guardando: botón deshabilitado, «Guardando…», aria-busy
  page = await newPage(browser, A, { lang: 'es', scheme: 'light', w: 1280 }); await open(page)
  await page.route('**/api/consents/insights_chat', async (route) => { await sleep(1200); await route.continue() })
  await page.getByRole('button', { name: 'Retirar permiso' }).click(); await sleep(300)
  const saving = page.getByRole('button', { name: 'Guardando…' }).first()
  ck('guardando: «Guardando…» deshabilitado con aria-busy', (await saving.isDisabled()) && (await saving.getAttribute('aria-busy')) === 'true')
  await page.screenshot({ path: path.join(OUT, 'estado-guardando-es-1280.png') }); await sleep(1500)
  await page.context().close()

  // ── 4) Releer al volver a la pestaña (ES-168) ──
  await put(A, 'insights_chat', 'granted')
  page = await newPage(browser, A, { lang: 'es', scheme: 'light', w: 1280 }); await open(page)
  ck('pestaña: arranca con «Hablar» autorizado', (await page.getByRole('button', { name: 'Retirar permiso' }).count()) === 1)
  await put(A, 'insights_chat', 'revoked')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sleep(900)
  ck('pestaña: al volver relee y muestra «Autorizar»', (await page.getByRole('button', { name: 'Autorizar', exact: true }).count()) === 1)

  // ── 5) Enlaces: menú Cuenta, «Mis datos» y «Armar tu mapa» ──
  await page.goto(BASE + '/app/data', { waitUntil: 'networkidle' }); await page.waitForSelector('h1')
  const line = await page.getByRole('link', { name: 'Tus permisos' }).count()
  ck('«Mis datos»: línea con enlace «Tus permisos»', line >= 1)
  await page.screenshot({ path: path.join(OUT, 'mis-datos-linea-es.png') })
  await page.getByRole('button', { name: /Menú de usuario/ }).first().click(); await sleep(200)
  const items = await page.evaluate(() => [...document.querySelectorAll('.cg-usermenu__list a')].map((a) => a.textContent.trim() + '→' + new URL(a.href).pathname))
  const idx = (s) => items.findIndex((i) => i.includes(s))
  ck('menú Cuenta: «Mis datos» → «Tus permisos» → «Tu opinión»', idx('/app/data') >= 0 && idx('/app/permisos') === idx('/app/data') + 1 && idx('/app/feedback') === idx('/app/permisos') + 1, items.join(' | '))
  await page.screenshot({ path: path.join(OUT, 'menu-cuenta-es.png') })
  await page.context().close()
  await put(A, 'insights_chat', 'revoked')
  page = await newPage(browser, A, { lang: 'es', scheme: 'light', w: 1280 })
  // El catálogo de habilidades no está sembrado en la base local (GET /api/skill-map → 503): se responde un mapa vacío para poder ver la pantalla del permiso (no es parte de ES-510).
  await page.route('**/api/skill-map', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ catalogVersion: 1, skills: [] }) }))
  await page.goto(BASE + '/app/skill-map/armar', { waitUntil: 'networkidle' }).catch(() => {}); await page.waitForSelector('text=Armar tu mapa con lo que contaste', { timeout: 10000 }).catch(() => {})
  const armarUrl = page.url(); const where = page.getByRole('link', { name: 'Tus permisos' })
  if (await where.count()) { ck('«Armar tu mapa»: el texto «dónde retirar» dice «Tus permisos» y lleva a /app/permisos', (await where.first().getAttribute('href')) === '/app/permisos', armarUrl); await page.screenshot({ path: path.join(OUT, 'armar-enlace-es.png') }) }
  else ck('«Armar tu mapa»: enlace «Tus permisos» visible', false, armarUrl + ' ' + (await visible(page)).slice(0, 100))
  await page.context().close()

  await browser.close(); await db.end()
  fs.writeFileSync(path.join(OUT, 'resultado.json'), JSON.stringify(results, null, 1))
  const failed = results.filter((r) => !r.ok); console.log(`\n${results.length - failed.length}/${results.length} comprobaciones OK`); process.exit(failed.length ? 1 : 0)
})().catch((e) => { console.error('ERROR', e); process.exit(1) })

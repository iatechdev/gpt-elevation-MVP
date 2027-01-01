// ES-528 (PR 575) QA: «Mi plan» en v7 + contacto único. Compara build de main vs build del PR con las MISMAS respuestas simuladas (0 escrituras). LOCAL.
// Uso: BUILD=main|pr node p575-ui.cjs  (el servidor local sirve h/frontend/dist; se copia antes distmain o dist575)
process.env.BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:8574'
const L = require('./lib.cjs'); const { ck, sleep } = L; const crypto = require('crypto'); const fs = require('fs'); const OUTD = process.env.OUTD
const PLANS = [{ id: 1, slug: 'basic', name_es: 'Básico', name_en: 'Basic', description_es: 'Para empezar', description_en: 'To get started', features_es: ['Camino guiado', 'Mi mapa'], features_en: ['Guided path', 'My map'], priceCents: 0, currency: 'USD', period: 'month', isHighlighted: false, order: 1, price: '0.00' },
  { id: 2, slug: 'plus', name_es: 'Plus', name_en: 'Plus', description_es: 'Más espacio', description_en: 'More room', features_es: ['Todo lo básico', 'Más análisis'], features_en: ['All basic', 'More analyses'], priceCents: 1500, currency: 'USD', period: 'month', isHighlighted: true, order: 2, price: '15.00' },
  { id: 3, slug: 'pro', name_es: 'Pro', name_en: 'Pro', description_es: '', description_en: '', features_es: [], features_en: [], priceCents: 12000, currency: 'USD', period: 'year', isHighlighted: false, order: 3, price: '120.00' }]
const SC = { listo: { plans: [200, PLANS], me: [200, { plan: { id: 1, name_es: 'Básico', name_en: 'Basic' } }], req: [200, { request: null }] },
  pendiente: { plans: [200, PLANS], me: [200, { plan: { id: 1, name_es: 'Básico', name_en: 'Basic' } }], req: [200, { request: { id: 9, planId: 2, status: 'pending' } }] },
  sinplan: { plans: [200, []], me: [200, { plan: null }], req: [200, { request: null }] },
  error: { plans: [500, { code: 'x' }], me: [500, { code: 'x' }], req: [500, { code: 'x' }] } }
const mk = (n) => ({ name: 'Sintética ' + n, email: `qa575-${n}-${Date.now()}@example.test`, password: 'Qa!' + crypto.randomBytes(9).toString('base64url') + '9a' })
;(async () => { const b = await L.chromium.launch(); const dump = {}; const ACC = mk('unica'); { const p0 = await L.page(b, { lang: 'es' }); await L.uiRegister(p0, ACC); await p0.context().close() }
  for (const lang of ['es', 'en']) for (const scheme of ['light', 'dark']) for (const [w, h] of [[1440, 900], [320, 700]]) {
    const p = await L.page(b, { lang, w, h, scheme }); await L.uiLogin(p, ACC); if (!/\/app\//.test(p.url())) throw new Error('sin sesión: ' + p.url())
    let sc = SC.listo
    await p.route('**/api/plans', (r) => r.fulfill({ status: sc.plans[0], contentType: 'application/json', body: JSON.stringify(sc.plans[1]) }))
    await p.route('**/api/user/plan/me', (r) => r.fulfill({ status: sc.me[0], contentType: 'application/json', body: JSON.stringify(sc.me[1]) }))
    await p.route('**/api/plan-requests/me', (r) => r.fulfill({ status: sc.req[0], contentType: 'application/json', body: JSON.stringify(sc.req[1]) }))
    for (const name of Object.keys(SC)) { sc = SC[name]; const key = `${lang}-${scheme}-${w}-${name}`; await p.goto(L.BASE + '/app/plan', { waitUntil: 'networkidle' }); await sleep(900)
      const text = (await p.evaluate(() => document.querySelector('main')?.innerText || document.body.innerText)).replace(/\s+/g, ' ').trim(); dump[key] = text
      const o = await L.probe(p); const a = await L.axe(p); const btns = await p.locator('main button:visible').evaluateAll((e) => e.map((x) => `${x.innerText.trim()}|${x.disabled}`))
      dump[key + '|btns'] = btns
      ck(`[${process.env.BUILD}] ${key}: axe AA 0`, a.length === 0, a.join(' ')); ck(`[${process.env.BUILD}] ${key}: sin desborde`, o.overflow <= 0, '+' + o.overflow); ck(`[${process.env.BUILD}] ${key}: 1 h1`, o.h1 === 1, o.h1)
      if (name === 'listo' && w === 1440 && scheme === 'light' && OUTD) await p.screenshot({ path: `${OUTD}/plan-${process.env.BUILD}-${lang}.png`, fullPage: true })
      if (name === 'listo') { const fam = await p.evaluate(() => getComputedStyle(document.querySelector('h1')).fontFamily); const cg = await p.evaluate(() => document.querySelectorAll('[class*="cg-"]').length); dump[key + '|h1font'] = fam; dump[key + '|cg'] = cg } }
    // teclado: Tab llega al primer «Solicitar»
    sc = SC.listo; await p.goto(L.BASE + '/app/plan', { waitUntil: 'networkidle' }); await sleep(700); let seen = false; for (let i = 0; i < 120 && !seen; i++) { await p.keyboard.press('Tab'); seen = await p.evaluate(() => /Solicit|Request/i.test(document.activeElement?.getAttribute('aria-label') || document.activeElement?.innerText || '')) }
    ck(`[${process.env.BUILD}] ${lang}-${scheme}-${w}: teclado llega a un botón de solicitar`, seen)
    await p.context().close() }
  // contacto visible en páginas públicas (sin sesión)
  for (const lang of ['es', 'en']) { const p = await L.page(b, { lang, w: 1280, h: 900 }); for (const u of ['/privacidad', '/terminos', '/']) { await p.goto(L.BASE + u, { waitUntil: 'domcontentloaded' }); await sleep(2500); const t = (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, ' '); dump[`pub-${lang}-${u}`] = t; dump[`pub-${lang}-${u}|mail`] = [...new Set(t.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || [])] } await p.context().close() }
  fs.writeFileSync(`${process.env.DUMP}`, JSON.stringify(dump, null, 1)); const bad = L.results.filter((r) => !r.ok); console.log(`RESUMEN p575 [${process.env.BUILD}]: ${L.results.length - bad.length}/${L.results.length} OK`); bad.forEach((r) => console.log('FALLA:', r.n, '|', r.d)); await b.close() })()

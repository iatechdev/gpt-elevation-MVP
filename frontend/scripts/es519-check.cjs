// ES-519: encabezado de Entrega con un solo contador. API SIMULADA. Uso: BASE=... OUT=<carpeta> AXE=<axe.min.js> PLAYWRIGHT_MODULE=<ruta> [EXPECT=before] node scripts/es519-check.cjs
const fs = require('fs'); const { chromium } = require(process.env.PLAYWRIGHT_MODULE); const axeSource = fs.readFileSync(process.env.AXE, 'utf8')
const BASE = process.env.BASE || 'http://localhost:5299'; const before = process.env.EXPECT === 'before'
const T = { es: { eyebrow: 'Paso 5 de 5 · Entrega', part: /Parte \d de 4/, label: 'Partes de Entrega' }, en: { eyebrow: 'Step 5 of 5 · Delivery', part: /Part \d of 4/, label: 'Parts of Delivery' } }
let bad = 0, checks = 0; const ok = (c, m) => { checks++; if (!c) { bad++; console.log('FALLA', m) } }
;(async () => { const b = await chromium.launch()
  for (const lang of ['es', 'en']) for (const scheme of ['light', 'dark']) for (const w of [390, 1440]) for (const route of ['entra', 'competencias', 'vista-previa', 'descargar']) {
    const tag = `${lang}/${scheme}/${w}/${route}`; const t = T[lang]
    const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(String(e)))
    await p.addInitScript(([l, s]) => { localStorage.setItem('elevation_token', 'fx'); localStorage.setItem('elevation_role', 'user'); localStorage.setItem('elv_lang', l); localStorage.setItem('elv_theme', s) }, [lang, scheme])
    await p.route('**/api/**', r => r.fulfill({ status: 404, contentType: 'application/json', body: '{}' }))
    await p.route('**/api/session', r => r.fulfill({ json: { role: 'user', onboardingCompleted: true } }))
    await p.route('**/api/skill-map/directions', r => r.fulfill({ json: { consent: true, answers: 5, minAnswers: 3, capacities: 4, decided: true, state: 'ready', directions: [], chosenId: null } }))
    await p.goto(`${BASE}/app/delivery/${route}`); await p.waitForSelector('.dl-parts', { timeout: 30000 }); await p.waitForTimeout(500)
    const eb = (await p.locator('.cm-eyebrow').first().textContent()).trim()
    if (before) console.log(`${tag} eyebrow(antes): ${eb}`)
    else { ok(eb === t.eyebrow, `${tag} eyebrow «${eb}»`); ok(!t.part.test(await p.locator('body').innerText()), `${tag} sin «Parte n de 4»`)
      ok(await p.locator('.dl-part[aria-current="step"]').count() === 1 && await p.getByRole('list', { name: t.label }).count() === 1, `${tag} fila de partes con la actual marcada`)
      await p.evaluate(axeSource); const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] })).violations.map(x => x.id + ':' + x.nodes.length)); ok(v.length === 0, `${tag} axe ${v}`)
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${tag} sin desborde`) }
    ok(errors.length === 0, `${tag} errores ${errors}`)
    if (process.env.OUT && route === 'entra') await p.screenshot({ path: `${process.env.OUT}/entrega-${lang}-${scheme}-${w}.png` })
    await ctx.close() }
  console.log(bad ? `${bad} fallos de ${checks}` : `TODO OK (${checks} comprobaciones)`); await b.close() })()

// ES-517: «Entrega» bloqueada (sin decidir Dirección) con h1 y «Paso 5 de 5», API SIMULADA (page.route; datos sintéticos, sin servidores reales).
// Uso: BASE=http://localhost:5299 OUT=<carpeta> AXE=<axe.min.js> PLAYWRIGHT_MODULE=<ruta> [EXPECT=before|after] node scripts/es517-check.cjs
const fs = require('fs'); const { chromium } = require(process.env.PLAYWRIGHT_MODULE); const axeSource = fs.readFileSync(process.env.AXE, 'utf8')
const BASE = process.env.BASE || 'http://localhost:5299'; const OUT = process.env.OUT; const before = process.env.EXPECT === 'before'
const T = { es: { eyebrow: 'Paso 5 de 5 · Entrega', h1: 'Falta un paso para tu hoja de vida', go: 'Ir a Dirección', skip: 'Seguir sin dirección' }, en: { eyebrow: 'Step 5 of 5 · Delivery', h1: 'One step left for your résumé', go: 'Go to Direction', skip: 'Go on without a direction' } }
let bad = 0, checks = 0; const ok = (c, m) => { checks++; if (!c) { bad++; console.log('FALLA', m) } }
const state = { consent: true, answers: 5, minAnswers: 3, capacities: 4, decided: false, state: 'none', directions: [], chosenId: null }
;(async () => { const b = await chromium.launch()
  for (const lang of ['es', 'en']) for (const scheme of ['light', 'dark']) for (const w of [390, 1440]) {
    const tag = `${lang}/${scheme}/${w}`; const t = T[lang]
    const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(String(e)))
    await p.addInitScript(([l, s]) => { localStorage.setItem('elevation_token', 'fx'); localStorage.setItem('elevation_role', 'user'); localStorage.setItem('elv_lang', l); localStorage.setItem('elv_theme', s) }, [lang, scheme])
    await p.route('**/api/**', r => r.fulfill({ status: 404, contentType: 'application/json', body: '{}' }))
    await p.route('**/api/session', r => r.fulfill({ json: { role: 'user', onboardingCompleted: true } }))
    await p.route('**/api/skill-map/directions', r => r.fulfill({ json: state }))
    await p.goto(BASE + '/app/delivery'); await p.waitForSelector('.cm-msg--info', { timeout: 30000 }); await p.waitForTimeout(600)
    if (!before) {
      ok(await p.locator('h1').count() === 1 && (await p.locator('h1').innerText()).trim() === t.h1, `${tag} un solo h1 «${t.h1}»`)
      ok((await p.locator('.cm-eyebrow').textContent()).trim() === t.eyebrow, `${tag} eyebrow «${t.eyebrow}»`)
      ok(await p.getByRole('link', { name: t.go }).count() === 1 && await p.getByRole('button', { name: t.skip }).count() === 1, `${tag} acciones intactas`)
    }
    const v = await (async () => { await p.evaluate(axeSource); return p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] })).violations.map(x => x.id + ':' + x.nodes.length)) })()
    if (before) console.log(`${tag} axe(antes): ${v.join(',') || '0'}`); else ok(v.length === 0, `${tag} axe ${v}`)
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${tag} sin desborde horizontal`)
    ok(errors.length === 0, `${tag} errores de página ${errors}`)
    if (OUT) await p.screenshot({ path: `${OUT}/entrega-bloqueada-${lang}-${scheme}-${w}.png` })
    await ctx.close() }
  console.log(bad ? `${bad} fallos de ${checks}` : `TODO OK (${checks} comprobaciones)`); await b.close() })()

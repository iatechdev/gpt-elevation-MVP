// ES-503: recuento de respaldos por confirmar en el paso 3 (API simulada). Uso: BASE=... OUT=... AXE=<axe.min.js> PLAYWRIGHT_MODULE=<ruta> node scripts/es503-browser.cjs
const { chromium } = require(process.env.PLAYWRIGHT_MODULE); const axeSource = require('fs').readFileSync(process.env.AXE, 'utf8')
const steps = ['done', 'done', 'now', 'pending'].map((state, i) => ({ key: ['resume', 'talk', 'map', 'delivery'][i], state, reason: i === 3 ? 'waits_for_map' : null }))
const CASES = [['dos', 200, { proposals: [{}, {}] }, /Tienes 2 respaldos por confirmar|You have 2 backings to confirm/], ['uno', 200, { proposals: [{}] }, /Tienes 1 respaldo por confirmar|You have 1 backing to confirm/], ['vacío', 200, { proposals: [], expiresAt: null }, null], ['error500', 500, {}, null], ['forma', 200, { otra: 1 }, null]]
;(async () => { const b = await chromium.launch(); let bad = 0
  for (const [name, status, body, expect] of CASES) for (const lang of ['es', 'en']) for (const w of [390, 768, 1060, 1280]) {
    const p = await b.newPage({ viewport: { width: w, height: 900 } }); const errors = []; p.on('pageerror', e => errors.push(String(e)))
    await p.addInitScript(l => { localStorage.setItem('elevation_token', 'fx'); localStorage.setItem('elevation_role', 'user'); localStorage.setItem('elv_lang', l) }, lang)
    await p.route('**/api/session', r => r.fulfill({ json: { role: 'user', onboardingCompleted: true } }))
    await p.route('**/api/user/camino', r => r.fulfill({ json: { steps, next: 'map' } }))
    let asked = 0; await p.route('**/api/skill-map/backing/draft', r => { asked++; r.fulfill({ status, json: body }) })
    await p.goto(process.env.BASE + '/app/camino'); await p.waitForSelector('.cm-path'); await p.waitForTimeout(500)
    const text = await p.locator('.cm-pending').allInnerTexts(); const ok = expect ? text.length === 1 && expect.test(text[0]) : text.length === 0
    await p.evaluate(axeSource); const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] })).violations.map(x => x.id)); const ov = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)
    if (!ok || v.length || ov || errors.length || asked !== 1) { bad++; console.log('FALLA', name, lang, w, { text, v, ov, errors, asked }) }
    if (name === 'dos' && lang === 'es') await p.locator('.cm-page').screenshot({ path: `${process.env.OUT}/camino-recuento-${w}.png` })
    await p.close() }
  console.log(bad ? `${bad} fallos` : 'TODO OK (5 casos × ES/EN × 4 anchos)'); await b.close() })()

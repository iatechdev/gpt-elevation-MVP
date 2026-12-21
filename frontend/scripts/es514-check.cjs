// ES-514: sin desborde horizontal a 320 px por la cabecera móvil (marca + ES/EN + «Menú»). API SIMULADA. Uso: BASE=... OUT=<carpeta> AXE=<axe.min.js> PLAYWRIGHT_MODULE=<ruta> [EXPECT=before] node scripts/es514-check.cjs
const fs = require('fs'); const { chromium } = require(process.env.PLAYWRIGHT_MODULE); const axeSource = fs.readFileSync(process.env.AXE, 'utf8')
const BASE = process.env.BASE || 'http://localhost:5299'; const before = process.env.EXPECT === 'before'
const ROUTES = ['/', '/app/permisos', '/app/data', '/app/onboarding', '/app/camino', '/app/bridge', '/app/context/resumes/update']
let bad = 0, checks = 0; const ok = (c, m) => { checks++; if (!c) { bad++; console.log('FALLA', m) } }
;(async () => { const b = await chromium.launch()
  for (const lang of ['es', 'en']) for (const scheme of ['light', 'dark']) for (const w of [320, 360, 390]) for (const route of ROUTES) {
    const tag = `${lang}/${scheme}/${w}${route}`
    const ctx = await b.newContext({ viewport: { width: w, height: 800 } }); const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(String(e)))
    await p.addInitScript(([l, s]) => { localStorage.setItem('elevation_token', 'fx'); localStorage.setItem('elevation_role', 'user'); localStorage.setItem('elv_lang', l); localStorage.setItem('elv_theme', s) }, [lang, scheme])
    await p.route('**/api/**', r => r.fulfill({ status: 404, contentType: 'application/json', body: '{}' }))
    await p.route('**/api/session', r => r.fulfill({ json: { role: 'user', onboardingCompleted: true } }))
    await p.goto(BASE + route); await p.waitForSelector('.cg-menubtn, .lp', { timeout: 30000 }); await p.waitForTimeout(700)
    const m = await p.evaluate(() => { const e = document.querySelector('.cg-menubtn'); const r = e && e.getBoundingClientRect(); return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, menu: r && { right: Math.round(r.right), h: Math.round(r.height), w: Math.round(r.width) } } })
    if (before) { if (m.sw > m.cw) console.log(`${tag} desborde: ${m.sw - m.cw} px`) }
    else { ok(m.sw <= m.cw, `${tag} desborde ${m.sw - m.cw} px`); if (m.menu) ok(m.menu.right <= m.cw && m.menu.h >= 44 && m.menu.w >= 44, `${tag} botón Menú ${JSON.stringify(m.menu)}`)
      await p.evaluate(axeSource); const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] })).violations.map(x => x.id + ':' + x.nodes.length)); ok(v.filter(x => !/^(region|landmark|page-has-heading-one)/.test(x)).length === 0, `${tag} axe ${v}`) }
    ok(errors.length === 0, `${tag} errores ${errors}`)
    if (process.env.OUT && w === 320 && route === '/app/permisos') await p.screenshot({ path: `${process.env.OUT}/cabecera-${lang}-${scheme}-320.png`, clip: { x: 0, y: 0, width: 320, height: 160 } })
    await ctx.close() }
  console.log(bad ? `${bad} fallos de ${checks}` : `TODO OK (${checks} comprobaciones)`); await b.close() })()

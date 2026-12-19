// ES-495 (QA F1): CLS de «Tu mapa» a 390 px con CPU x4 y la API simulada con retardo. Uso: BASE=... PLAYWRIGHT_MODULE=<ruta> node scripts/es495-cls.cjs
const { chromium } = require(process.env.PLAYWRIGHT_MODULE)
const names = ['Organización', 'Comunicación', 'Trabajo en equipo', 'Atención a personas', 'Resolución de problemas', 'Hojas de cálculo', 'Planificación'], lv = [4, 3, 2, 3, 1, null, null]
const rb = { levels: { 1: { es: 'a' }, 2: { es: 'b' }, 3: { es: 'c' }, 4: { es: 'd' } }, source: 's', verifiedAt: '2026-01-01T00:00:00Z' }
;(async () => { const b = await chromium.launch(); const out = []
  for (let i = 0; i < 5; i++) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage()
    const cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    await p.addInitScript(() => { localStorage.setItem('elevation_token', 'fx'); localStorage.setItem('elevation_role', 'user'); localStorage.setItem('elv_lang', 'es')
      window.__cls = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value }).observe({ type: 'layout-shift', buffered: true }) })
    await p.route('**/api/session', r => r.fulfill({ json: { role: 'user', onboardingCompleted: true } }))
    await p.route('**/api/user/camino', async r => { await new Promise(x => setTimeout(x, 250)); r.fulfill({ json: { steps: [{ key: 'resume', state: 'done', reason: null }, { key: 'talk', state: 'done', reason: null }, { key: 'map', state: 'now', reason: null }, { key: 'delivery', state: 'pending', reason: 'waits_for_map' }], next: 'map' } }) })
    await p.route('**/api/skill-map', async r => { await new Promise(x => setTimeout(x, 500)); r.fulfill({ json: { catalogVersion: 1, skills: names.map((es, k) => ({ skillKey: 'k' + k, type: 'transversal', labels: { es, en: es }, rubric: rb, state: 'initial', review: null, self: lv[k] ? { level: lv[k], state: 'initial', stale: false, catalogOutdated: false, confidence: 'low', confidenceReason: { es: 'x' }, evidenceCount: 2, authoring: 'person', rationale: null, needsReview: false } : null })) } }) })
    await p.goto(process.env.BASE + '/app/skill-map'); await p.waitForSelector('.ms-rdw'); await p.waitForTimeout(1500)
    out.push(+(await p.evaluate(() => window.__cls)).toFixed(3)); await ctx.close() }
  out.sort((a, c) => a - c); console.log('CLS n=5', out.join(' '), 'mediana', out[2], out[2] <= 0.1 ? 'OK (<=0,1)' : 'SUPERA 0,1'); await b.close() })()

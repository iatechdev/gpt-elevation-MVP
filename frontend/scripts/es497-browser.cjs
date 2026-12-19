// ES-497: «Tu mapa» cableado al servidor de respaldos, API simulada (datos ficticios). Uso: BASE=... OUT=... AXE=<axe.min.js> PLAYWRIGHT_MODULE=<ruta> node scripts/es497-browser.cjs
const { chromium } = require(process.env.PLAYWRIGHT_MODULE)
const axeSource = require('fs').readFileSync(process.env.AXE, 'utf8')
const names = ['Organización', 'Comunicación', 'Trabajo en equipo', 'Atención a personas', 'Resolución de problemas', 'Hojas de cálculo', 'Planificación']
const lv = [4, 3, 2, 3, 1, null, null], bc = [3, 2, 1, 3, 1, 0, 0], ceil = [4, 3, 2, 3, 1, 0, 0]
const rb = { levels: { 1: { es: 'a' }, 2: { es: 'b' }, 3: { es: 'c' }, 4: { es: 'd' } }, source: 's', verifiedAt: '2026-01-01T00:00:00Z' }
const mapBody = () => ({ catalogVersion: 1, skills: names.map((es, i) => ({ skillKey: 'k' + i, type: 'transversal', labels: { es, en: es }, rubric: rb, state: 'initial', review: null,
  self: lv[i] ? { level: lv[i], state: 'initial', stale: false, catalogOutdated: false, confidence: 'low', confidenceReason: { es: 'x' }, evidenceCount: bc[i], authoring: 'person', rationale: null, needsReview: false } : null,
  backingCount: bc[i], levelCeiling: ceil[i], leadsDeclared: i === 0 })) })
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FALLA', m) } else console.log('ok', m) }
;(async () => { const b = await chromium.launch()
  for (const w of [390, 768, 1280]) for (const lang of ['es', 'en']) {
    const p = await b.newPage({ viewport: { width: w, height: 900 } }); const calls = []
    await p.addInitScript(l => { localStorage.setItem('elevation_token', 'fx'); localStorage.setItem('elevation_role', 'user'); localStorage.setItem('elv_lang', l) }, lang)
    await p.route('**/api/session', r => r.fulfill({ json: { role: 'user', onboardingCompleted: true } }))
    await p.route('**/api/user/camino', r => r.fulfill({ json: { steps: [{ key: 'resume', state: 'done', reason: null }, { key: 'talk', state: 'done', reason: null }, { key: 'map', state: 'now', reason: null }, { key: 'delivery', state: 'pending', reason: 'waits_for_map' }], next: 'map' } }))
    await p.route('**/api/skill-map', r => r.fulfill({ json: mapBody() }))
    await p.route('**/api/skill-map/backing/draft', r => { calls.push('draft'); r.fulfill({ json: { proposals: [{ skillKey: 'k5', label: { es: 'x' }, sentence: 's', quote: null }, { skillKey: 'k6', label: { es: 'y' }, sentence: 't', quote: 'q' }], expiresAt: '2026-12-26T00:00:00Z' } }) })
    await p.route('**/api/skill-map/skills/*/backings', r => { calls.push(r.request().url().split('/skills/')[1]); r.fulfill({ json: { skillKey: 'k3', level: 3, ceiling: { max: 3, distinct: 3 }, leadsDeclared: false, backings: [] } }) })
    await p.goto(process.env.BASE + '/app/skill-map'); await p.waitForSelector('.ms-rdw')
    await p.waitForSelector('.cm-msg--info'); const notice = await p.locator('.cm-msg--info').first().innerText()
    ok(/2/.test(notice) && /respaldo|backing/i.test(notice), `${w} ${lang}: aviso de 2 por confirmar («${notice.split('\n')[0]}»)`)
    ok(!calls.some(c => c.includes('backings')), `${w} ${lang}: sin pedir respaldos antes de elegir`)
    await p.locator('.ms-rdw .ms-ax').nth(3).click(); await p.waitForTimeout(600)
    const detail = await p.locator('#ms-detail').locator('xpath=..').innerText()
    ok(/3 (respaldos distintos|different backings)/.test(detail), `${w} ${lang}: detalle «falta declarar» en capacidad 4`)
    ok(calls.filter(c => c.startsWith('k3')).length === 1, `${w} ${lang}: una sola petición de respaldos`)
    await p.locator('.ms-rdw .ms-ax').nth(0).click(); await p.waitForTimeout(300)
    ok(!/(falta que digas|you also need to say)/.test(await p.locator('#ms-detail').locator('xpath=..').innerText()), `${w} ${lang}: capacidad 1 (ya declaró) sin aviso`)
    ok(!calls.some(c => c.startsWith('k0')), `${w} ${lang}: no pide respaldos de capacidad ya declarada`)
    await p.evaluate(axeSource); const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] })).violations.map(x => x.id))
    ok(v.length === 0 && !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), `${w} ${lang}: axe ${JSON.stringify(v)} y sin desborde`)
    if (lang === 'es') { await p.locator('.ms-rdw .ms-ax').nth(3).click(); await p.waitForTimeout(400); await p.screenshot({ path: `${process.env.OUT}/cableado-${w}.png`, fullPage: true }) }
    await p.close() }
  // fallos del servidor: sin aviso, sin romper
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } })
  await p.addInitScript(() => { localStorage.setItem('elevation_token', 'fx'); localStorage.setItem('elevation_role', 'user'); localStorage.setItem('elv_lang', 'es') })
  await p.route('**/api/session', r => r.fulfill({ json: { role: 'user', onboardingCompleted: true } }))
  await p.route('**/api/user/camino', r => r.fulfill({ json: { steps: [{ key: 'resume', state: 'done', reason: null }, { key: 'talk', state: 'done', reason: null }, { key: 'map', state: 'now', reason: null }, { key: 'delivery', state: 'pending', reason: 'waits_for_map' }], next: 'map' } }))
  await p.route('**/api/skill-map', r => r.fulfill({ json: mapBody() }))
  await p.route('**/api/skill-map/backing/draft', r => r.fulfill({ status: 500, json: { error: 'x' } }))
  await p.route('**/api/skill-map/skills/*/backings', r => r.fulfill({ status: 500, json: { error: 'x' } }))
  const errors = []; p.on('pageerror', e => errors.push(String(e)))
  await p.goto(process.env.BASE + '/app/skill-map'); await p.waitForSelector('.ms-rdw'); await p.locator('.ms-rdw .ms-ax').nth(3).click(); await p.waitForTimeout(600)
  ok(!(await p.locator('.cm-msg--info').allInnerTexts()).some(t => /por confirmar/.test(t)), 'borrador con error 500: sin aviso inventado')
  ok(!/falta que digas/.test(await p.locator('#ms-detail').locator('xpath=..').innerText()), 'respaldos con error 500: sin «falta declarar»')
  ok(errors.length === 0, 'sin errores de página')
  console.log(bad ? `${bad} fallos` : 'TODO OK'); await b.close() })()

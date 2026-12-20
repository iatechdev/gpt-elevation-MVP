// ES-495: prueba en navegador real de «Tu mapa» con la API SIMULADA (page.route; datos inventados, ninguna llamada a Claude ni a servidores reales).
// Uso: BASE=http://localhost:5173 PLAYWRIGHT_MODULE=<ruta> PLAYWRIGHT_BROWSERS_PATH=<ruta> AXE=<ruta de axe.min.js> node scripts/es495-browser.cjs
const fs = require('fs')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE)
const BASE = process.env.BASE || 'http://localhost:5173'
const axeSource = fs.readFileSync(process.env.AXE, 'utf8')
const names = [['Organización', 'Organization'], ['Comunicación', 'Communication'], ['Trabajo en equipo', 'Teamwork'], ['Atención a personas', 'Dealing with people'], ['Resolución de problemas', 'Problem solving'], ['Hojas de cálculo', 'Spreadsheets'], ['Planificación', 'Planning']]
const track = (level, n) => level === null ? null : { level, state: 'initial', stale: false, catalogOutdated: false, confidence: 'low', confidenceReason: { es: 'x' }, evidenceCount: n, authoring: 'person', rationale: null, needsReview: false }
const rubric = { levels: { 1: { es: 'a' }, 2: { es: 'b' }, 3: { es: 'c' }, 4: { es: 'd' } }, source: 's', verifiedAt: '2026-01-01T00:00:00Z' }
const build = (levels, counts, list = names) => ({ catalogVersion: 1, skills: list.map(([es, en], i) => ({ skillKey: 'k' + i, type: 'transversal', labels: { es, en }, rubric, self: track(levels[i], counts[i]), review: null, state: levels[i] ? 'initial' : 'no_evidence' })) })
const many = Array.from({ length: 24 }, (_, i) => [`Capacidad número ${i + 1} con un nombre largo`, `Ability number ${i + 1} with a long name`])
const FX = {
  ok: () => [200, build([4, 3, 2, 3, 1, null, null], [3, 2, 1, 3, 1, 0, 0])],
  empty: () => [200, build(Array(7).fill(null), Array(7).fill(0))],
  one: () => [200, build([2], [1], [names[0]])],
  many: () => [200, build(many.map((_, i) => (i % 5 === 4 ? null : (i % 4) + 1)), many.map(() => 1), many)],
  catalog: () => [200, { catalogVersion: 1, skills: [] }],
  err: () => [500, { code: 'x' }], expired: () => [401, {}], forbidden: () => [403, {}], hostile: () => [200, build([3, null], [2, 0], [['<img src=x onerror=window.__xss=1>', '<b>x</b>'], ['مرحبا ' + 'ñ'.repeat(300), 'y']])],
}
const results = []; const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`) }
async function open(browser, variant, { w = 1280, lang = 'es', theme = 'light', reduced = false, delay = 0 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, colorScheme: theme, reducedMotion: reduced ? 'reduce' : 'no-preference' })
  const page = await ctx.newPage(); const errors = []
  page.on('pageerror', e => errors.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()) })
  await page.addInitScript(([l, t]) => { localStorage.setItem('elevation_token', 'fx'); localStorage.setItem('elevation_role', 'user'); localStorage.setItem('elv_lang', l); localStorage.setItem('elv_theme', t) }, [lang, theme])
  await page.route('**/api/session', r => r.fulfill({ json: { role: 'user', onboardingCompleted: true } }))
  await page.route('**/api/user/camino', r => r.fulfill({ json: { steps: [{ key: 'resume', state: 'done', reason: null }, { key: 'talk', state: 'done', reason: null }, { key: 'map', state: 'now', reason: null }, { key: 'delivery', state: 'pending', reason: 'waits_for_map' }], next: 'map' } }))
  let calls = 0
  await page.route('**/api/skill-map', async r => { calls++; if (delay) await new Promise(res => setTimeout(res, delay)); const [status, json] = FX[variant](); r.fulfill({ status, json }) })
  await page.goto(`${BASE}/app/skill-map`)
  return { page, ctx, errors, calls: () => calls }
}
const axe = async page => { await page.evaluate(axeSource); return page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] })).violations.map(v => `${v.id}[${v.impact}] x${v.nodes.length}`)) }
;(async () => {
  const browser = await chromium.launch()
  // 1) axe en estados × idiomas × temas × anchos
  for (const variant of ['ok', 'empty', 'one', 'many', 'catalog', 'err', 'expired', 'forbidden', 'hostile']) for (const lang of ['es', 'en']) for (const theme of ['light', 'dark']) for (const w of [390, 768, 1280]) {
    const { page, ctx, errors } = await open(browser, variant, { w, lang, theme })
    await page.waitForSelector('.ms-page:not([data-state="loading"])', { timeout: 60000 }); await page.waitForTimeout(250)
    const v = (await axe(page)).filter(x => !/^(region|landmark-)/.test(x) || false)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
    check(`axe ${variant}/${lang}/${theme}/${w}`, v.length === 0 && !overflow && errors.length === 0, [...v, overflow ? 'desborde horizontal' : '', ...errors].filter(Boolean).join('; '))
    await ctx.close()
  }
  // 2) teclado: conmutador, marcadores, detalle
  { const { page, ctx } = await open(browser, 'ok'); await page.waitForSelector('[role=radiogroup]')
    const radar = page.locator('[role=radio][data-view=radar]'), relief = page.locator('[role=radio][data-view=relief]')
    await radar.focus(); await page.keyboard.press('ArrowRight')
    check('flecha derecha selecciona Relieve y mueve el foco', (await relief.getAttribute('aria-checked')) === 'true' && (await page.evaluate(() => document.activeElement.dataset.view)) === 'relief' && (await radar.getAttribute('tabindex')) === '-1')
    await page.keyboard.press('ArrowLeft'); check('flecha izquierda vuelve a Radar', (await radar.getAttribute('aria-checked')) === 'true')
    await page.keyboard.press('End'); check('Fin va a Relieve', (await relief.getAttribute('aria-checked')) === 'true'); await page.keyboard.press('Home'); check('Inicio va a Radar', (await radar.getAttribute('aria-checked')) === 'true')
    await page.keyboard.press('Tab'); check('Tab sale del conmutador al primer marcador', (await page.evaluate(() => document.activeElement.dataset.k)) === 'k0')
    for (let i = 0; i < 3; i++) await page.keyboard.press('Tab'); check('Tab recorre 1…N en orden', (await page.evaluate(() => document.activeElement.dataset.k)) === 'k3')
    await page.keyboard.press('Enter'); await page.waitForTimeout(100)
    check('Enter selecciona y el detalle lo anuncia', (await page.locator('[data-k=k3]').getAttribute('aria-pressed')) === 'true' && /Atención a personas/.test(await page.locator('#ms-detail + div').innerText()))
    check('marcadores de al menos 44 px', (await page.locator('.ms-ax').evaluateAll(els => els.every(e => e.getBoundingClientRect().width >= 44 && e.getBoundingClientRect().height >= 44))))
    check('el SVG es invisible para lectores', (await page.locator('svg[aria-hidden=true]').count()) >= 1 && (await page.locator('.ms-rdw svg:not([aria-hidden=true])').count()) === 0)
    check('nombres accesibles únicos «Ver respaldos de …»', await page.locator('.ms-sk__go a').evaluateAll(a => new Set(a.map(x => x.getAttribute('aria-label'))).size === a.length && a.every(x => /^(Ver respaldos de|Contar una experiencia de) /.test(x.getAttribute('aria-label')))))
    check('«Ver respaldos» apunta a la ruta acordada y «Contar una experiencia» a Hablar', (await page.locator('.ms-sk__go a').first().getAttribute('href')) === '/app/skill-map/respaldos/k0' && (await page.locator('.ms-sk__go a').last().getAttribute('href')) === '/app/talk')
    check('«Seguir a Entrega» lleva a /app/delivery', (await page.locator('.ms-bottom a.cm-btn--p').getAttribute('href')) === '/app/delivery')
    check('sin sección de puntos fuertes ni de mejora', !/puntos fuertes|punto a mejorar/i.test(await page.locator('main').innerText()))
    await ctx.close() }
  // 3) relieve + sin evidencia: sin punto ni cero
  { const { page, ctx } = await open(browser, 'empty'); await page.waitForSelector('.ms-rdw')
    check('vacío: ningún punto en el radar y mensaje «No es cero»', (await page.locator('.ms-rdot').count()) === 0 && /No es cero/.test(await page.locator('.ms-vkey').innerText()) && /Aún no hay evidencia confirmada/.test(await page.locator('main').innerText()))
    check('vacío: no aparece «0» como nivel ni porcentaje', !/Nivel 0|0 de 4|%/.test(await page.locator('.ms-page').innerText())); await ctx.close() }
  // 4) estados: cargando, error con reintento, sesión vencida
  { const { page, ctx } = await open(browser, 'ok', { delay: 1500 }); await page.waitForSelector('.cm-msg--loading')
    check('cargando: mensaje con aria-busy y sin «vacío»', (await page.locator('.cm-msg--loading').getAttribute('aria-busy')) === 'true' && !/Aún no hay evidencia/.test(await page.locator('main').innerText())); await ctx.close() }
  { const { page, ctx, calls } = await open(browser, 'err'); await page.waitForSelector('[role=alert]')
    check('error: role=alert, foco en el aviso y botón «Intentar de nuevo»', (await page.evaluate(() => document.activeElement.classList.contains('ms-focus'))) && (await page.getByRole('button', { name: 'Intentar de nuevo' }).count()) === 1)
    await page.getByRole('button', { name: 'Intentar de nuevo' }).click(); await page.waitForTimeout(300); check('reintentar vuelve a pedir el mapa (una petición más)', calls() === 2); await ctx.close() }
  { const { page, ctx } = await open(browser, 'expired'); await page.waitForSelector('[role=alert]'); check('sesión vencida: ofrece iniciar sesión', (await page.getByRole('link', { name: 'Iniciar sesión' }).count()) === 1 || (await page.locator('main').innerText()).includes('sesión')); await ctx.close() }
  // 5) datos hostiles como texto; 24 capacidades; una sola petición; reduced-motion
  { const { page, ctx, calls } = await open(browser, 'hostile'); await page.waitForSelector('.ms-rdw')
    check('datos hostiles se muestran como texto y no se ejecutan', !(await page.evaluate(() => window.__xss)) && (await page.locator('main img').count()) === 0 && (await page.locator('.ms-sk b').first().innerText()).includes('<img'))
    check('una sola petición al abrir', calls() === 1); await ctx.close() }
  { const { page, ctx } = await open(browser, 'many'); await page.waitForSelector('.ms-rdw'); check('24 capacidades: solo números en el dibujo, la lista lleva los nombres', (await page.locator('.ms-ax .ms-nm').count()) === 0 && (await page.locator('.ms-sk').count()) === 24); await ctx.close() }
  { const { page, ctx } = await open(browser, 'ok', { reduced: true }); await page.waitForSelector('.ms-rdw')
    check('reduced-motion: sin animaciones ni transiciones en la pantalla', await page.evaluate(() => [...document.querySelectorAll('.ms-page *')].every(e => { const s = getComputedStyle(e); return s.animationName === 'none' && /^0s/.test(s.transitionDuration) }))); await ctx.close() }
  // 6) contraste de los marcadores y del texto secundario (medido, no a ojo)
  for (const theme of ['light', 'dark']) { const { page, ctx } = await open(browser, 'ok', { theme }); await page.waitForSelector('.ms-rdw')
    const ratio = await page.evaluate(() => {
      const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b }
      const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }
      const mk = getComputedStyle(document.querySelector('.ms-ax .ms-mk')), muted = getComputedStyle(document.querySelector('.ms-page .cm-muted')), card = getComputedStyle(document.querySelector('.cm-card'))
      const none = getComputedStyle(document.querySelector('.ms-ax.is-none .ms-mk'))
      return { marker: cr(mk.color, mk.backgroundColor), muted: cr(muted.color, card.backgroundColor), none: cr(none.color, none.backgroundColor), noneBorder: cr(none.borderTopColor, card.backgroundColor) }
    })
    check(`contraste ${theme}: marcador ≥4.5, texto secundario ≥4.5, marcador sin evidencia ≥4.5, borde punteado ≥3`, ratio.marker >= 4.5 && ratio.muted >= 4.5 && ratio.none >= 4.5 && ratio.noneBorder >= 3, JSON.stringify(Object.fromEntries(Object.entries(ratio).map(([k, v]) => [k, +v.toFixed(2)])))); await ctx.close() }
  await browser.close()
  const failed = results.filter(r => !r.ok); console.log(`\n${results.length - failed.length}/${results.length} comprobaciones correctas`); process.exit(failed.length ? 1 : 0)
})()

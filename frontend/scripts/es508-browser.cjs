// ES-508: demo tocable de «Mi camino» en la landing (API simulada). Uso: BASE=... OUT=... AXE=<axe.min.js> PLAYWRIGHT_MODULE=<ruta> node scripts/es508-browser.cjs
const { chromium } = require(process.env.PLAYWRIGHT_MODULE); const axeSource = require('fs').readFileSync(process.env.AXE, 'utf8')
const T = { es: { try: 'Probar «Continuar»', reset: 'Volver a empezar', badge: 'Ejemplo, no son datos de nadie', now: 'En curso', done: 'Listo', pend: 'Pendiente', l2: 'Listo el paso 2. Ahora: Mapa.', end: 'Terminaste los cinco pasos del ejemplo.' }, en: { try: 'Try “Continue”', reset: 'Start over', badge: 'Example, not anyone’s data', now: 'In progress', done: 'Done', pend: 'Not started', l2: 'Step 2 done. Now: Map.', end: 'You finished all five steps of the example.' } }
let bad = 0, checks = 0; const ok = (c, m) => { checks++; if (!c) { bad++; console.log('FALLA', m) } }
;(async () => { const b = await chromium.launch()
  for (const lang of ['es', 'en']) for (const scheme of ['light', 'dark']) for (const w of [390, 768, 1280]) for (const reduce of [false, true]) {
    const tag = `${lang}/${scheme}/${w}${reduce ? '/reducir' : ''}`; const t = T[lang]
    const ctx = await b.newContext({ viewport: { width: w, height: 900 }, colorScheme: scheme, reducedMotion: reduce ? 'reduce' : 'no-preference' }); const p = await ctx.newPage(); const errors = []; p.on('pageerror', e => errors.push(String(e)))
    await p.addInitScript(l => localStorage.setItem('elv_lang', l), lang); await p.route('**/api/**', r => r.fulfill({ status: 404, contentType: 'application/json', body: '{}' }))
    await p.goto(process.env.BASE + '/'); await p.waitForSelector('.lp-peek'); const fig = p.locator('.lp-peek'); await fig.scrollIntoViewIfNeeded(); await p.waitForTimeout(1200)
    const st = () => p.locator('.lp-peek__st').allInnerTexts(); const live = () => p.locator('.lp-peek__live').innerText()
    ok(await p.evaluate(() => !document.querySelector('.lp-peek').closest('[aria-hidden="true"]') && !document.querySelector('.lp-peek__list').closest('[aria-hidden="true"]')), `${tag} la demo no está oculta a lectores de pantalla`)
    ok(await p.locator('.lp-peek__ex').innerText() === t.badge, `${tag} insignia`)
    ok((await st()).join('|') === [t.now, t.pend, t.pend, t.pend, t.pend].join('|') && await live() === '', `${tag} estado inicial`)
    const btn = p.getByRole('button', { name: t.try }); const box = await btn.boundingBox(); ok(box && box.height >= 44, `${tag} botón ≥ 44 px (${box && box.height})`)
    await btn.focus(); await p.keyboard.press('Enter'); await p.keyboard.press('Space'); await p.waitForTimeout(500)
    ok((await st()).join('|') === [t.done, t.done, t.now, t.pend, t.pend].join('|') && await live() === t.l2, `${tag} dos pasos con teclado: ${(await st()).join(',')} / ${await live()}`)
    await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter'); await p.waitForTimeout(500)
    ok((await st()).join('|') === [t.done, t.done, t.done, t.done, t.done].join('|') && await live() === t.end && await p.getByRole('button', { name: t.try }).count() === 0, `${tag} final`)
    await p.screenshot({ path: `${process.env.OUT}/final-${lang}-${scheme}-${w}${reduce ? '-reducir' : ''}.png`, clip: await fig.boundingBox().then(x => ({ x: Math.max(0, x.x - 8), y: x.y - 8, width: Math.min(w, x.width + 16), height: x.height + 16 })) }).catch(() => {})
    await p.getByRole('button', { name: t.reset }).click(); await p.waitForTimeout(300)
    ok(await p.evaluate(() => document.activeElement?.textContent) === t.try && (await st())[0] === t.now, `${tag} volver a empezar devuelve el foco`)
    const pulsing = await p.evaluate(() => document.querySelector('.lp-peek__li--now .lp-peek__dot').getAnimations().filter(a => a.animationName === 'lp-pulse' && a.playState === 'running').length)
    ok(reduce ? pulsing === 0 : true, `${tag} reducir movimiento apaga el pulso`)
    if (!reduce && scheme === 'light' && lang === 'es' && w === 1280) ok(pulsing === 1, `${tag} pulso con movimiento`)
    const ov = await p.evaluate(() => { const f = document.querySelector('.lp-peek').getBoundingClientRect(); const out = [...document.querySelectorAll('.lp-peek *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > f.right + 0.5 || r.left < f.left - 0.5) }).map(e => e.className || e.tagName); return { out, page: document.documentElement.scrollWidth > innerWidth + 1 } })
    ok(ov.out.length === 0 && !ov.page, `${tag} sin desborde ${JSON.stringify(ov)}`)
    await p.evaluate(axeSource); const v = await p.evaluate(async () => (await window.axe.run(document.querySelector('.lp-peek'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] })).violations.map(x => x.id + ':' + x.nodes.map(n => n.target.join(' ')).join(';')))
    ok(v.length === 0, `${tag} axe ${v}`); ok(errors.length === 0, `${tag} errores de página ${errors}`)
    await ctx.close() }
  console.log(bad ? `${bad} fallos de ${checks}` : `TODO OK (${checks} comprobaciones)`); await b.close() })()

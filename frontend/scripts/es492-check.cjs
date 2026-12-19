// ES-492: landing v2 en Chromium con la API simulada (sin red real). Uso: BASE=http://127.0.0.1:4492 SHOTS=carpeta PLAYWRIGHT_MODULE=<ruta> node scripts/es492-check.cjs
// Mide: desborde a 360/375/390/768/1280; movimiento (con, pausado, «reducir movimiento»: animaciones activas, mismo contenido); entrada al scroll; contraste AA del texto (ES/EN × claro/oscuro); teclado (pausa alcanzable, foco visible); peso del HTML/CSS.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const BASE = process.env.BASE || 'http://127.0.0.1:4492'
const SHOTS = process.env.SHOTS || ''
let fails = 0, checks = 0
const ok = (cond, name) => { checks++; if (!cond) { console.log(`FALLA ${name}`); fails++ } }

async function open(browser, { width, lang = 'es', scheme = 'light', reduce = false }) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: reduce ? 'reduce' : 'no-preference' })
  const page = await context.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message))
  await page.addInitScript(l => localStorage.setItem('elv_lang', l), lang)
  await page.route('**/api/**', r => r.fulfill({ status: 404, contentType: 'application/json', body: '{}' }))
  await page.goto(BASE + '/'); await page.waitForSelector('.v7.lp h1'); await page.waitForTimeout(300)
  return { context, page, errors }
}
const running = page => page.evaluate(() => document.querySelector('.v7.lp').getAnimations({ subtree: true }).filter(a => a.playState === 'running').length)
const text = page => page.evaluate(() => document.querySelector('.v7.lp').innerText.replace(/\s+/g, ' ').trim())

// contraste (WCAG 2.x) del texto visible: color del texto contra el primer fondo opaco de sus ancestros
const CONTRAST = () => {
  const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 } }
  const lum = ({ r, g, b }) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
  const blend = (top, bottom) => ({ r: top.r * top.a + bottom.r * (1 - top.a), g: top.g * top.a + bottom.g * (1 - top.a), b: top.b * top.a + bottom.b * (1 - top.a), a: 1 })
  const bgOf = el => { const stack = []; for (let n = el; n; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c && c.a > 0) { stack.push(c); if (c.a === 1) break } } let acc = { r: 255, g: 255, b: 255, a: 1 }; const root = parse(getComputedStyle(document.body).backgroundColor); if (root && root.a === 1) acc = root; for (const c of stack.reverse()) acc = blend(c, acc); return acc }
  const bad = []; const seen = new Set()
  const walker = document.createTreeWalker(document.querySelector('.v7.lp'), NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement; if (!node.textContent.trim() || seen.has(el)) continue; seen.add(el)
    const rect = el.getBoundingClientRect(); const cs = getComputedStyle(el)
    if (!rect.width || !rect.height || cs.visibility === 'hidden' || el.closest('svg,.v7-sr')) continue
    const fg = parse(cs.color); if (!fg) continue
    const bg = bgOf(el); const f = blend({ ...fg, a: fg.a * (parseFloat(cs.opacity) || 1) }, bg)
    const l1 = lum(f), l2 = lum(bg); const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
    const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight, 10) >= 700; const large = size >= 24 || (size >= 18.66 && bold)
    if (ratio < (large ? 3 : 4.5)) bad.push(`${el.tagName.toLowerCase()}.${el.className} "${node.textContent.trim().slice(0, 28)}" ${ratio.toFixed(2)}`)
  }
  return bad
}

;(async () => {
  const browser = await chromium.launch()
  // desborde y capturas
  for (const width of [360, 375, 390, 768, 1280]) {
    const { context, page, errors } = await open(browser, { width })
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    ok(over <= 0, `${width}: desborde horizontal ${over}`)
    const fin = await page.evaluate(() => { const f = document.querySelector('.lp-final'); return { h: Math.round(f.getBoundingClientRect().height), flow: [...f.children].filter(k => getComputedStyle(k).position === 'absolute').length, kids: f.children.length } })
    ok(fin.h <= 460 && fin.flow === 0, `${width}: banda de cierre compacta (alto ${fin.h}px, hijos absolutos ${fin.flow})`); ok(errors.length === 0, `${width}: errores ${errors}`)
    if (SHOTS) { await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 60)) } window.scrollTo(0, 0) }); await page.waitForTimeout(1500); await page.screenshot({ path: `${SHOTS}/v2-${width}.png`, fullPage: true }) }
    await context.close()
  }
  // movimiento: con, pausado, reducido
  { const { context, page } = await open(browser, { width: 1280 })
    ok(await page.evaluate(() => document.querySelector('.v7.lp').dataset.motion) === 'on', 'movimiento activo por defecto')
    ok(await running(page) > 5, `con movimiento hay animaciones corriendo (${await running(page)})`)
    const withMotion = await text(page)
    await page.click('.lp-ctrl button'); await page.waitForTimeout(500)
    ok(await page.evaluate(() => document.querySelector('.v7.lp').dataset.motion) === 'off', 'al pausar, data-motion=off')
    ok(await running(page) === 0, `pausado: ninguna animación corriendo (${await running(page)})`)
    ok(await page.evaluate(() => [...document.querySelectorAll('.lp-rv')].every(e => getComputedStyle(e).opacity === '1')), 'pausado: todo el contenido visible')
    ok(await text(page) === withMotion.replace('Pausar animación', 'Reanudar animación'), 'pausado: mismo contenido (solo cambia la etiqueta del botón)')
    ok(await page.evaluate(() => document.querySelector('.lp-ctrl button').getAttribute('aria-pressed')) === 'true', 'botón con aria-pressed=true')
    await page.click('.lp-ctrl button'); await page.waitForTimeout(500)
    ok(await running(page) > 5, 'reanudar: vuelve el movimiento')
    await context.close() }
  { const { context, page } = await open(browser, { width: 1280, reduce: true })
    ok(await page.evaluate(() => document.querySelector('.v7.lp').dataset.motion) === 'off', 'reducir movimiento: data-motion=off')
    ok(await running(page) === 0, `reducir movimiento: ninguna animación (${await running(page)})`)
    ok(await page.evaluate(() => [...document.querySelectorAll('.lp-rv')].every(e => getComputedStyle(e).opacity === '1')), 'reducir movimiento: contenido visible')
    ok(await page.evaluate(() => document.querySelectorAll('.lp-pre').length) === 0, 'reducir movimiento: nada oculto esperando scroll')
    await context.close() }
  // entrada al scroll: arrancan ocultos los de abajo y al llegar quedan visibles
  { const { context, page } = await open(browser, { width: 1280 })
    const pre = await page.evaluate(() => document.querySelectorAll('.lp-pre').length); ok(pre > 3, `bloques bajo el pliegue esperan el scroll (${pre})`)
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)) } }); await page.waitForTimeout(1200)
    ok(await page.evaluate(() => document.querySelectorAll('.lp-pre').length) === 0, 'tras recorrer la página no queda nada oculto')
    ok(await page.evaluate(() => [...document.querySelectorAll('.lp-rv')].every(e => getComputedStyle(e).opacity === '1')), 'todo visible tras el scroll')
    await context.close() }
  // teclado: la pausa se alcanza con Tab y el foco se ve
  { const { context, page } = await open(browser, { width: 1280 })
    let reached = false, visible = false
    for (let i = 0; i < 40 && !reached; i++) { await page.keyboard.press('Tab'); reached = await page.evaluate(() => document.activeElement?.closest('.lp-ctrl') !== null && document.activeElement?.closest('.lp-ctrl') !== undefined) }
    ok(reached, 'Tab alcanza «Pausar animación»')
    if (reached) { visible = await page.evaluate(() => { const cs = getComputedStyle(document.activeElement); return cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2 }); ok(visible, 'el foco de «Pausar» se ve (contorno ≥ 2 px)'); await page.keyboard.press('Enter'); await page.waitForTimeout(300); ok(await page.evaluate(() => document.querySelector('.v7.lp').dataset.motion) === 'off', 'Enter pausa') }
    await context.close() }
  // contraste AA ES/EN × claro/oscuro, en reposo (versión quieta) a 390 y 1280
  for (const lang of ['es', 'en']) for (const scheme of ['light', 'dark']) for (const width of [390, 1280]) {
    const { context, page } = await open(browser, { width, lang, scheme, reduce: true })
    const bad = await page.evaluate(CONTRAST); ok(bad.length === 0, `contraste AA ${lang}/${scheme}/${width}: ${bad.slice(0, 6).join(' | ')}`)
    await context.close() }
  // peso (referencia, sin umbral): CSS y JS de la landing
  { const { context, page } = await open(browser, { width: 1280 })
    const css = await page.evaluate(() => [...document.styleSheets].reduce((n, s) => { try { return n + [...s.cssRules].map(r => r.cssText).join('').length } catch { return n } }, 0))
    console.log(`peso: CSS cargado ≈ ${(css / 1024).toFixed(1)} KB (sin comprimir)`); await context.close() }
  await browser.close()
  console.log(fails ? `${fails} fallas de ${checks}` : `OK ${checks} comprobaciones`); process.exit(fails ? 1 : 0)
})()

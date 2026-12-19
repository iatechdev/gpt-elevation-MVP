// ES-484: landing del piloto en Chromium con la API simulada. Uso: BASE=http://127.0.0.1:4484 SHOTS=carpeta PLAYWRIGHT_MODULE=<ruta> [EXPECT_CONTACT=correo] node scripts/es484-check.cjs
// Mide, en 390/768/1280 × ES/EN × claro/oscuro: desbordes, toques < 44 px, ids repetidos, un solo h1, enlaces fuera del piloto, ancla de los pasos, «Seguir en mi camino» con sesión, contacto del borrado.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const BASE = process.env.BASE || 'http://127.0.0.1:4484'
const SHOTS = process.env.SHOTS || ''
let fails = 0, checks = 0
const ok = (cond, name) => { checks++; if (!cond) { console.log(`FALLA ${name}`); fails++ } }
const ALLOWED = /^(\/|\/login(\?mode=register)?|\/app\/camino|\/privacidad|\/terminos|\/manifiesto|\/?#como-funciona|mailto:.*|https:\/\/.*)$/

async function open(browser, { width, lang, scheme, session = false }) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme })
  const page = await context.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message))
  await page.addInitScript(([l, s]) => { localStorage.setItem('elv_lang', l); if (s) { localStorage.setItem('elevation_token', 'x'); localStorage.setItem('elevation_role', 'user') } }, [lang, session])
  await page.route('**/api/**', r => r.fulfill({ status: 404, contentType: 'application/json', body: '{}' }))
  await page.goto(BASE + '/'); await page.waitForSelector('.v7.lp h1')
  return { context, page, errors }
}

;(async () => {
  const browser = await chromium.launch()
  for (const width of [390, 768, 1280]) for (const lang of ['es', 'en']) for (const scheme of ['light', 'dark']) {
    const tag = `${width}/${lang}/${scheme}`
    const { context, page, errors } = await open(browser, { width, lang, scheme })
    const m = await page.evaluate(() => {
      const root = document.documentElement
      const tiny = [...document.querySelectorAll('.v7.lp a, .v7.lp button')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 43.5 || r.width < 43.5) && getComputedStyle(e).display !== 'inline' }).map(e => e.textContent.trim().slice(0, 30))
      const ids = [...document.querySelectorAll('[id]')].map(e => e.id); const dup = ids.filter((id, i) => ids.indexOf(id) !== i)
      const hrefs = [...document.querySelectorAll('.v7.lp a[href], header a[href], footer a[href]')].map(a => a.getAttribute('href'))
      return { over: root.scrollWidth - root.clientWidth, h1: document.querySelectorAll('h1').length, tiny, dup, hrefs, title: document.title, lang: document.documentElement.lang, steps: document.querySelectorAll('.lp-step').length, text: document.querySelector('.v7.lp').innerText }
    })
    ok(m.over <= 0, `${tag} desborde ${m.over}`); ok(m.h1 === 1, `${tag} h1=${m.h1}`); ok(m.tiny.length === 0, `${tag} toques pequeños ${m.tiny}`); ok(m.dup.length === 0, `${tag} ids repetidos ${m.dup}`)
    ok(m.steps === 4, `${tag} pasos ${m.steps}`); ok(m.hrefs.every(h => ALLOWED.test(h)), `${tag} enlaces ${m.hrefs.filter(h => !ALLOWED.test(h))}`); ok(errors.length === 0, `${tag} errores ${errors}`)
    ok(lang === 'es' ? /Hoja de vida/.test(m.text) && !/Résumé/.test(m.text.split('Privacidad')[0]) : /Résumé/.test(m.text), `${tag} idioma del contenido`)
    ok(!/diario|journal|Brújula|compass|rutas de carrera|career routes/i.test(m.text.replace(/Mis datos|My data/g, '')), `${tag} menciona funciones fuera del piloto`)
    const order = await page.evaluate(() => { const names = [...document.querySelectorAll('header a, .lp-final a, .lp-hero a')].map(a => a.textContent.trim()); const idx = (re) => names.findIndex(n => re.test(n)); return { header: [idx(/^(Crear cuenta|Create account)$/), idx(/^(Iniciar sesión|Sign in)$/)], all: names } })
    ok(order.header[0] >= 0 && order.header[0] < order.header[1], `${tag} orden: Crear cuenta antes de Iniciar sesión ${order.all}`)
    ok(/Crear cuenta|Create account/.test(m.text) && !/Seguir en mi camino|Continue on my path/.test(m.text), `${tag} sin sesión muestra crear cuenta`)
    if (SHOTS && lang === 'es') await page.screenshot({ path: `${SHOTS}/landing-${width}-${scheme}.png`, fullPage: true })
    await context.close()
  }
  // ancla de los pasos y sin sesión / con sesión / contacto
  { const { context, page } = await open(browser, { width: 1280, lang: 'es', scheme: 'light' })
    await page.click('a.v7-link'); await page.waitForTimeout(400)
    ok(await page.evaluate(() => location.hash === '#como-funciona' && document.activeElement?.id === 'como-funciona'), 'ancla de los cuatro pasos recibe el foco')
    const del = await page.evaluate(() => [...document.querySelectorAll('.lp-privs > .lp-pv')].pop().innerText)
    if (process.env.EXPECT_CONTACT) { ok(del.includes(process.env.EXPECT_CONTACT) && (await page.$(`.lp-privs a[href="mailto:${process.env.EXPECT_CONTACT}"]`)) !== null, 'contacto configurado aparece como enlace') }
    else ok(/Mis datos/.test(del) && !/@|contacto del piloto/.test(del), `sin contacto solo dice Mis datos: ${del}`)
    await context.close() }
  { const { context, page } = await open(browser, { width: 390, lang: 'en', scheme: 'light', session: true })
    const t = await page.evaluate(() => ({ text: document.querySelector('.v7.lp').innerText, href: [...document.querySelectorAll('.v7-btn')].map(a => a.getAttribute('href')) }))
    ok(/Continue on my path/.test(t.text) && !/Create account/.test(t.text) && t.href.every(h => h === '/app/camino'), `con sesión: ${t.href}`)
    await page.click('.cg-menubtn'); await page.waitForTimeout(300)
    const head = await page.evaluate(() => (document.querySelector('.cg-drawer')?.innerText ?? ''))
    ok(/Continue on my path/.test(head) && !/Sign in|Create account/.test(head), `con sesión el menú móvil ofrece seguir: ${head.replace(/\s+/g, ' ')}`)
    await context.close()
  }
  { const { context, page } = await open(browser, { width: 1280, lang: 'es', scheme: 'light', session: true })
    const head = await page.evaluate(() => document.querySelector('header').innerText)
    ok(/Seguir en mi camino/.test(head) && !/Iniciar sesión|Crear cuenta/.test(head), `con sesión la cabecera ofrece seguir: ${head.replace(/\s+/g, ' ')}`)
    const first = await page.evaluate(() => [...document.querySelectorAll('.v7.lp .v7-btn')].map(a => a.textContent.trim()))
    ok(first.every(t => t === 'Seguir en mi camino'), `héroe y cierre con sesión: ${first}`)
    await context.close() }
  { const { context, page } = await open(browser, { width: 390, lang: 'es', scheme: 'light' })
    await page.keyboard.press('Tab'); const first = await page.evaluate(() => document.activeElement?.textContent?.trim())
    ok(/Saltar|Skip/i.test(first || ''), `primer foco: ${first}`)
    const pause = await page.$('.v7-chip'); await pause.click(); ok((await pause.getAttribute('aria-pressed')) === 'true', 'pausar animación')
    await context.close() }
  await browser.close()
  console.log(fails ? `${fails} fallas de ${checks}` : `OK ${checks} comprobaciones`); process.exit(fails ? 1 : 0)
})()

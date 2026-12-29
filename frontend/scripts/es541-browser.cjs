// ES-541: el enlace a los detalles aparece en «Hablar», «Mis hojas de vida» y el arranque con hoja; ES/EN × claro/oscuro × 390/768/1280, axe. Solo localhost, sin IA.
const fs = require('fs'), path = require('path'), crypto = require('crypto')
const BASE = (process.env.BASE_URL || 'http://localhost:8210').replace(/\/+$/, '')
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) { console.error('RECHAZADO: solo localhost'); process.exit(2) }
const OUT = process.env.OUT || path.join(__dirname, '../../docs/evidence/ES-541'); fs.mkdirSync(OUT, { recursive: true })
const { chromium } = require(process.env.PLAYWRIGHT_MODULE)
const AXE = fs.readFileSync(process.env.AXE || 'C:/Users/Usuario/tools/playwright/node_modules/axe-core/axe.min.js', 'utf8')
const results = []; const ck = (n, ok, d = '') => { results.push({ n, ok }); console.log((ok ? 'OK    ' : 'FALLA ') + n + (d !== '' ? '  | ' + String(d).slice(0, 200) : '')) }
const post = (u, b) => fetch(BASE + u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json())
const axe = async (page) => { await page.addScriptTag({ content: AXE }); return page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((v) => v.id + ':' + v.nodes.length)) }
;(async () => {
  const email = `qa-es541-${Date.now()}@example.test`, password = 'Qa!' + crypto.randomBytes(9).toString('base64url') + 'x7'
  await post('/api/register', { name: 'QA Sintetica', email, password, acceptedTerms: true, termsVersion: 'piloto-0.2', declaredAdult: true, adultDeclarationVersion: '2026-11-v1' })
  const token = (await post('/api/login', { email, password })).token; if (!token) throw new Error('sin sesión sintética')
  const browser = await chromium.launch()
  const screens = [['hablar', '/app/talk'], ['hojas', '/app/context/resumes'], ['arranque', '/app/onboarding']]
  for (const [lang, scheme, w] of [['es', 'light', 1280], ['en', 'dark', 390], ['es', 'dark', 768], ['en', 'light', 1280]]) {
    for (const [name, route] of screens) {
      const ctx = await browser.newContext({ viewport: { width: w, height: w === 390 ? 844 : 900 }, colorScheme: scheme, bypassCSP: true })
      await ctx.addInitScript(([l, t, tok]) => { localStorage.setItem('elv_lang', l); localStorage.setItem('elv_theme', t); localStorage.setItem('elevation_token', tok) }, [lang, scheme, token])
      const page = await ctx.newPage(); const bad = []; page.on('response', (r) => { if (r.status() >= 500) bad.push(r.status() + ' ' + new URL(r.url()).pathname) })
      await page.goto(BASE + route, { waitUntil: 'networkidle' }); await page.waitForSelector('[data-testid=privacy-details-link]', { timeout: 15000 }).catch(() => {})
      const label = `${name} ${lang} ${scheme} ${w}`; const box = page.getByTestId('privacy-details-link')
      ck(`${label}: el enlace está`, (await box.count()) === 1)
      const text = await box.innerText().catch(() => '')
      ck(`${label}: texto en el idioma`, lang === 'es' ? /Quién ve tu información/.test(text) && /Aviso de privacidad/.test(text) && /Tus permisos/.test(text) : /Who sees your information/.test(text) && /Privacy notice/.test(text) && /Your permissions/.test(text), text)
      const a = box.locator('a'); ck(`${label}: aviso en pestaña nueva con rel seguro; permisos en la misma`, (await a.nth(0).getAttribute('href')) === '/privacidad' && (await a.nth(0).getAttribute('target')) === '_blank' && /noopener/.test((await a.nth(0).getAttribute('rel')) || '') && (await a.nth(1).getAttribute('href')) === '/app/permisos' && !(await a.nth(1).getAttribute('target')))
      ck(`${label}: no desborda horizontalmente`, await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
      ck(`${label}: axe 0`, (await axe(page)).length === 0, (await axe(page)).join(' '))
      ck(`${label}: sin 5xx`, !bad.length, bad.join('|'))
      await page.screenshot({ path: path.join(OUT, `${name}-${lang}-${scheme}-${w}.png`), fullPage: true })
      if (name === 'hojas' && lang === 'es' && w === 1280) { // teclado y navegación real
        const [popup] = await Promise.all([ctx.waitForEvent('page'), a.nth(0).click()]); await popup.waitForLoadState()
        ck('el aviso abre /privacidad en otra pestaña', new URL(popup.url()).pathname === '/privacidad'); await popup.close()
        await a.nth(1).click(); await page.waitForURL('**/app/permisos'); ck('«Tus permisos» abre la pantalla de permisos en la misma pestaña', true)
      }
      await ctx.close()
    }
  }
  await browser.close(); fs.writeFileSync(path.join(OUT, 'resultado.json'), JSON.stringify(results, null, 1))
  const failed = results.filter((r) => !r.ok); console.log(`\n${results.length - failed.length}/${results.length} comprobaciones OK`); process.exit(failed.length ? 1 : 0)
})().catch((e) => { console.error('ERROR', e); process.exit(1) })

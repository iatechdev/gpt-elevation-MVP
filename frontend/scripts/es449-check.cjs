// ES-449: al volver al inicio desde el punto de partida, «Mi panel» abre arriba y con el foco en el contenido; y el título de «Registra una experiencia» no va en mayúsculas.
// Necesita un backend LOCAL con base desechable (crea una cuenta sintética; nunca contra staging ni producción) y no llama a la IA.
// Uso: PLAYWRIGHT_MODULE=<ruta> BASE=http://127.0.0.1:WEB API=http://127.0.0.1:BACKEND [SHOTS=<carpeta>] node scripts/es449-check.cjs
const { randomUUID } = require('crypto')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const BASE = process.env.BASE || 'http://127.0.0.1:5449', API = process.env.API || 'http://127.0.0.1:8191', SHOTS = process.env.SHOTS || ''
for (const url of [BASE, API]) if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname)) throw new Error('Solo contra un entorno local')
let fails = 0, checks = 0
const ok = (cond, name) => { checks++; if (!cond) { console.log(`FALLA ${name}`); fails++ } }
const back = { es: 'Volver al inicio', en: 'Back to dashboard' }

;(async () => {
  const browser = await chromium.launch()
  const login = { email: `es-449-${randomUUID()}@example.com`, password: `Prueba!${randomUUID()}A2` }
  const signup = await fetch(`${API}/api/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...login, name: 'Participante de prueba', acceptedTerms: true, termsVersion: '2026-11-v2', declaredAdult: true, adultDeclarationVersion: '2026-11-v1' }) })
  if (signup.status !== 201) throw new Error(`registro ${signup.status}`)
  const first = await browser.newContext(); const entry = await first.newPage()
  await entry.goto(BASE + '/login')
  await entry.locator('input[type=email]').fill(login.email); await entry.locator('input[type=password]').fill(login.password)
  await entry.locator('button[type=submit]').click(); await entry.waitForURL('**/app/onboarding')
  const state = await first.storageState(); await first.close()

  for (const [width, height] of [[390, 844], [844, 390], [1366, 768]]) for (const lang of ['es', 'en']) for (const keyboard of [false, true]) {
    const tag = `${width}x${height} ${lang} ${keyboard ? 'teclado' : 'ratón'}`
    const context = await browser.newContext({ viewport: { width, height }, storageState: state })
    await context.addInitScript((l) => localStorage.setItem('elv_lang', l), lang)
    const page = await context.newPage()
    const press = async (locator) => { if (keyboard) { await locator.focus(); await page.keyboard.press('Enter') } else await locator.click() }
    await page.goto(BASE + '/app/onboarding')
    await page.locator('input[name=entry][value=professional]').check()
    await page.locator('#preferredLanguage').selectOption(lang)
    await press(page.locator('form button[type=submit]'))
    const home = page.getByRole('button', { name: back[lang], exact: true })
    await home.waitFor(); await home.scrollIntoViewIfNeeded()
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }))
    await press(home)
    await page.waitForURL('**/app/dashboard'); await page.locator('.dawn-evidence-start').waitFor(); await page.waitForTimeout(1500)
    const m = await page.evaluate(() => {
      const box = (s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? { t: Math.round(r.top), b: Math.round(r.bottom) } : null }
      return { y: Math.round(scrollY), h1: box('#main h1'), button: box('.dawn-evidence-start a.cg-btn'), vh: innerHeight, focus: document.activeElement?.id || document.activeElement?.tagName, outline: getComputedStyle(document.activeElement).outlineStyle, transform: getComputedStyle(document.querySelector('.dawn-evidence-start h2')).textTransform, over: document.documentElement.scrollWidth - document.documentElement.clientWidth }
    })
    ok(m.y === 0, `${tag} el panel abre arriba (y=${m.y})`)
    ok(m.h1 && m.h1.t >= 0 && m.h1.b <= m.vh, `${tag} el título «Mi panel» está a la vista (${JSON.stringify(m.h1)})`)
    ok(m.focus === 'main' && m.outline === 'none', `${tag} foco en el contenido, sin aro (${m.focus}, ${m.outline})`)
    ok(m.transform === 'none', `${tag} título de la tarjeta sin mayúsculas (${m.transform})`)
    ok(m.over <= 0, `${tag} sin desborde (${m.over})`)
    console.log(`     ${tag}: botón «Nueva evidencia» visible ${m.button ? Math.max(0, Math.min(m.button.b, m.vh) - Math.max(m.button.t, 0)) : 0}/${m.button ? m.button.b - m.button.t : 0} px, y=${m.y}`)
    if (SHOTS && !keyboard) await page.screenshot({ path: `${SHOTS}/panel_${width}x${height}_${lang}.png` })
    await context.close()
  }
  await browser.close()
  console.log(`${checks} comprobaciones, ${fails} fallos`); process.exit(fails ? 1 : 0)
})()

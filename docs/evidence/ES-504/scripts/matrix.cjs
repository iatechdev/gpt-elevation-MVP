// ES-504: matriz de pantallas/estados × ES/EN × claro/oscuro × anchos, con axe y desbordamiento horizontal. API simulada, datos sintéticos.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path')
const BASE = process.env.BASE || 'http://localhost:5204'
const OUT = process.env.OUT; fs.mkdirSync(OUT, { recursive: true })
const axeSrc = fs.readFileSync(require.resolve('axe-core'), 'utf8')
const json = (status, body) => ({ status, contentType: 'application/json', body: JSON.stringify(body) })
const never = () => new Promise(() => {})
const fillReg = async (p, pw = 'Ejemplo#2026', checks = true) => { await p.fill('#access-name', 'Ana Ejemplo'); await p.fill('#access-email', 'ana@ejemplo.com'); await p.fill('#access-password', pw); if (checks) { await p.check('#access-adult'); await p.check('#access-terms') } }
const fillLogin = async p => { await p.fill('#access-email', 'ana@ejemplo.com'); await p.fill('#access-password', 'ejemplo-123') }
const submit = p => p.click('form button[type=submit]')
const S = [
  { id: 'login-vacio', url: '/login', main: true },
  { id: 'login-error-campo', url: '/login', run: async p => { await submit(p) } },
  { id: 'login-cargando', url: '/login', api: async () => never(), run: async p => { await fillLogin(p); await submit(p); await p.waitForTimeout(300) } },
  { id: 'login-credenciales', url: '/login', api: r => r.fulfill(json(401, { error: 'Invalid credentials' })), run: async p => { await fillLogin(p); await submit(p); await p.waitForSelector('.ac-notice') } },
  { id: 'login-bloqueo', url: '/login', api: r => r.fulfill(json(423, { error: 'Locked', locked: true })), run: async p => { await fillLogin(p); await submit(p); await p.waitForSelector('.ac-notice') } },
  { id: 'login-intentos', url: '/login', api: r => r.fulfill(json(429, { error: 'Too many' })), run: async p => { await fillLogin(p); await submit(p); await p.waitForSelector('.ac-notice') } },
  { id: 'login-fallo', url: '/login', api: r => r.abort(), run: async p => { await fillLogin(p); await submit(p); await p.waitForSelector('.ac-notice') } },
  { id: 'login-verificando', url: '/login', token: true, get: async () => never(), run: async p => { await p.waitForTimeout(300) } },
  { id: 'login-vencida', url: '/login', token: true, get: r => r.fulfill(json(401, { error: 'x' })), run: async p => { await p.waitForSelector('.ac-notice') } },
  { id: 'login-no-verificable', url: '/login', token: true, get: r => r.fulfill(json(500, { error: 'x' })), run: async p => { await p.waitForSelector('.ac-notice--error') } },
  { id: 'login-pw-visible', url: '/login', run: async p => { await fillLogin(p); await p.click('.ac-toggle') } },
  { id: 'registro-vacio', url: '/login?mode=register', main: true },
  { id: 'registro-escribiendo', url: '/login?mode=register', run: async p => { await p.fill('#access-password', 'ejemplo1') } },
  { id: 'registro-error-campo', url: '/login?mode=register', run: async p => { await submit(p) } },
  { id: 'registro-pw-rechazada', url: '/login?mode=register', run: async p => { await fillReg(p, 'ejemplo#2026'); await submit(p); await p.waitForSelector('.ac-notice') } },
  { id: 'registro-cargando', url: '/login?mode=register', api: async () => never(), run: async p => { await fillReg(p); await submit(p); await p.waitForTimeout(300) } },
  { id: 'registro-creada', url: '/login?mode=register', api: r => r.fulfill(json(201, { message: 'ok' })), run: async p => { await fillReg(p); await submit(p); await p.waitForSelector('.ac-notice--success') } },
  { id: 'registro-correo-repetido', url: '/login?mode=register', api: r => r.fulfill(json(409, { error: 'exists' })), run: async p => { await fillReg(p); await submit(p); await p.waitForSelector('.ac-notice') } },
  { id: 'registro-aviso-cambio', url: '/login?mode=register', api: r => r.fulfill(json(409, { error: 'x', code: 'terms_version_mismatch' })), run: async p => { await fillReg(p); await submit(p); await p.waitForSelector('.ac-notice') } },
  { id: 'recuperar-vacio', url: '/forgot-password', main: true },
  { id: 'recuperar-error', url: '/forgot-password', run: async p => { await p.fill('#forgot-email, input[type=email]', 'ana@'); await submit(p) } },
  { id: 'recuperar-cargando', url: '/forgot-password', api: async () => never(), run: async p => { await p.fill('input[type=email]', 'ana@ejemplo.com'); await submit(p); await p.waitForTimeout(300) } },
  { id: 'recuperar-enviado', url: '/forgot-password', api: r => r.fulfill(json(200, { message: 'ok' })), run: async p => { await p.fill('input[type=email]', 'ana@ejemplo.com'); await submit(p); await p.waitForSelector('.ac-notice') } },
  { id: 'recuperar-intentos', url: '/forgot-password', api: r => r.fulfill(json(429, { error: 'x' })), run: async p => { await p.fill('input[type=email]', 'ana@ejemplo.com'); await submit(p); await p.waitForSelector('.ac-notice') } },
  { id: 'recuperar-fallo', url: '/forgot-password', api: r => r.abort(), run: async p => { await p.fill('input[type=email]', 'ana@ejemplo.com'); await submit(p); await p.waitForSelector('.ac-notice') } },
  { id: 'restablecer-vacio', url: '/reset-password#token=abcdefghijklmnopqrstuvwxyz012345', main: true },
  { id: 'restablecer-faltan', url: '/reset-password#token=abcdefghijklmnopqrstuvwxyz012345', api: r => r.fulfill(json(400, { error: 'x' })), run: async p => { await p.fill('input[autocomplete=new-password]', 'ejemplo'); await submit(p) } },
  { id: 'restablecer-cargando', url: '/reset-password#token=abcdefghijklmnopqrstuvwxyz012345', api: async () => never(), run: async p => { await p.fill('input[autocomplete=new-password]', 'Ejemplo#2026'); await submit(p); await p.waitForTimeout(300) } },
  { id: 'restablecer-listo', url: '/reset-password#token=abcdefghijklmnopqrstuvwxyz012345', api: r => r.fulfill(json(200, { message: 'ok' })), run: async p => { await p.fill('input[autocomplete=new-password]', 'Ejemplo#2026'); await submit(p); await p.waitForSelector('.ac-notice') } },
  { id: 'restablecer-invalido', url: '/reset-password', main: true },
]
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null
const WIDTHS = (process.env.WIDTHS || '360,390,768,1280').split(',').map(Number)
const LANGS = (process.env.LANGS || 'es,en').split(','); const THEMES = (process.env.THEMES || 'light,dark').split(',')
;(async () => {
  const browser = await chromium.launch(); const results = []
  for (const st of S) { if (only && !only.test(st.id)) continue
    for (const lang of LANGS) for (const theme of THEMES) for (const w of WIDTHS) {
      if (!st.main && !(w === 390 || w === 1280) && !process.env.ALLW) continue
      if (!st.main && (lang === 'en' || theme === 'dark') && !process.env.ALLV && w !== 390) continue
      const ctx = await browser.newContext({ viewport: { width: w, height: w >= 768 ? 900 : 844 }, colorScheme: theme, reducedMotion: 'reduce' })
      await ctx.addInitScript(([l, t, tok]) => { try { localStorage.setItem('elv_lang', l); localStorage.setItem('elv_theme', t); if (tok) { localStorage.setItem('elevation_token', 'tok-sintetico') } } catch {} }, [lang, theme, !!st.token])
      const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)))
      await page.route('**/api/**', r => { const m = r.request().method(); if (m === 'GET' && st.token && st.get) return st.get(r); if (m === 'GET') return r.fulfill(json(200, {})); if (st.api) return st.api(r); return r.fulfill(json(200, {})) })
      try {
        await page.goto(BASE + st.url, { waitUntil: st.token ? 'domcontentloaded' : 'networkidle' }); await page.waitForSelector('.ac-card', { timeout: 15000 })
        if (st.run) await st.run(page); await page.waitForTimeout(250)
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        await page.addScriptTag({ content: axeSrc }); const ax = await page.evaluate(async () => { const r = await axe.run(document, { resultTypes: ['violations'] }); return r.violations.map(v => ({ id: v.id, impact: v.impact, n: v.nodes.length, t: v.nodes.slice(0, 2).map(n => n.target.join(' ')) })) })
        await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur()); const name = `${st.id}_${lang}-${theme}_${w}`; await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true })
        results.push({ name, over, axe: ax, errs }); if (over > 0 || ax.length || errs.length) console.log('!!', name, 'overflow', over, JSON.stringify(ax), errs.join('|'))
      } catch (e) { results.push({ name: `${st.id}_${lang}-${theme}_${w}`, fail: String(e).slice(0, 200) }); console.log('FAIL', st.id, lang, theme, w, String(e).slice(0, 160)) }
      await ctx.close()
    } }
  fs.writeFileSync(path.join(OUT, 'resultados.json'), JSON.stringify(results, null, 1)); console.log('total', results.length, 'con axe', results.filter(r => r.axe && r.axe.length).length, 'overflow', results.filter(r => r.over > 0).length, 'fallos', results.filter(r => r.fail).length)
  await browser.close()
})()

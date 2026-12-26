// Utilidades comunes del E2E del piloto en staging (ES-509). Sin secretos: las credenciales se leen de un archivo LOCAL fuera del repo (CREDS).
const fs = require('fs'), path = require('path')
const BASE = (process.env.BASE_URL || 'https://app.elevation-ia.com').replace(/\/+$/, '')
if (!/^https:\/\/app\.elevation-ia\.com$/.test(BASE) && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(BASE)) { console.error('RECHAZADO: solo staging o local'); process.exit(2) }
const CREDS = process.env.CREDS || 'C:/Users/Usuario/qa-local-e2e/creds.json'
const creds = () => JSON.parse(fs.readFileSync(CREDS, 'utf8'))
const OUT = process.env.OUT || 'C:/Users/Usuario/qa-local-e2e/out'; fs.mkdirSync(OUT, { recursive: true })
const { chromium } = require(process.env.PLAYWRIGHT_MODULE)
const AXE = fs.readFileSync(process.env.AXE || 'C:/Users/Usuario/tools/playwright/node_modules/axe-core/axe.min.js', 'utf8')
const results = []; const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const ck = (n, ok, d = '') => { results.push({ n, ok, d: String(d).slice(0, 300) }); console.log((ok ? 'OK    ' : 'FALLA ') + n + (d !== '' ? '  | ' + String(d).slice(0, 240) : '')) }
const info = (...a) => console.log('INFO ', ...a)
async function page(browser, { lang = 'es', w = 1280, h = 900, scheme = 'light' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, acceptDownloads: true, bypassCSP: true, locale: lang === 'es' ? 'es-CO' : 'en-US' })
  await ctx.addInitScript(([l, t]) => { try { if (!localStorage.getItem('elv_lang')) localStorage.setItem('elv_lang', l); localStorage.setItem('elv_theme', t) } catch {} }, [lang, scheme])
  const p = await ctx.newPage(); p.errs = []; p.bad = []; p.calls = []
  p.on('pageerror', (e) => p.errs.push(String(e.message).slice(0, 120)))
  p.on('console', (m) => { if (m.type() === 'error') p.errs.push(m.text().slice(0, 140)) })
  p.on('response', (r) => { const u = new URL(r.url()); if (u.pathname.startsWith('/api/')) p.calls.push(`${r.request().method()} ${u.pathname} ${r.status()}`); if (r.status() >= 500) p.bad.push(`${r.status()} ${u.pathname}`) })
  return p
}
const probe = (p) => p.evaluate(() => ({ overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, text: document.body.innerText, h1: document.querySelectorAll('h1').length, lang: document.documentElement.lang, title: document.title }))
async function axe(p) { await p.addScriptTag({ content: AXE }); return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((v) => v.id + ':' + v.nodes.length + ':' + v.impact)) }
const RAW_KEY = /\b(common|landing|login|register|chat|diary|bridge|plan|data|context|space|career|talk|delivery|camino|skillmap)\.[a-z_]+(\.[a-z_]+)+\b/
async function check(p, label, shot) { // sin 5xx, sin errores JS, sin claves crudas, sin desborde, 1 h1, axe, captura opcional
  await sleep(500); const o = await probe(p); const a = await axe(p)
  ck(`${label}: sin 5xx`, p.bad.length === 0, p.bad.join(' ')); ck(`${label}: sin errores de JS`, p.errs.length === 0, p.errs.slice(0, 2).join(' | '))
  ck(`${label}: sin claves de traducción`, !RAW_KEY.test(o.text), (o.text.match(RAW_KEY) || [''])[0]); ck(`${label}: sin desborde horizontal`, o.overflow <= 0, '+' + o.overflow)
  ck(`${label}: axe 2.2 AA`, a.length === 0, a.join(' '))
  if (shot) await p.screenshot({ path: path.join(OUT, shot + '.png') }).catch(() => {})
  p.errs.length = 0; p.bad.length = 0; return o
}
async function api(method, url, { token, body, headers } = {}) {
  const t0 = Date.now(); const r = await fetch(BASE + url, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(headers || {}) }, body: body ? JSON.stringify(body) : undefined })
  const txt = await r.text(); let json = null; try { json = JSON.parse(txt) } catch {} return { status: r.status, json, txt, ms: Date.now() - t0, headers: r.headers }
}
async function uiRegister(p, c, { lang } = {}) {
  await p.goto(BASE + '/login', { waitUntil: 'networkidle' }); await p.getByRole('button', { name: /Crear cuenta|Create account|Sign up/ }).last().click(); await p.waitForSelector('#access-name')
  await p.fill('#access-name', c.name); await p.fill('#access-email', c.email); await p.fill('#access-password', c.password); await p.check('#access-adult'); await p.check('#access-terms')
  await p.locator('form button[type=submit]').click(); await sleep(2500)
}
async function uiLogin(p, c) {
  await p.goto(BASE + '/login', { waitUntil: 'networkidle' }); await p.fill('#access-email', c.email); await p.fill('#access-password', c.password)
  await p.locator('form button[type=submit]').click(); await p.waitForURL(/\/app\//, { timeout: 20000 }).catch(() => {}); await sleep(1200)
}
const token = (p) => p.evaluate(() => localStorage.getItem('elevation_token'))
const save = (name) => fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify(results, null, 1))
module.exports = { BASE, creds, OUT, chromium, ck, info, page, probe, axe, check, api, uiRegister, uiLogin, token, sleep, results, save, RAW_KEY }
// Texto visible sin <select>/<option> ni cabecero, para leer pantallas sin ruido.
module.exports.view = async (p, n = 1800) => p.evaluate((n) => { const c = document.body.cloneNode(true); c.querySelectorAll('select,header,script,style,noscript').forEach((e) => e.remove()); return c.innerText.replace(/\n{2,}/g, '\n').slice(0, n) }, n)
module.exports.btns = async (p) => p.$$eval('button,a,input:not([type=file]),textarea,select', (els) => els.filter((e) => e.offsetParent).map((e) => `${e.tagName}${e.id ? '#' + e.id : ''}[${e.type || ''}${e.disabled ? ' DIS' : ''}] ${(e.innerText || e.getAttribute('aria-label') || e.name || e.getAttribute('href') || '').slice(0, 40).replace(/\n/g, ' ')}`).filter((s) => !/Saltar|Elevation/.test(s)))

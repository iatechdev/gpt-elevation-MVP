// ES-541: CLS a 390 px (CPU ×4) de «Hablar», «Mis hojas de vida» y el arranque, build del PR frente a un build de main, intercalados. Solo localhost, sin IA.
// El HTML/JS se sirve desde la carpeta dist elegida (interceptando todo lo que no es /api); la API es la del servidor local.
// Uso: DIST_PR=<dist del PR> DIST_MAIN=<dist de main> BASE_URL=http://localhost:8211 PLAYWRIGHT_MODULE=... node scripts/es541-cls.cjs
const fs = require('fs'), path = require('path'), crypto = require('crypto')
const BASE = (process.env.BASE_URL || 'http://localhost:8211').replace(/\/+$/, '')
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) { console.error('RECHAZADO: solo localhost'); process.exit(2) }
const { chromium } = require(process.env.PLAYWRIGHT_MODULE)
const DISTS = { pr: process.env.DIST_PR, main: process.env.DIST_MAIN }; const RUNS = Number(process.env.RUNS || 9)
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.ico': 'image/x-icon' }
const post = (u, b) => fetch(BASE + u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json())
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]
const items = [1, 2, 3].map((i) => ({ id: i, version: i, size: 120000 + i, createdAt: `2026-12-0${i}T10:00:00Z` }))
async function load(browser, which, token, route, lang) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, bypassCSP: true })
  await ctx.addInitScript(([tok, l]) => { localStorage.setItem('elevation_token', tok); localStorage.setItem('elv_lang', l); window.__cls = 0; new PerformanceObserver((list) => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value }).observe({ type: 'layout-shift', buffered: true }) }, [token, lang])
  const dist = DISTS[which]
  await ctx.route('**/*', async (r) => {
    const url = new URL(r.request().url()); if (url.origin !== BASE || url.pathname.startsWith('/api')) return r.continue()
    let file = path.join(dist, decodeURIComponent(url.pathname)); if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html')
    return r.fulfill({ status: 200, contentType: MIME[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) })
  })
  const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await page.route('**/api/user/resumes', async (r) => { if (r.request().method() !== 'GET') return r.continue(); await new Promise((ok) => setTimeout(ok, 400)); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ resumes: items, maxVersions: 5 }) }) })
  await page.goto(BASE + route, { waitUntil: 'load' }); await page.waitForTimeout(3500)
  const value = await page.evaluate(() => window.__cls); await ctx.close(); return value
}
;(async () => {
  const email = `qa-es541-cls-${Date.now()}@example.test`, password = 'Qa!' + crypto.randomBytes(9).toString('base64url') + 'x7'
  await post('/api/register', { name: 'QA Sintetica', email, password, acceptedTerms: true, termsVersion: 'piloto-0.2', declaredAdult: true, adultDeclarationVersion: '2026-11-v1' })
  const token = (await post('/api/login', { email, password })).token; if (!token) throw new Error('sin sesión sintética')
  const browser = await chromium.launch(); const out = {}
  for (const [name, route] of [['mis-hojas', '/app/context/resumes'], ['hablar', '/app/talk'], ['arranque', '/app/onboarding']]) {
    const r = { pr: [], main: [] }
    for (let i = 0; i < RUNS; i++) for (const which of i % 2 ? ['main', 'pr'] : ['pr', 'main']) if (DISTS[which]) r[which].push(await load(browser, which, token, route, 'es'))
    out[name] = r; console.log(`${name}: PR mediana ${median(r.pr).toFixed(3)} [${r.pr.map((v) => v.toFixed(3)).join(' ')}]  main mediana ${median(r.main).toFixed(3)} [${r.main.map((v) => v.toFixed(3)).join(' ')}]`)
  }
  await browser.close()
  const bad = Object.entries(out).filter(([, r]) => median(r.pr) > 0.1 && median(r.pr) > median(r.main) + 0.005)
  console.log(bad.length ? 'FALLA: ' + bad.map(([n]) => n).join(', ') : 'OK: mediana ≤ 0,1 o no peor que main en las 3 pantallas'); process.exit(bad.length ? 1 : 0)
})().catch((e) => { console.error('ERROR', e); process.exit(1) })

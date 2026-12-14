// ES-458: comprobación en pantalla de /manifiesto con el texto real marcado (API simulada; sin datos reales, sin escrituras).
// Uso: (dev o preview en BASE)  PLAYWRIGHT_MODULE=<playwright> OUT=<carpeta de capturas> BASE=http://localhost:5458 node scripts/es458-check.cjs
// Recorre 1920/1440/1024/375 × claro/oscuro × movimiento normal/reducido × ES/EN (EN con y sin contentEn) y mide desbordes, títulos, estados y accesibilidad básica.
const fs = require('node:fs'); const path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const BASE = process.env.BASE || 'http://localhost:5458'; const OUT = process.env.OUT || path.join(__dirname, '..', 'es458-out')
fs.mkdirSync(OUT, { recursive: true })
const TEXT = fs.readFileSync(path.join(__dirname, '..', 'test', 'fixtures', 'manifiesto-v2.1-marcado.txt'), 'utf8')
const EN = process.env.ONLY_ES ? null : TEXT.replace('Manifiesto Ético: Autonomía', 'Ethical Manifesto (EN sample): Autonomy').replace('## Preámbulo', '## Preamble')
let failed = 0
const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'OK    ' : 'FALLA ') + msg) }

async function open(browser, { width, height = 900, dark, reduce, lang, en, full }) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: dark ? 'dark' : 'light', reducedMotion: reduce ? 'reduce' : 'no-preference' })
  const page = await ctx.newPage(); const errors = []
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()) }); page.on('pageerror', e => errors.push(String(e)))
  await page.route('**/api/manifest/active', r => r.fulfill({ json: { version: 'v3', content: TEXT, contentEn: en ? EN : null, publishedAt: '2026-12-14T15:00:00Z' } }))
  await page.route('**/api/**', r => r.request().url().includes('/manifest/active') ? r.fallback() : r.fulfill({ json: {} }))
  await page.addInitScript(l => { try { localStorage.setItem('elv_lang', l) } catch { /* nada */ } }, lang)
  await page.goto(BASE + '/manifiesto', { waitUntil: 'networkidle' })
  await page.waitForSelector('.mf-hero h1', { timeout: 15000 })
  await page.waitForTimeout(1500) // escena
  return { ctx, page, errors, full }
}

async function sweep(page) { // recorre la página para disparar las apariciones
  const h = await page.evaluate(() => document.documentElement.scrollHeight)
  for (let y = 0; y < h; y += 500) { await page.evaluate(v => window.scrollTo(0, v), y); await page.waitForTimeout(60) }
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(900)
}

;(async () => {
  const browser = await chromium.launch()
  const widths = (process.env.WIDTHS || '1920,1440,1024,375').split(',').map(Number)
  for (const width of widths) for (const dark of [false, true]) for (const reduce of [false, true]) for (const [lang, en] of [['es', false], ['en', true], ['en', false]]) {
    if (!process.env.ALL && (dark || reduce) && !(width === 1440 || width === 375)) continue
    const tag = `${width}-${dark ? 'osc' : 'cla'}-${reduce ? 'red' : 'mov'}-${lang}${lang === 'en' && !en ? 'sinEN' : ''}`
    const { ctx, page, errors } = await open(browser, { width, dark, reduce, lang, en })
    const m = await page.evaluate(() => {
      const h1 = document.querySelector('.mf-hero h1'); const lh = parseFloat(getComputedStyle(h1).lineHeight)
      const rect = el => el.getBoundingClientRect()
      return {
        overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        h1Lines: Math.round(rect(h1).height / lh), h1Words: h1.textContent,
        h1s: document.querySelectorAll('h1').length, h2: document.querySelectorAll('h2').length, h3: document.querySelectorAll('h3').length,
        hiddenRv: [...document.querySelectorAll('.rv')].filter(e => getComputedStyle(e).opacity === '0').length,
        keyDrawn: [...document.querySelectorAll('.mf-key')].filter(e => parseFloat(getComputedStyle(e).backgroundSize) > 0).length, keys: document.querySelectorAll('.mf-key').length,
        tableCards: getComputedStyle(document.querySelector('.mf-table tbody tr')).display, markers: /\*\*|==|\[ \]|____|^#|^>/m.test(document.querySelector('.mf-body').innerText),
        acc: [...document.querySelectorAll('.mf-acc__btn')].map(b => b.getAttribute('aria-expanded')), canvas: document.querySelectorAll('.mf-hero__scene svg').length === 6,
        bodyLang: document.querySelector('.mf-body').getAttribute('lang'), notice: !!document.querySelector('.lgv7-pill--draft'), tocLabel: (document.querySelector('.lgv7-toc__h') || {}).textContent,
      }
    })
    check(m.overflowX <= 0, `${tag}: sin scroll horizontal (${m.overflowX})`)
    check(m.h1s === 1 && m.h2 === 10 && m.h3 >= 4, `${tag}: 1 h1, 10 h2 (${m.h2}), h3 reales (${m.h3})`)
    check(!m.markers, `${tag}: sin marcadores visibles`)
    check(m.acc.join() === 'true,false,false,false', `${tag}: acordeón con el 1.º desplegado (${m.acc})`)
    check(m.canvas, `${tag}: la escena (6 capas SVG) está montada`)
    if (reduce) { await sweep(page); }
    const m2 = await page.evaluate(() => ({ hiddenRv: [...document.querySelectorAll('.rv')].filter(e => getComputedStyle(e).opacity === '0').length }))
    if (reduce) check(m2.hiddenRv === 0 && m.keyDrawn === m.keys, `${tag}: movimiento reducido: 0 ocultos (${m2.hiddenRv}) y ${m.keyDrawn}/${m.keys} frases dibujadas`)
    console.log(`      h1: «${m.h1Words}» ${m.h1Lines} línea(s) · tabla: ${m.tableCards} · lang cuerpo: ${m.bodyLang} · aviso: ${m.notice} · índice: ${m.tocLabel}`)
    if (!reduce) await sweep(page)
    if (!process.env.NO_SHOTS) {
      await page.screenshot({ path: path.join(OUT, `${tag}-portada.png`) })
      await page.screenshot({ path: path.join(OUT, `${tag}-completa.png`), fullPage: true })
    }
    check(errors.length === 0, `${tag}: sin errores de consola${errors.length ? ' → ' + errors[0] : ''}`)
    await ctx.close()
  }
  await browser.close(); console.log(failed ? `\n${failed} FALLA(S)` : '\nTODO OK'); process.exit(failed ? 1 : 0)
})()

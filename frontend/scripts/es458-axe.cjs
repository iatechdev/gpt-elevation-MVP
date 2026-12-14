// ES-458: axe (WCAG 2.x A/AA) y razón de contraste medida con píxeles reales detrás de los textos de la portada. Uso: PLAYWRIGHT_MODULE=<playwright> AXE=<axe.min.js> BASE=http://localhost:5458 node scripts/es458-axe.cjs
const fs = require('node:fs'); const path = require('node:path'); const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const BASE = process.env.BASE || 'http://localhost:5458'; const AXE = fs.readFileSync(process.env.AXE || path.join(path.dirname(require.resolve((process.env.PLAYWRIGHT_MODULE || 'playwright'))), '..', '..', 'axe-core', 'axe.min.js'), 'utf8')
const TEXT = fs.readFileSync(path.join(__dirname, '..', 'test', 'fixtures', 'manifiesto-v2.1-marcado.txt'), 'utf8')
const lum = ([r, g, b]) => { const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
let failed = 0; const ck = (ok, m) => { if (!ok) failed++; console.log((ok ? 'OK    ' : 'FALLA ') + m) }
;(async () => {
  const browser = await chromium.launch()
  for (const [width, scheme, lang] of [[1440, 'light', 'es'], [1440, 'light', 'en'], [1440, 'dark', 'es'], [375, 'light', 'es'], [375, 'dark', 'es'], [1024, 'light', 'es']]) {
    const ctx = await browser.newContext({ viewport: { width, height: width < 700 ? 812 : 900 }, colorScheme: scheme, reducedMotion: 'reduce' }); const p = await ctx.newPage(); const tag = `${width}-${scheme}-${lang}`
    await p.route('**/api/manifest/active', r => r.fulfill({ json: { version: 'v3', content: TEXT, contentEn: lang === 'en' ? TEXT : null, publishedAt: '2026-12-14T15:00:00Z' } }))
    await p.route('**/api/**', r => r.request().url().includes('manifest/active') ? r.fallback() : r.fulfill({ json: {} }))
    await p.addInitScript(l => localStorage.setItem('elv_lang', l), lang)
    await p.goto(BASE + '/manifiesto', { waitUntil: 'networkidle' }); await p.waitForSelector('.mf-hero h1'); await p.waitForTimeout(800)
    await p.evaluate(AXE); const v = await p.evaluate(() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }).then(r => r.violations.map(x => x.id + ' (' + x.impact + ') ×' + x.nodes.length + ' ' + x.nodes.slice(0, 7).map(n => n.target.join(' ') + ' ' + ((n.any[0] && n.any[0].message) || '').replace(/.*(?=has a contrast)/, '').slice(0, 70)).join(' | '))))
    ck(v.length === 0, `axe ${tag}: ${v.length ? v.join(' ; ') : '0 violaciones'}`)
    // píxeles reales detrás de cada texto de la portada (texto oculto, captura, muestreo)
    const els = await p.evaluate(() => [['eyebrow', '.mf-eyebrow'], ['h1', '.mf-hero h1'], ['lede', '.mf-lede'], ['pill', '.mf-hero .lgv7-pill']].map(([n, s]) => { const e = document.querySelector(s); const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { n, rect: [r.x, r.y, r.width, r.height], color: cs.color, size: parseFloat(cs.fontSize), bold: +cs.fontWeight >= 700, pillBg: n === 'pill' ? cs.backgroundColor : null } }))
    await p.addStyleTag({ content: '.mf-hero__txt{visibility:hidden!important}.mf-scroll{visibility:hidden!important}' }); await p.waitForTimeout(300)
    const png = (await p.screenshot()).toString('base64')
    const res = await p.evaluate(async ([png, els]) => { const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode(); const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const g = cv.getContext('2d'); g.drawImage(img, 0, 0); const sx = img.width / innerWidth
      return els.map(e => { const [x, y, w, h] = e.rect.map(v => v * sx); const px = []; for (let i = 0; i < 80; i++) { const d = g.getImageData(Math.max(0, Math.min(img.width - 1, Math.round(x + (w - 1) * Math.random()))), Math.max(0, Math.min(img.height - 1, Math.round(y + (h - 1) * Math.random()))), 1, 1).data; px.push([d[0], d[1], d[2]]) } return { ...e, px } }) }, [png, els])
    for (const e of res) { const m = e.color.match(/[\d.]+/g).map(Number); const fg = [m[0], m[1], m[2]]; let bgs = e.px
      if (e.pillBg && !/rgba\(0, 0, 0, 0\)/.test(e.pillBg)) { const q = e.pillBg.match(/[\d.]+/g).map(Number); bgs = [[q[0], q[1], q[2]]] }
      const min = Math.min(...bgs.map(b => ratio(fg, b))); const large = e.size >= 24 || (e.size >= 18.66 && e.bold); const need = large ? 3 : 4.5
      ck(min >= need, `contraste ${tag} ${e.n} (${e.size.toFixed(0)}px) mín ${min.toFixed(2)}:1 (≥${need})`) }
    await ctx.close()
  }
  await browser.close(); console.log(failed ? `\n${failed} FALLA(S)` : '\nTODO OK'); process.exit(failed ? 1 : 0)
})()

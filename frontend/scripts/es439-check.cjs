// ES-439: ancho completo del héroe y el cierre de la portada v7. Uso: BASE=... SHOTS=carpeta node scripts/es439-check.cjs (build con VITE_ENABLE_LANDING_V7=true).
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const BASE = process.env.BASE || 'http://127.0.0.1:4173'
let fails = 0
const ok = (cond, name) => { console.log(`${cond ? 'OK ' : 'FALLA '} ${name}`); if (!cond) fails++ }
;(async () => {
  const browser = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] })
  for (const lang of ['es', 'en']) for (const scheme of ['light', 'dark']) for (const width of [390, 768, 1024, 1440, 1920, 2560]) {
    const page = await browser.newPage({ viewport: { width, height: 1000 }, colorScheme: scheme, reducedMotion: 'reduce' })
    await page.addInitScript(l => localStorage.setItem('elv_lang', l), lang)
    await page.route('**/api/**', r => r.fulfill({ status: 404, contentType: 'application/json', body: '{}' }))
    await page.goto(BASE + '/'); await page.waitForSelector('.v7-final'); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(500)
    const m = await page.evaluate(() => {
      const box = s => { const r = document.querySelector(s).getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width) } }
      return { vw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth, hero: box('.v7-hero'), final: box('.v7-final'), head: box('.cg-header'), h1: box('#v7-title'), eyebrow: box('.v7-eyebrow'), bar: box('.v7-herobar'), sec: box('#como-funciona'), fh: box('.v7-final h2') }
    })
    const tag = `${lang} ${scheme} ${width}`
    ok(m.sw <= m.vw, `${tag} sin desplazamiento horizontal`)
    if (width > 900) {
      const col = Math.max(16, (m.vw - 1240) / 2)
      ok(m.hero.l === 0 && m.hero.r === m.vw && m.final.l === 0 && m.final.r === m.vw, `${tag} héroe y cierre de borde a borde (${m.hero.l}-${m.hero.r}/${m.vw})`)
      ok([m.eyebrow.l, m.bar.l, m.sec.l, m.fh.l].every(l => Math.abs(l - col) <= 1) && Math.abs(m.bar.r - (m.vw - col)) <= 1, `${tag} contenido en la columna (${col}: ${m.eyebrow.l},${m.bar.l},${m.sec.l},${m.fh.l})`)
      ok(m.eyebrow.t > m.head.b, `${tag} la cabecera no tapa el texto (${m.head.b} < ${m.eyebrow.t})`)
    } else ok(m.hero.l === 16 && m.hero.r === m.vw - 16, `${tag} como antes: margen de 16 px`)
    if (process.env.SHOTS && [390, 1440, 1920, 2560, 1024].includes(width) && (lang === 'es' || width === 1440)) await page.screenshot({ path: `${process.env.SHOTS}/v7-${lang}-${scheme}-${width}.png` })
    await page.close()
  }
  await browser.close()
  console.log(fails ? `${fails} fallas` : 'todo OK'); process.exit(fails ? 1 : 0)
})()

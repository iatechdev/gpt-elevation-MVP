// ES-458: desplazamiento y CPU en reposo con CPU limitada (CDP), /manifiesto frente a /privacidad (referencia) en la MISMA compilación. API simulada.
// Uso: servir una compilación de producción (vite preview) y: PLAYWRIGHT_MODULE=<playwright> BASE=http://localhost:4458 RATE=4 node scripts/es458-perf.cjs
const fs = require('node:fs'); const path = require('node:path'); const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const BASE = process.env.BASE || 'http://localhost:4458'; const RATE = Number(process.env.RATE || 4)
const TEXT = fs.readFileSync(path.join(__dirname, '..', 'test', 'fixtures', 'manifiesto-v2.1-marcado.txt'), 'utf8')
const metric = async (cdp, name) => (await cdp.send('Performance.getMetrics')).metrics.find(m => m.name === name).value
const task = cdp => metric(cdp, 'TaskDuration')
const ROUTES = (process.env.ROUTES || 'manifiesto,privacidad,manifiesto').split(',').map(r => '/' + r); const MODES = process.env.MOBILE_ONLY ? [['móvil 375', true]] : [['móvil 375', true], ['escritorio 1440', false]]
;(async () => {
  const browser = await chromium.launch()
  for (const [label, mobile] of MODES) for (const route of ROUTES) {
    const ctx = await browser.newContext({ viewport: mobile ? { width: 375, height: 812 } : { width: 1440, height: 900 }, ...(mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) }); const page = await ctx.newPage()
    await page.route('**/api/manifest/active', r => r.fulfill({ json: { version: 'v3', content: TEXT, contentEn: null, publishedAt: '2026-12-14T15:00:00Z' } }))
    await page.route('**/api/**', r => r.request().url().includes('manifest/active') ? r.fallback() : r.fulfill({ json: {} }))
    const cdp = await ctx.newCDPSession(page); await cdp.send('Performance.enable')
    await page.goto(BASE + route, { waitUntil: 'networkidle' }); if (process.env.INJECT) await page.addStyleTag({ content: process.env.INJECT }); if (process.env.JS) await page.evaluate(process.env.JS); await page.waitForTimeout(1500); await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE })
    const t0 = await task(cdp), r0 = await metric(cdp, 'RecalcStyleDuration'), l0 = await metric(cdp, 'LayoutDuration'), s0 = await metric(cdp, 'ScriptDuration')
    const res = await page.evaluate(async () => {
      const lt = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => lt.push(e.duration))).observe({ type: 'longtask', buffered: true }) } catch { /* nada */ }
      const H = document.documentElement.scrollHeight - innerHeight, frames = []; let last = performance.now(), y = 0; const step = H / (8 * 60)
      await new Promise(done => { const tick = t => { frames.push(t - last); last = t; y += step; window.scrollTo(0, y); if (y < H) requestAnimationFrame(tick); else done() }; requestAnimationFrame(tick) })
      const total = frames.reduce((a, b) => a + b, 0)
      return { fps: frames.length / (total / 1000), long: frames.filter(f => f > 50).length, n: frames.length, worst: Math.max(...frames), lt: lt.reduce((a, b) => a + b, 0), H }
    })
    const cpu = (await task(cdp)) - t0
    console.log(`${label} CPU×${RATE} ${route}: ${res.fps.toFixed(1)} fps · fotogramas >50 ms ${res.long}/${res.n} · peor ${res.worst.toFixed(0)} ms · tareas largas ${(res.lt / 1000).toFixed(2)} s · CPU del hilo ${cpu.toFixed(2)} s (estilo ${((await metric(cdp, 'RecalcStyleDuration')) - r0).toFixed(2)} · layout ${((await metric(cdp, 'LayoutDuration')) - l0).toFixed(2)} · script ${((await metric(cdp, 'ScriptDuration')) - s0).toFixed(2)}) · alto ${res.H}px`)
    if (process.env.NOIDLE) { await ctx.close(); continue }
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(1500)
    const i0 = await task(cdp); await page.waitForTimeout(10000); const idle = (await task(cdp)) - i0
    console.log(`      quieta 10 s en reposo: CPU ${(idle / 10 * 100).toFixed(1)} %`)
    await ctx.close()
  }
  await browser.close()
})()

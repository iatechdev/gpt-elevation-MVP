// Comprobación de la maqueta de anchos. Uso: node check.cjs (Playwright en C:/Users/Usuario/tools; axe opcional en AXE_PATH)
const path = require('path'), fs = require('fs'); const { chromium } = require(process.env.PW_PATH || 'C:/Users/Usuario/tools/playwright/node_modules/playwright')
let Axe = null; try { const m = require(process.env.AXE_PATH); Axe = m.default || m.AxeBuilder || m } catch (e) {}
const url = 'file:///' + path.join(__dirname, 'portada-anchos.html').split(path.sep).join('/'); const out = path.join(__dirname, 'capturas'); fs.mkdirSync(out, { recursive: true })
const VPS = [[1920, 1200], [1920, 960], [1440, 900], [1366, 768], [1280, 800], [1024, 768], [768, 1024], [390, 844]]
const bad = []; const widths = []; let scenes = 0, axeRuns = 0
;(async () => {
  const b = await chromium.launch()
  for (const [w, h] of VPS) for (const lang of ['es', 'en']) {
    const c = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' }); const p = await c.newPage(); const id = w + 'x' + h + ' ' + lang
    p.on('pageerror', e => bad.push(id + ' js ' + e.message)); await p.addInitScript(l => localStorage.setItem('v7_lang', l), lang); await p.goto(url); await p.waitForTimeout(300); scenes++
    const m = await p.evaluate(() => {
      const box = s => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width)] }
      const tall = s => Math.round(document.querySelector(s).getBoundingClientRect().height)
      const long = [...document.querySelectorAll('#app p')].filter(e => e.offsetParent && e.getBoundingClientRect().width / parseFloat(getComputedStyle(e).fontSize) > 46 && e.textContent.length > 90).length
      const bar = document.getElementById('bar').getBoundingClientRect().height
      return { ov: document.documentElement.scrollWidth - innerWidth, head: box('.hd .wrap'), sec: box('#que'), demoSec: box('#demo'), rec: box('#recorrido'), foot: box('.ft .wrap'), final: box('.final .wrap'), hero: box('.herotxt')[0], heroH: tall('.hero6') + Math.round(bar), demoH: tall('#demo'), boxH: tall('.demo'), long, small: [...document.querySelectorAll('#app button, #app summary')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.height < 43.5 || r.width < 43.5) }).length }
    })
    const ref = m.sec.join(); ['head', 'demoSec', 'rec', 'foot', 'final'].forEach(k => { if (m[k].join() !== ref) bad.push(`${id} ${k} ${m[k]} distinto de ${ref}`) }); if (m.hero !== m.sec[0]) bad.push(id + ' texto del héroe no alineado ' + m.hero + '/' + m.sec[0])
    if (m.ov > 0) bad.push(id + ' desborde ' + m.ov); if (m.long) bad.push(id + ' líneas largas ' + m.long); if (m.small) bad.push(id + ' botones pequeños ' + m.small)
    if (lang === 'es') widths.push(`${w}x${h}: contenido ${m.sec[1]} px (margen ${m.sec[0]}) · héroe+barra ${m.heroH} · demostración ${m.demoH} (caja ${m.boxH})`)
    // Tú decides
    await p.click('[data-step="2"]'); const cur = await p.getAttribute('[aria-current="step"]', 'data-step'); const dis = await p.isDisabled('[data-nav="next"]'); if (cur !== '2' || !dis) bad.push(id + ' el paso 3 no abre o no bloquea Siguiente ' + cur + ' ' + dis)
    await p.click('[data-dec="yes"]'); if (await p.isDisabled('[data-nav="next"]') || !(await p.$('.res'))) bad.push(id + ' Sí no muestra resultado'); await p.click('[data-j="5"]'); if (await p.getAttribute('[data-j="5"]', 'aria-expanded') !== 'true') bad.push(id + ' panel no abre')
    if (Axe && lang === 'es') { axeRuns++; const r = await new Axe({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).include('#app').analyze(); r.violations.forEach(v => bad.push(id + ' axe ' + v.id + ' ' + v.nodes[0].target.join(' '))) }
    if (lang === 'es') { await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(200); await p.screenshot({ path: path.join(out, `${w}x${h}-pagina.jpg`), type: 'jpeg', quality: 45, fullPage: true })
      if (w >= 1366) { await p.screenshot({ path: path.join(out, `${w}x${h}-inicio.jpg`), type: 'jpeg', quality: 55 }); await p.evaluate(() => document.getElementById('demo').scrollIntoView()); await p.waitForTimeout(200); const dm = await p.evaluate(() => Math.round(document.querySelector('.demo').getBoundingClientRect().height)); widths.push(w + 'x' + h + ' demostración en el paso 3 con respuesta: caja ' + dm + ' px'); await p.screenshot({ path: path.join(out, `${w}x${h}-demo.jpg`), type: 'jpeg', quality: 55 }) } }
    await c.close()
  }
  // animaciones
  const p = await b.newPage({ viewport: { width: 1920, height: 960 } }); await p.addInitScript(() => localStorage.setItem('v7_lang', 'es')); await p.goto(url); await p.evaluate(() => document.getElementById('demo').scrollIntoView())
  await p.click('[data-step="2"]'); await p.waitForTimeout(400); const snap = () => p.evaluate(() => { const t = Scene.live.find(x => x.reach.x > 0 && x.reach.x < .4); return { p: t.p, s: t.snapshot() } })
  const a = await snap(); await p.click('[data-dec="yes"]'); await p.waitForTimeout(350); const mid = await snap(); await p.waitForTimeout(3500); const z = await snap()
  if (!(a.p === 0 && mid.p > 0.05 && mid.p < z.p && z.p > 0.55)) bad.push(`la montaña no sube de forma progresiva: ${a.p} ${mid.p} ${z.p}`)
  await p.screenshot({ path: path.join(out, 'demo-si.jpg'), type: 'jpeg', quality: 55 })
  await p.evaluate(() => document.getElementById('recorrido').scrollIntoView()); await p.waitForTimeout(300); const l0 = await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.profile .ln')).strokeDashoffset)); await p.waitForTimeout(2500); const l1 = await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.profile .ln')).strokeDashoffset))
  if (!(l0 > l1 && l1 < 0.02)) bad.push(`la línea del recorrido no se dibuja: ${l0} → ${l1}`)
  const rm = await (await b.newContext({ reducedMotion: 'reduce', viewport: { width: 1920, height: 960 } })).newPage(); await rm.goto(url); await rm.waitForTimeout(400); const f0 = await rm.evaluate(() => Scene.live.reduce((n, t) => n + t.frames, 0)); await rm.waitForTimeout(900); const f1 = await rm.evaluate(() => Scene.live.reduce((n, t) => n + t.frames, 0)); if (f0 !== f1) bad.push('con movimiento reducido sigue dibujando ' + f0 + '→' + f1)
  await b.close(); console.log(widths.join('\n')); console.log(`escenas ${scenes} · axe ${axeRuns} · fallos ${bad.length}`); bad.slice(0, 40).forEach(x => console.log(' -', x))
})()

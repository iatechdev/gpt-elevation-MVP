// Comprobaciones: primera pantalla completa, ningún texto sobre un dibujo, una acción principal, desbordes, táctil, axe, paso 3, movimiento reducido, letra grande. Capturas en capturas/.
const path = require('path'), fs = require('fs'); const { chromium } = require('C:/Users/Usuario/tools/playwright/node_modules/playwright')
const Ax = require('C:/Users/Usuario/Documents/gpt-elevation-MVP/.claude/worktrees/funny-napier-5893e2/e2e/node_modules/@axe-core/playwright'); const Axe = Ax.default || Ax.AxeBuilder || Ax
const url = 'file:///' + path.join(__dirname, 'portada.html').split(path.sep).join('/'); const out = path.join(__dirname, 'capturas'); fs.mkdirSync(out, { recursive: true })
const VPS = [[1920, 1200], [1920, 960], [1366, 768], [1280, 600], [1024, 768], [390, 844], [320, 700]]; const bad = []; const big = []; let n = 0
;(async () => {
  const b = await chromium.launch()
  for (const [w, h] of VPS) for (const lang of ['es', 'en']) for (const theme of ['light', 'dark']) for (const large of [false, true]) {
    if (large && theme === 'dark') continue
    const c = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme, hasTouch: w < 500, reducedMotion: 'reduce' }); const p = await c.newPage(); const id = `${w}x${h} ${lang} ${theme}${large ? ' letra-grande' : ''}`; n++
    p.on('pageerror', e => bad.push(id + ' js ' + e.message)); await p.goto(url + '?lang=' + lang); if (large) await p.addStyleTag({ content: 'html{font-size:22px!important}' }); await p.waitForTimeout(250)
    const m = await p.evaluate(() => {
      const R = e => e.getBoundingClientRect(); const hit = (a, z) => a.left < z.right - 1 && z.left < a.right - 1 && a.top < z.bottom - 1 && z.top < a.bottom - 1
      const cv = [...document.querySelectorAll('canvas')].map(R); const over = []
      const walk = document.createTreeWalker(document.getElementById('app'), NodeFilter.SHOW_TEXT)
      while (walk.nextNode()) { const t = walk.currentNode; if (!t.textContent.trim() || t.parentElement.closest('.nav') || (t.parentElement.closest('details:not([open])') && !t.parentElement.closest('summary'))) continue; const r = document.createRange(); r.selectNodeContents(t); for (const q of r.getClientRects()) if (q.width && cv.some(k => hit(q, k))) over.push(t.textContent.trim().slice(0, 30)) }
      const first = ['.hero h1', '.sentence', '.hero .pilot', '.hero .btn', '.hero .limits', '.hero .frame', '.hero .legend'].filter(s => { const r = R(document.querySelector(s)); return r.bottom > innerHeight + 1 })
      return { over, first, frame: Math.round(R(document.querySelector('.hero .frame')).height), ov: document.documentElement.scrollWidth - innerWidth, primary: document.querySelectorAll('.hero .btn').length, crear: /Crear cuenta|Create account/.test(document.getElementById('app').textContent), cursor: /cursor/i.test(document.querySelector('.hero').textContent), miss: document.getElementById('app').textContent.includes('⚠'), small: [...document.querySelectorAll('#app button, #app summary, #app .btn, #app .lnk')].filter(e => { const r = R(e); return r.width && (r.height < 43.5 || r.width < 43.5) }).length }
    })
    if (m.over.length) bad.push(id + ' texto sobre dibujo: ' + m.over.slice(0, 3)); if (m.ov > 0) bad.push(id + ' desborde ' + m.ov); if (m.primary !== 1) bad.push(id + ' acciones principales ' + m.primary); if (m.crear) bad.push(id + ' aparece Crear cuenta'); if (m.cursor) bad.push(id + ' habla de cursor'); if (m.miss) bad.push(id + ' texto sin clave'); if (m.small) bad.push(id + ' táctil ' + m.small)
    if (m.first.length) (large ? big : bad).push(id + ' primera pantalla incompleta: ' + m.first.join(' ')); if (!large && m.frame < 95) bad.push(id + ' dibujo muy bajo ' + m.frame)
    if (!large && lang === 'es') { await p.screenshot({ path: path.join(out, `${theme}-${w}x${h}-1.jpg`), type: 'jpeg', quality: 65 }) }
    await p.click('[data-step="2"]'); if (!(await p.$('[data-dec="yes"]')) || !(await p.isDisabled('[data-nav="next"]'))) bad.push(id + ' paso 3'); await p.click('[data-dec="yes"]'); if (await p.isDisabled('[data-nav="next"]')) bad.push(id + ' siguiente bloqueado')
    if (!large) { const r = await new Axe({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze(); r.violations.forEach(v => bad.push(id + ' axe ' + v.id + ' ' + v.nodes[0].target.join(' '))) }
    if (!large && lang === 'es' && [[1920, 960], [1366, 768], [390, 844]].some(v => v[0] === w && v[1] === h)) await p.screenshot({ path: path.join(out, `${theme}-${w}x${h}-pagina.jpg`), type: 'jpeg', quality: 50, fullPage: true })
    await c.close()
  }
  await b.close(); console.log(`escenas ${n} · fallos ${bad.length}`); bad.slice(0, 30).forEach(x => console.log(' -', x)); console.log('letra grande, primera pantalla incompleta en ' + big.length + ':'); big.slice(0, 8).forEach(x => console.log('   ', x))
})()

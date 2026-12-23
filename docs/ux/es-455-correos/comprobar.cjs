// Comprueba cada correo en móvil y escritorio, claro y oscuro, y con las imágenes bloqueadas; y la página de revisión. Capturas en capturas/.
const path = require('path'), fs = require('fs'); const { chromium } = require('C:/Users/Usuario/tools/playwright/node_modules/playwright')
const Ax = require('C:/Users/Usuario/Documents/gpt-elevation-MVP/.claude/worktrees/funny-napier-5893e2/e2e/node_modules/@axe-core/playwright'); const Axe = Ax.default || Ax.AxeBuilder || Ax
const u = f => 'file:///' + path.join(__dirname, 'salida', f).split(path.sep).join('/'); const out = path.join(__dirname, 'capturas'); fs.mkdirSync(out, { recursive: true })
const bad = []; let n = 0
;(async () => { const b = await chromium.launch()
  for (const t of ['invitacion', 'contrasena']) for (const l of ['es', 'en']) for (const [w, h] of [[390, 844], [320, 700], [900, 1000]]) for (const theme of ['light', 'dark']) for (const noimg of [false, true]) {
    const c = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme, deviceScaleFactor: w === 390 ? 2 : 1 }); const p = await c.newPage(); const id = `${t}-${l} ${w} ${theme}${noimg ? ' sin-imagen' : ''}`; n++
    await p.goto(u(`${t}-${l}.html`)); if (noimg) await p.evaluate(() => document.querySelectorAll('img').forEach(i => i.src = 'bloqueada.jpg')); await p.waitForTimeout(150)
    const m = await p.evaluate(() => { const bt = document.querySelector('.btn').getBoundingClientRect(); return { ov: document.documentElement.scrollWidth - innerWidth, bh: Math.round(bt.height), bw: Math.round(bt.width), btop: Math.round(bt.bottom), tiny: [...document.querySelectorAll('p,div,a,h1,span')].filter(e => e.offsetHeight && parseFloat(getComputedStyle(e).fontSize) < 12).length } })
    if (m.ov > 0) bad.push(id + ' desborde ' + m.ov); if (m.bh < 44) bad.push(id + ' botón bajo ' + m.bh); if (m.tiny) bad.push(id + ' texto pequeño')
    const r = await new Axe({ page: p }).withRules(['color-contrast']).analyze(); r.violations.forEach(v => bad.push(id + ' contraste ' + v.nodes.map(x => x.target.join(' ')).slice(0, 2)))
    if (l === 'es' && ((w === 390 && !noimg) || (w === 390 && noimg && theme === 'light') || (w === 900 && theme === 'light' && !noimg))) await p.screenshot({ path: path.join(out, `${t}-${w}-${theme}${noimg ? '-sin-imagen' : ''}.png`), fullPage: true })
    if (l === 'en' && w === 390 && theme === 'light' && !noimg) await p.screenshot({ path: path.join(out, `${t}-390-en.png`), fullPage: true })
    await c.close() }
  for (const theme of ['light', 'dark']) { const c = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: theme, deviceScaleFactor: 2 }); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(u('vista.html')); await p.waitForTimeout(300)
    for (const [k, v] of [['t', 'invitacion'], ['t', 'contrasena']]) for (const l of ['es', 'en']) { await p.click(`[data-k=${k}][data-v=${v}]`); await p.click(`[data-k=l][data-v=${l}]`); n++
      const m = await p.evaluate(() => ({ ov: document.documentElement.scrollWidth - innerWidth, shown: document.querySelectorAll('.panel:not([hidden])').length, img: [...document.querySelectorAll('.panel:not([hidden]) img')].every(i => i.naturalWidth > 0) }))
      if (m.ov > 0 || m.shown !== 1 || !m.img) bad.push(`vista ${v} ${l} ${theme} ${JSON.stringify(m)}`)
      const r = await new Axe({ page: p }).withRules(['color-contrast']).analyze(); r.violations.forEach(x => bad.push(`vista ${v} ${l} ${theme} contraste ${x.nodes[0].target.join(' ')}`)) }
    if (errs.length) bad.push('vista js ' + errs); await p.click('[data-v=invitacion]'); await p.click('[data-k=l][data-v=es]'); await p.screenshot({ path: path.join(out, `vista-movil-${theme}.png`) }); await c.close() }
  await b.close(); console.log('escenas', n, 'fallos', bad.length); bad.slice(0, 20).forEach(x => console.log(' -', x)) })()

// Barrido de la maqueta de páginas legales: axe (contraste real sobre fondos lisos), desbordes, táctil, errores, textos sin clave, huecos presentes. Capturas en capturas/.
const path = require('path'), fs = require('fs'); const { chromium } = require('C:/Users/Usuario/tools/playwright/node_modules/playwright')
const Ax = require('C:/Users/Usuario/Documents/gpt-elevation-MVP/.claude/worktrees/funny-napier-5893e2/e2e/node_modules/@axe-core/playwright'); const Axe = Ax.default || Ax.AxeBuilder || Ax
const url = 'file:///' + path.join(__dirname, 'paginas-legales.html').split(path.sep).join('/'); const out = path.join(__dirname, 'capturas'); fs.mkdirSync(out, { recursive: true })
const VPS = [[1920, 1200], [1920, 960], [1366, 768], [1280, 600], [1024, 768], [768, 1024], [390, 844], [320, 700]]
const SCN = [['privacidad', 'borrador'], ['privacidad', 'completo'], ['terminos', 'borrador'], ['terminos', 'completo'], ['manifiesto', 'borrador']]
const bad = []; let n = 0
;(async () => { const b = await chromium.launch()
  for (const [w, h] of VPS) for (const [page, state] of SCN) for (const lang of ['es', 'en']) for (const theme of ['light', 'dark']) for (const large of [false, true]) {
    if (large && !(w === 1366 || w === 390)) continue; if (large && theme === 'dark') continue
    const tag = `${w}x${h} ${page}/${state} ${lang} ${theme}${large ? ' letra-grande' : ''}`; n++
    const c = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme, hasTouch: w < 500, reducedMotion: 'reduce' }); const p = await c.newPage(); p.on('pageerror', e => bad.push(tag + ' js ' + e.message))
    await p.goto(`${url}?page=${page}&state=${state}&lang=${lang}`); if (large) await p.addStyleTag({ content: 'html{font-size:22px!important}' }); await p.waitForTimeout(250)
    const m = await p.evaluate(() => { const R = e => e.getBoundingClientRect(); return { ov: document.documentElement.scrollWidth - innerWidth, miss: document.getElementById('app').textContent.includes('⚠'), small: [...document.querySelectorAll('#app a, #app button, #app summary')].filter(e => { const r = R(e); return r.width && getComputedStyle(e).display !== 'inline' && (r.height < 43.5 || r.width < 43.5) }).map(e => e.tagName + ':' + e.textContent.trim().slice(0, 18)), todos: document.querySelectorAll('.todo').length, slots: document.querySelectorAll('.slot').length, line: (() => { const a = document.querySelector('.art p'); return a ? Math.round(R(a).width / parseFloat(getComputedStyle(a).fontSize) * 1.9) : 0 })() } })
    if (m.ov > 0) bad.push(tag + ' desborde ' + m.ov); if (m.miss) bad.push(tag + ' texto sin clave'); if (m.small.length) bad.push(tag + ' táctil ' + m.small.slice(0, 3)); if (state === 'borrador' && page !== 'manifiesto' && !m.todos) bad.push(tag + ' sin huecos'); if (state === 'completo' && page !== 'manifiesto' && (m.todos || !m.slots)) bad.push(tag + ' estado completo mal')
    if (!large) { const r = await new Axe({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze(); r.violations.forEach(v => bad.push(tag + ' axe ' + v.id + ' ' + v.nodes[0].target.join(' ').slice(0, 60))) }
    const cap = (nm, full) => p.screenshot({ path: path.join(out, nm + '.jpg'), type: 'jpeg', quality: full ? 45 : 65, fullPage: !!full })
    if (lang === 'es' && theme === 'light' && !large && [[1920, 960], [390, 844]].some(v => v[0] === w && v[1] === h)) { await cap(`${w}-${page}-${state}`); if (page !== 'manifiesto') await cap(`${w}-${page}-${state}-completa`, true) }
    if (lang === 'en' && theme === 'dark' && !large && [[1920, 960], [390, 844]].some(v => v[0] === w && v[1] === h)) await cap(`${w}-${page}-${state}-EN-noche`)
    if (lang === 'es' && theme === 'light' && large && w === 390 && state === 'borrador') await cap(`${w}-${page}-letra-grande`)
    await c.close() }
  await b.close(); console.log('escenas', n, 'fallos', bad.length); bad.slice(0, 30).forEach(x => console.log(' -', x)) })()

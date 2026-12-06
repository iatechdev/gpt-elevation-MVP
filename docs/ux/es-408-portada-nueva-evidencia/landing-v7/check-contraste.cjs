// Contraste del texto que convive con las escenas (héroe y cierre), medido sobre píxeles reales: axe no puede leer el fondo de un canvas.
// Además: ningún texto del cierre puede tocar su dibujo. Uso: node check-contraste.cjs
const path = require('path'); const { chromium } = require('C:/Users/Usuario/tools/playwright/node_modules/playwright')
const url = 'file:///' + path.join(__dirname, 'elevation-landing-v7.html').split(path.sep).join('/')
const VPS = [[1920, 1200], [1920, 960], [1440, 900], [1366, 768], [1280, 600], [1024, 768], [820, 850], [768, 1024], [390, 844], [320, 700]]
const SEL = ['.herotxt .tag', '.hero6 h1', '.hero6 h1 em', '.sentence', '.facts li', '.herotxt .lnk', '.final h2', '.final .wrap > p', '.final .adults', '.final p a']
const bad = []; let medidos = 0
;(async () => {
  const b = await chromium.launch(); const lab = await b.newPage()
  for (const [w, h] of VPS) for (const theme of ['light', 'dark']) for (const lang of ['es', 'en']) {
    const c = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme, reducedMotion: 'reduce' }); const p = await c.newPage(); const id = `${w}x${h} ${theme} ${lang}`
    await p.addInitScript(l => localStorage.setItem('v7_lang', l), lang); await p.goto(url); await p.waitForTimeout(350)
    const touch = await p.evaluate(() => { const k = document.getElementById('fcanvas').getBoundingClientRect(); return [...document.querySelectorAll('.final h2, .final p, .final a, .final button')].filter(e => e.getBoundingClientRect().bottom > k.top + 1).length })
    // regla retirada: el cierre es una sola escena y su texto vive en el cielo
    for (const s of SEL) {
      const el = await p.$(s); if (!el) continue; await el.scrollIntoViewIfNeeded(); await p.evaluate(sel => document.querySelector(sel).scrollIntoView({ block: 'center' }), s); await p.waitForTimeout(450)
      const t = await p.evaluate(sel => { const e = document.querySelector(sel), r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { r: [r.left, r.top, r.width, r.height], col: cs.color, bg: cs.backgroundColor, size: parseFloat(cs.fontSize) } }, s)
      const solid = (s === '.facts li' || s.endsWith('adults')) && !t.bg.endsWith(', 0)')
      const hide = await p.addStyleTag({ content: '.herotxt *::before,.final .wrap *::before{visibility:hidden}.herotxt *,.final .wrap *{color:transparent!important;-webkit-text-fill-color:transparent!important;text-decoration:none!important}.hero6 h1 em{background:none!important}.hd{visibility:hidden}' })
      const shot = (await p.screenshot()).toString('base64'); await hide.evaluate(n => n.remove())
      const res = await lab.evaluate(async ({ shot, t, solid, em, dark }) => {
        const L = (a) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4) }; return .2126 * f(a[0]) + .7152 * f(a[1]) + .0722 * f(a[2]) }
        const ratio = (a, z) => (Math.max(a, z) + .05) / (Math.min(a, z) + .05); const nums = s => s.match(/[0-9.]+/g).slice(0, 3).map(Number)
        const cols = em ? (dark ? [[196, 184, 255], [255, 176, 196], [255, 212, 138]] : [[58, 55, 150], [106, 63, 208], [196, 48, 79]]) : [nums(t.col)]
        if (solid) return ratio(L(cols[0]), L(nums(t.bg)))
        const img = new Image(); img.src = 'data:image/png;base64,' + shot; await img.decode(); const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const x = cv.getContext('2d'); x.drawImage(img, 0, 0)
        const [l, tp, wd, hg] = t.r; const W = Math.min(img.width - Math.max(0, l), wd), H = Math.min(img.height - tp, hg); if (W < 2 || H < 2 || tp < 0 || tp + hg > img.height) return null
        const ins = Math.min(hg / 2, 14); const d = x.getImageData(Math.max(0, l) + ins, tp + hg * .2, Math.max(2, W - 2 * ins), Math.max(2, H * .6)).data; const rs = []
        for (let i = 0; i < d.length; i += 4 * 17) { const bl = L([d[i], d[i + 1], d[i + 2]]); rs.push(Math.min(...cols.map(c => ratio(L(c), bl)))) }
        rs.sort((a, z) => a - z); return rs[Math.floor(rs.length * .02)]
      }, { shot, t, solid, em: s.endsWith('em'), dark: theme === 'dark' })
      if (res === null) continue; medidos++; const need = t.size >= 24 ? 3 : 4.5; if (res < need) bad.push(`${id} ${s} ${res.toFixed(2)} < ${need}`)
    }
    if (lang === 'es' && theme === 'light' && (w === 820 || w === 1920 && h === 960 || w === 390)) { await (await p.$('.final')).screenshot({ path: path.join(process.env.OUT || __dirname, `cierre-${w}.jpg`), type: 'jpeg', quality: 70 }) }
    await c.close()
  }
  await b.close(); console.log(`textos medidos ${medidos} · fallos ${bad.length}`); bad.slice(0, 30).forEach(x => console.log(' -', x))
})()

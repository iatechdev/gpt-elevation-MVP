// Barrido de la maqueta del héroe: contraste medido sobre píxeles reales, solapes con la barra de control, desbordes y capturas.
const path = require('path'), fs = require('fs'); const { chromium } = require('C:/Users/Usuario/tools/playwright/node_modules/playwright')
const url = 'file:///' + path.join(__dirname, 'heroe.html').split(path.sep).join('/'); const out = path.join(__dirname, 'capturas'); fs.mkdirSync(out, { recursive: true })
const MODE = process.argv[2] || 'a'
const VPS = [[1920, 1200], [1920, 960], [1920, 800], [1440, 900], [1366, 768], [1366, 640], [1280, 800], [1280, 600], [1024, 768], [768, 1024], [390, 844], [390, 667]]
const SEL = ['.herotxt .tag', '.hero6 h1', '.hero6 h1 em', '.sentence', '.herotxt .btn--ghost', '.adults']
const bad = []; let scenes = 0; const worst = {}
;(async () => {
  const b = await chromium.launch(); const lab = await b.newPage()
  for (const [w, h] of VPS) for (const theme of ['light', 'dark']) for (const lang of ['es', 'en']) for (const big of [false, true]) {
    if (big && !(w === 1366 && h === 768) && !(w === 1920 && h === 960) && !(w === 390 && h === 844)) continue
    const c = await b.newContext({ viewport: { width: w, height: h }, colorScheme: theme, reducedMotion: 'reduce' }); const p = await c.newPage(); const id = [w + 'x' + h, theme, lang, big ? 'letra-grande' : ''].join(' ')
    p.on('pageerror', e => bad.push(id + ' js ' + e.message)); await p.addInitScript(l => localStorage.setItem('v7_lang', l), lang); await p.goto(url + '?hero=' + MODE); if (big) await p.addStyleTag({ content: 'html{font-size:22px!important}' }); await p.waitForTimeout(350)
    for (const stage of [0, 1, 2]) {
      await p.click(`[data-stage="${stage}"]`); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(950); scenes++
      const m = await p.evaluate(SEL => {
        const R = e => e.getBoundingClientRect(); const hit = (a, z) => a.left < z.right && z.left < a.right && a.top < z.bottom && z.top < a.bottom
        const bar = R(document.querySelector('.barbox')); const over = [...document.querySelectorAll('.lbl, .herotxt > *, .gauge')].filter(e => +getComputedStyle(e).opacity > .5 && R(e).width && hit(R(e), bar)).map(e => e.className)
        const texts = SEL.map(s => { const e = document.querySelector(s); if (!e) return null; const cs = getComputedStyle(e); const r = R(e); const col = s.endsWith('em') ? null : cs.color; const bg = cs.backgroundColor; return { s, r: [r.left, r.top, r.width, r.height], col, bg, solid: s.includes("btn") || s === ".adults" && !bg.endsWith(", 0)"), size: parseFloat(cs.fontSize) } }).filter(Boolean)
        return { over, ov: document.documentElement.scrollWidth - innerWidth, texts }
      }, SEL)
      if (m.over.length) bad.push(`${id} etapa ${stage}: la barra tapa ${m.over.join(', ')}`); if (m.ov > 0) bad.push(id + ' desborde ' + m.ov)
      // fondo real detrás de cada texto: se oculta el texto y se leen los píxeles
      const hide = await p.addStyleTag({ content: '.herotxt *::before{visibility:hidden}.herotxt *{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important}.hero6 h1 em{background:none!important}' })
      const shot = (await p.screenshot()).toString('base64'); await hide.evaluate(n => n.remove())
      const ratios = await lab.evaluate(async ({ shot, texts, dark }) => {
        const img = new Image(); img.src = 'data:image/png;base64,' + shot; await img.decode(); const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const x = cv.getContext('2d'); x.drawImage(img, 0, 0)
        const L = (r, g, bl) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4) }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(bl) }
        return texts.map(t => {
          const cols = t.col ? [t.col.match(/[\d.]+/g).slice(0, 3).map(Number)] : (dark ? [[196, 184, 255], [255, 176, 196], [255, 212, 138]] : [[58, 55, 150], [106, 63, 208], [196, 48, 79]])
          const [l, tp, wd, hg] = t.r; const W = Math.min(img.width - l, wd), H = Math.min(img.height - tp, hg); if (W < 2 || H < 2 || tp + hg > img.height) return null
          const d = x.getImageData(Math.max(0, l), Math.max(0, tp), W, H).data; const rs = []; if (t.solid) { const n = t.bg.match(/[0-9.]+/g).map(Number); const bl = L(n[0], n[1], n[2]); const a = L(...cols[0]); return { s: t.s, min: (Math.max(a, bl) + .05) / (Math.min(a, bl) + .05), need: 4.5 } }
          for (let i = 0; i < d.length; i += 4 * 17) { const bgL = L(d[i], d[i + 1], d[i + 2]); let m = 99; for (const c of cols) { const a = L(c[0], c[1], c[2]); m = Math.min(m, (Math.max(a, bgL) + .05) / (Math.min(a, bgL) + .05)) } rs.push(m) }
          rs.sort((a, z) => a - z); return { s: t.s, min: rs[Math.floor(rs.length * .02)], need: t.size >= 24 ? 3 : 4.5 }
        }).filter(Boolean)
      }, { shot, texts: m.texts, dark: theme === 'dark' })
      ratios.forEach(r => { const k = r.s; if (!worst[k] || r.min < worst[k].min) worst[k] = { min: r.min, need: r.need, at: id + ' etapa ' + stage }; if (r.min < r.need) bad.push(`${id} etapa ${stage}: contraste ${r.s} ${r.min.toFixed(2)} < ${r.need}`) })
      if (stage === 2 && lang === 'es' && !big && [[1920, 1200], [1920, 960], [1366, 768], [390, 844]].some(v => v[0] === w && v[1] === h)) await p.screenshot({ path: path.join(out, `${MODE}-${theme}-${w}x${h}.jpg`), type: 'jpeg', quality: 65 })
    }
    await c.close()
  }
  await b.close(); console.log(`[${MODE}] escenas ${scenes} · fallos ${bad.length}`); Object.entries(worst).forEach(([k, v]) => console.log(`  peor ${k}: ${v.min.toFixed(2)} (mín ${v.need}) en ${v.at}`)); bad.slice(0, 25).forEach(x => console.log(' -', x))
})()

// ES-512 (parte 2): con una hoja ya subida (sembrada en la base local, sin IA): «Actualizar mi hoja de vida» y rutas que dieron una diferencia aislada; cada huella se toma 2 veces para descartar ruido.
const L = require('./lib.cjs'); const { sleep, info } = L; const crypto = require('crypto'), fs = require('fs'), tag = process.argv[2]
const R = ['/app/context/resumes/update', '/app/context/resumes', '/app/context/resumes/review', '/app/skill-map', '/app/skill-map/armar', '/app/skill-map/confirmar']
const FREEZE = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}'; const hash = (b) => crypto.createHash('sha1').update(b).digest('hex').slice(0, 10)
;(async () => { const b = await L.chromium.launch(); const H = {}
  for (const lang of ['es', 'en']) for (const [w, h] of [[390, 844], [1440, 900]]) for (const scheme of ['light', 'dark']) { const p = await L.page(b, { lang, w, h, scheme }); await L.uiLogin(p, L.creds().a)
    for (const r of R) { const hs = []; for (let i = 0; i < 2; i++) { await p.goto(L.BASE + r, { waitUntil: 'networkidle' }); await p.addStyleTag({ content: FREEZE }); await sleep(900); hs.push(hash(await p.screenshot({ fullPage: true }))) }
      const k = `${lang}-${w}-${scheme} ${r}`; H[k] = hs; if (r.endsWith('/update') && lang === 'es') { const f = await p.evaluate(() => { const e = document.querySelector('h1'); return e ? getComputedStyle(e).fontFamily.split(',')[0] + ' | ' + e.innerText : 'sin h1' }); info(tag, k, new URL(p.url()).pathname, f); if (w === 1440 && scheme === 'light') await p.screenshot({ path: `${L.OUT}/${tag}-update.png`, fullPage: true }) } }
    await p.context().close() }
  fs.writeFileSync(`${L.OUT}/hashes2-${tag}.json`, JSON.stringify(H, null, 1)); await b.close() })()

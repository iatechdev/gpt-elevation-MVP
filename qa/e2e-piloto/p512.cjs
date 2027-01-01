// ES-512 (PR 559): v7 en /app/onboarding y /app/bridge + regresión por huella de pantalla (base vs cabeza). Local, 0 IA.
// Uso: BASE_URL=http://localhost:8512 CREDS=... OUT=... node p512.cjs <etiqueta>   (cabeza=8512, base=8513)
const L = require('./lib.cjs'); const { ck, info, sleep } = L; const crypto = require('crypto'), fs = require('fs'), tag0 = process.argv[2] || 'x'
const SAME = ['/app/context/resumes/update', '/app/context/resumes', '/app/context/resumes/review', '/app/talk', '/app/camino', '/app/skill-map', '/app/skill-map/armar', '/app/skill-map/confirmar', '/app/delivery/entra', '/app/data', '/app/permisos']
const FREEZE = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}'
const hash = (b) => crypto.createHash('sha1').update(b).digest('hex').slice(0, 10)
const hfont = (p) => p.evaluate(() => { const h = document.querySelector('h1'); if (!h) return 'sin h1'; const c = getComputedStyle(h); return `${c.fontFamily.split(',')[0].replace(/"/g, '')}|${c.textTransform}` })
;(async () => { const b = await L.chromium.launch(); const C = L.creds(); const H = {}; const fonts = {}
  { const p = await L.page(b); await L.uiRegister(p, C.a); ck(`[${tag0}] registro 201`, p.calls.some((c) => /register 201/.test(c)), p.calls.filter((c) => /register/.test(c)).join(','))
    info(`[${tag0}] tras registrar la URL es`, p.url().replace(L.BASE, '')); await L.uiLogin(p, C.a); ck(`[${tag0}] registro→login→/app/onboarding`, /\/app\/onboarding/.test(p.url()), p.url().replace(L.BASE, ''))
    const o = await L.probe(p); ck(`[${tag0}] onboarding: título «Tu punto de partida»`, /punto de partida/i.test(o.text)); await p.context().close() }
  for (const lang of ['es', 'en']) for (const [w, h] of [[390, 844], [1440, 900]]) for (const scheme of ['light', 'dark']) {
    const p = await L.page(b, { lang, w, h, scheme }); await L.uiLogin(p, C.a); const T = `[${tag0} ${lang} ${w} ${scheme}]`
    const snap = async (key, shot) => { await p.addStyleTag({ content: FREEZE }); await sleep(250); const buf = await p.screenshot({ fullPage: true }); H[`${lang}-${w}-${scheme} ${key}`] = hash(buf); if (shot) fs.writeFileSync(`${L.OUT}/${shot}.png`, buf) }
    // onboarding
    await p.goto(L.BASE + '/app/onboarding', { waitUntil: 'networkidle' }); await sleep(500); const f1 = await hfont(p); fonts[`${lang}-${w}-${scheme} onboarding`] = f1
    await L.check(p, `${T} onboarding`, null); await snap('/app/onboarding', `${tag0}-${lang}-${w}-${scheme}-onb`)
    await p.setInputFiles('input[type=file]', 'C:/Users/Usuario/qa-local-e2e/pdf/cv-es.pdf'); await sleep(900); await L.check(p, `${T} onboarding con archivo`, null); await snap('onb-archivo', `${tag0}-${lang}-${w}-${scheme}-onb-archivo`)
    await p.goto(L.BASE + '/app/onboarding', { waitUntil: 'networkidle' }); await sleep(400); const man = p.getByRole('button', { name: /llenarlo a mano|fill it in myself|fill it out myself|manually/i }); if (await man.count()) { await man.first().click(); await sleep(900); await L.check(p, `${T} onboarding a mano`, null); await snap('onb-mano', `${tag0}-${lang}-${w}-${scheme}-onb-mano`) } else info(T, 'sin botón «a mano»', (await L.btns(p)).slice(4, 12).join(' | '))
    // puente
    await p.goto(L.BASE + '/app/bridge', { waitUntil: 'networkidle' }); await sleep(600); fonts[`${lang}-${w}-${scheme} bridge`] = await hfont(p); await L.check(p, `${T} bridge`, null); await snap('/app/bridge', `${tag0}-${lang}-${w}-${scheme}-bridge`)
    for (const r of SAME) { await p.goto(L.BASE + r, { waitUntil: 'networkidle' }); await sleep(450); fonts[`${lang}-${w}-${scheme} ${r}`] = await hfont(p); await snap(r, null) }
    await p.context().close() }
  // 320 px: desborde del marco (hallazgo aparte)
  for (const r of ['/app/onboarding', '/app/bridge', '/app/permisos', '/app/camino', '/app/talk']) { const p = await L.page(b, { w: 320, h: 700 }); await L.uiLogin(p, C.a); await p.goto(L.BASE + r, { waitUntil: 'networkidle' }); await sleep(500); const o = await L.probe(p); const w = await p.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).slice(0, 2).map((e) => e.tagName + '.' + String(e.className).slice(0, 30) + ' r=' + Math.round(e.getBoundingClientRect().right)).join(' ; ')); info(`[${tag0}] 320px ${r}: desborde=${o.overflow}px`, w); await p.context().close() }
  fs.writeFileSync(`${L.OUT}/hashes-${tag0}.json`, JSON.stringify({ H, fonts }, null, 1)); L.save('p512-' + tag0); const f = L.results.filter((r) => !r.ok); console.log(`\nRESUMEN ${tag0}: ${L.results.length - f.length}/${L.results.length} OK`); f.forEach((r) => console.log('  FALLA:', r.n, '|', r.d)); await b.close() })().catch((e) => { console.error('ERROR', e); process.exit(1) })

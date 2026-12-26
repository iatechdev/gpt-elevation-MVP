// Bloques I/J: pantallas del piloto con sesión de A: tiempos, axe, desborde, claves, captura; ES/EN × 390 oscuro / 1280 claro
const L = require('./lib.cjs'); const { ck, info, sleep } = L
const ROUTES = ['/app/camino', '/app/onboarding', '/app/context/resumes', '/app/context/resumes/review', '/app/talk', '/app/skill-map', '/app/skill-map/confirmar', '/app/delivery', '/app/delivery/descargar', '/app/data', '/app/plan', '/app/feedback']
;(async () => { const b = await L.chromium.launch(); const C = L.creds(); const times = []
  for (const [lang, w, scheme] of [['es', 390, 'dark'], ['en', 1280, 'light']]) {
    const p = await L.page(b, { lang, w, h: w === 390 ? 844 : 900, scheme }); await L.uiLogin(p, C.a)
    for (const r of ROUTES) { const t0 = Date.now(); await p.goto(L.BASE + r, { waitUntil: 'networkidle' }); const ms = Date.now() - t0; times.push(`${lang}${w} ${r} ${ms}ms`); await sleep(500)
      const tag = `[${lang} ${w} ${scheme}] ${r}`; const o = await L.check(p, tag, `J-${lang}-${w}-${r.replace(/\//g, '_')}`); ck(`${tag}: no salió de la ruta ni cayó en login`, new URL(p.url()).pathname.startsWith('/app/'), p.url().replace(L.BASE, ''))
      ck(`${tag}: idioma ${lang}`, o.lang === lang, o.lang); ck(`${tag}: 1 h1`, o.h1 === 1, o.h1); ck(`${tag}: sin diagnóstico ni promesas`, !/diagnóstico de|garantiz|te conseguirá empleo|will get you a job|guarantee/i.test(o.text.replace(/No es terapia ni diagnóstico/gi, '')), '')
      // navegación: el cabecero del camino es compacto
      const nav = await p.locator('header a, header button, nav a').count(); if (r === '/app/camino') info(tag, 'enlaces/botones en cabecero:', nav) }
    await p.context().close() }
  info('tiempos de navegación (networkidle):', times.join(' | ')); L.save('j'); const f = L.results.filter((r) => !r.ok); console.log(`\nRESUMEN J: ${L.results.length - f.length}/${L.results.length} OK`); f.forEach((r) => console.log('  FALLA:', r.n, '|', r.d)); await b.close() })().catch((e) => { console.error('ERROR', e); process.exit(1) })

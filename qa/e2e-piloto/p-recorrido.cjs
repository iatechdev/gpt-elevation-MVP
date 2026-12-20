// Pasada final (ef09074): recorre pantallas del piloto ES/EN a 390 y 1440, sin llamadas a la IA. Registra la cuenta sintética (clave "a") si no existe.
const L = require('./lib.cjs'); const { ck, info, sleep } = L
const ROUTES = ['/app/camino', '/app/onboarding', '/app/context/resumes', '/app/context/resumes/review', '/app/talk', '/app/skill-map', '/app/skill-map/confirmar', '/app/delivery', '/app/delivery/descargar', '/app/data', '/app/permisos']
;(async () => { const b = await L.chromium.launch(); const C = L.creds()
  if (process.argv[2] === 'reg') { const p = await L.page(b); await L.uiRegister(p, C.a); ck('registro', p.calls.some((c) => /register 201/.test(c)), p.calls.join(',')); info('url', p.url().replace(L.BASE, '')); await b.close(); return }
  for (const lang of ['es', 'en']) for (const [w, h, scheme] of [[390, 844, 'light'], [1440, 900, 'light']]) {
    const pub = await L.page(b, { lang, w, h, scheme }); await pub.goto(L.BASE + '/', { waitUntil: 'networkidle' }); await L.check(pub, `[${lang} ${w}] landing`, `P-${lang}-${w}-landing`)
    info(`[${lang} ${w}] landing: demo`, /Probar|Try/.test(await pub.evaluate(() => document.body.innerText))); await pub.context().close()
    const p = await L.page(b, { lang, w, h, scheme }); await L.uiLogin(p, C.a)
    for (const r of ROUTES) { await p.goto(L.BASE + r, { waitUntil: 'networkidle' }); await sleep(600)
      const tag = `[${lang} ${w}] ${r}`; const o = await L.check(p, tag, `P-${lang}-${w}-${r.replace(/\//g, '_')}`); ck(`${tag}: idioma ${lang}`, o.lang === lang, o.lang); ck(`${tag}: 1 h1`, o.h1 === 1, o.h1); ck(`${tag}: no salió de /app`, new URL(p.url()).pathname.startsWith('/app/'), p.url().replace(L.BASE, ''))
      // marca de diseño v7: reporta variables/clases para comparar entre rutas
      const v7 = await p.evaluate(() => { const cs = getComputedStyle(document.body); const r = document.documentElement; return { font: cs.fontFamily.split(',')[0], bg: cs.backgroundColor, v7: !!(document.querySelector('[class*=v7],[data-design],[data-v7]') || r.dataset.design || /v7/.test(r.className)) } })
      info(tag, JSON.stringify(v7)) }
    await p.context().close() }
  L.save('p'); const f = L.results.filter((r) => !r.ok); console.log(`\nRESUMEN: ${L.results.length - f.length}/${L.results.length} OK`); f.forEach((r) => console.log('  FALLA:', r.n, '|', r.d)); await b.close() })().catch((e) => { console.error('ERROR', e); process.exit(1) })

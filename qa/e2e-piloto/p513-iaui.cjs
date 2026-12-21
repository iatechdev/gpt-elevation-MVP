// ES-513 · UI en STAGING con las cuentas de la prueba real (sin llamadas de IA: solo lectura, elegir, omitir y Entrega). Uso: node p513-iaui.cjs
const fs = require('fs'); const L = require('./lib.cjs'); const { ck, info, sleep } = L; const st = JSON.parse(fs.readFileSync('C:/Users/Usuario/qa-local-e2e/ia513-state.json', 'utf8'))
const norm = (s) => s.replace(/\s+/g, ' ').trim()
async function open(b, k, lang, w, scheme, path) { const p = await L.page(b, { lang, w, h: 900, scheme }); await p.context().addInitScript((t) => { try { localStorage.setItem('elevation_token', t) } catch {} }, st[k].tk); await p.goto(L.BASE + path, { waitUntil: 'networkidle' }); await sleep(900); return p }
;(async () => { const b = await L.chromium.launch()
  // A (ES): ver sugerencias, elegir con Espacio, Entrega con aviso y precarga
  let p = await open(b, 'a', 'es', 1440, 'light', '/app/skill-map/direccion'); let o = await L.check(p, '[A es 1440 light] Dirección con 3 sugerencias reales', 'IA-A-dir')
  ck('3 tarjetas con citas', (await p.locator('article.dr-card').count()) === 3 && (await p.locator('blockquote').count()) >= 5, await p.locator('article.dr-card').count())
  ck('sin llamadas POST a la IA al abrir', !p.calls.some((c) => /POST \/api\/skill-map\/directions /.test(c)), p.calls.filter((c) => /directions/.test(c)).join(','))
  const pick = p.locator('article.dr-card').first().getByRole('button').first(); await pick.focus(); await p.keyboard.press('Space'); await sleep(1500); ck('elegir con Espacio: aria-pressed', (await p.locator('article.dr-card button[aria-pressed=true]').count()) === 1)
  await L.check(p, '[A es 1440 light] elegida', 'IA-A-elegida')
  await p.goto(L.BASE + '/app/delivery/entra', { waitUntil: 'networkidle' }); await sleep(1000); const t = norm(await L.view(p, 2500)); ck('Entrega muestra la dirección elegida', /Coordinación de equipos y turnos/.test(t), t.slice(0, 160)); await L.check(p, '[A es 1440] Entrega con dirección', 'IA-A-entrega')
  const cb = p.getByRole('checkbox', { name: /Perfil|Profile/i }); if (await cb.count() && !(await cb.first().isChecked())) await cb.first().check(); await sleep(500); const use = p.getByRole('button', { name: /Usar mi dirección|Use my direction/i }); ck('botón «Usar mi dirección» en Perfil', (await use.count()) === 1)
  if (await use.count()) { await use.first().click(); await sleep(400); const v = await p.locator('#dl-profile').inputValue(); ck('perfil precargado con la frase fija y el título', /^Orientación profesional hacia: Coordinación de equipos y turnos de operaciones\.$/.test(v), v) }
  await p.context().close()
  // A: quitar la elección y volver a elegir otra (API de la pantalla) en 390 oscuro
  p = await open(b, 'a', 'es', 390, 'dark', '/app/skill-map/direccion'); await L.check(p, '[A es 390 dark] Dirección', 'IA-A-dir-390'); const chosen = p.locator('article.dr-card button[aria-pressed=true]'); ck('la elección se conserva al volver', (await chosen.count()) === 1); await chosen.first().click(); await sleep(1200); ck('«Quitar elección» deja 0 elegidas', (await p.locator('article.dr-card button[aria-pressed=true]').count()) === 0); await p.context().close()
  // B (EN): «Seguir sin dirección» desde Entrega
  p = await open(b, 'b', 'en', 390, 'light', '/app/delivery/entra'); const tb = norm(await L.view(p, 2000)); ck('[B en] Entrega espera la decisión', /settle your direction/i.test(tb), tb.slice(0, 120)); await L.check(p, '[B en 390] Entrega sin decidir', 'IA-B-gate')
  await p.getByRole('button', { name: /Go on without a direction|Continue without a direction|Skip/i }).first().click(); await sleep(1800); const tb2 = norm(await L.view(p, 2500)); ck('[B en] tras omitir, Entrega abre', !/settle your direction/i.test(tb2) && /What goes in|You went on without a direction|Direction/i.test(tb2), tb2.slice(0, 140)); await p.context().close()
  p = await open(b, 'b', 'en', 1440, 'dark', '/app/skill-map/direccion'); await L.check(p, '[B en 1440 dark] Dirección en inglés', 'IA-B-dir'); const tt = norm(await L.view(p, 3000)); ck('[B en] textos en inglés (sin español)', !/Elegir|Pedir|Quitar|sugerencias/i.test(tt), tt.slice(0, 120)); await p.context().close()
  L.save('p513-iaui'); const f = L.results.filter((r) => !r.ok); console.log(`\nRESUMEN: ${L.results.length - f.length}/${L.results.length} OK`); f.forEach((r) => console.log('  FALLA:', r.n, '|', r.d)); await b.close() })()

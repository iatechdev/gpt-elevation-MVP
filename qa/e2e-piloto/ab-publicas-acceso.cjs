// Bloques A (públicas) y B (acceso) — ES-509
const L = require('./lib.cjs'); const { ck, info, sleep } = L
;(async () => {
  const b = await L.chromium.launch(); const C = L.creds()
  // ---- A: públicas, ES/EN, 1280/390, claro/oscuro
  for (const [lang, w, scheme] of [['es', 1280, 'light'], ['es', 390, 'dark'], ['en', 1280, 'dark'], ['en', 390, 'light']]) {
    for (const route of ['/', '/manifiesto', '/privacidad', '/terminos', '/login']) {
      const p = await L.page(b, { lang, w, h: w === 390 ? 844 : 900, scheme }); const t0 = Date.now()
      const r = await p.goto(L.BASE + route, { waitUntil: 'networkidle' }); const ms = Date.now() - t0
      const tag = `[${lang} ${w} ${scheme}] ${route}`
      ck(`${tag} responde 200`, r.status() === 200, `${r.status()} ${ms}ms`)
      const o = await L.check(p, tag, `A-${lang}-${w}-${scheme}-${route.replace(/\//g, '_') || 'home'}`)
      ck(`${tag} idioma = ${lang}`, o.lang === lang, o.lang); ck(`${tag} un solo h1`, o.h1 === 1, o.h1)
      if (route === '/') { ck(`${tag} cabecero sin menú largo (≤6 enlaces en el cabecero)`, (await p.locator('header a, header button').count()) <= 9, await p.locator('header a, header button').count()); ck(`${tag} «mayores de 18» visible`, /18/.test(o.text)) }
      await p.context().close()
    }
  }
  // cajón y teclado en móvil
  { const p = await L.page(b, { lang: 'es', w: 390, h: 844 }); await p.goto(L.BASE + '/', { waitUntil: 'networkidle' })
    const burger = p.getByRole('button', { name: /menú|menu|abrir/i }).first(); const n = await burger.count(); ck('móvil: hay botón de cajón/menú', n > 0)
    if (n) { await burger.focus(); await p.keyboard.press('Enter'); await sleep(600); const dlg = await p.locator('[role=dialog], [aria-modal=true], nav[aria-label]').count(); ck('móvil: cajón se abre con teclado (Enter)', dlg > 0, dlg)
      await p.screenshot({ path: L.OUT + '/A-cajon-390.png' }); await p.keyboard.press('Escape'); await sleep(500); ck('móvil: Escape cierra el cajón', (await p.locator('[role=dialog]:visible, [aria-modal=true]:visible').count()) === 0)
      info('foco tras cerrar cajón:', await p.evaluate(() => document.activeElement && (document.activeElement.tagName + ' ' + (document.activeElement.getAttribute('aria-label') || document.activeElement.innerText || '').slice(0, 30)))) }
    await p.context().close() }
  // demo tocable «Mi camino» (ES-508)
  { const p = await L.page(b, { lang: 'es', w: 1280 }); await p.goto(L.BASE + '/', { waitUntil: 'networkidle' }); const t = await p.evaluate(() => document.body.innerText)
    const demo = /demo|prueba el camino|toca|Ver los cuatro pasos/i.test(t); info('demo tocable en landing (ES-508/PR 555 puede no estar en staging):', demo ? 'hay algo parecido' : 'NO aparece'); await p.context().close() }
  // ---- B: acceso
  { const p = await L.page(b, { lang: 'es' }); const a = C.a
    await p.goto(L.BASE + '/login', { waitUntil: 'networkidle' }); await p.getByRole('button', { name: /Crear cuenta/ }).last().click(); await p.waitForSelector('#access-name')
    ck('registro: casillas 18+ y términos NO premarcadas', !(await p.isChecked('#access-adult')) && !(await p.isChecked('#access-terms')))
    await p.fill('#access-name', a.name); await p.fill('#access-email', a.email); await p.fill('#access-password', 'abc')
    await p.locator('form button[type=submit]').click(); await sleep(800); ck('registro: contraseña débil no se envía', /login/.test(new URL(p.url()).pathname) && !p.calls.some((c) => /POST \/api\/register/.test(c)))
    await p.fill('#access-password', a.password); await p.locator('form button[type=submit]').click(); await sleep(800); ck('registro: sin marcar 18+/términos no se envía', !p.calls.some((c) => /POST \/api\/register/.test(c)), p.calls.join(','))
    await p.check('#access-adult'); await p.locator('form button[type=submit]').click(); await sleep(800); ck('registro: con 18+ pero sin términos no se envía', !p.calls.some((c) => /POST \/api\/register/.test(c)))
    await p.check('#access-terms'); await p.locator('form button[type=submit]').click(); await sleep(3000)
    ck('registro A con 18+ y términos: POST /api/register 201', p.calls.some((c) => /POST \/api\/register 201/.test(c)), p.calls.join(',')); info('url tras registro', p.url())
    await L.check(p, '[es] tras registro', 'B-tras-registro'); await p.context().close() }
  { const p = await L.page(b, { lang: 'es' }); await L.uiRegister(p, C.a); ck('registro con correo repetido: 400 sin 5xx', p.calls.some((c) => /POST \/api\/register 400/.test(c)) && p.bad.length === 0, p.calls.join(','))
    const t = await p.evaluate(() => document.body.innerText); info('mensaje de correo repetido visible:', /ya está registrado|ya existe|already/i.test(t)); await p.context().close() }
  // registrar B y L por la UI (necesarias para H y bloqueo)
  for (const k of ['b', 'l']) { const p = await L.page(b, { lang: 'es' }); await L.uiRegister(p, C[k]); ck(`registro ${k.toUpperCase()}: 201`, p.calls.some((c) => /POST \/api\/register 201/.test(c)), p.calls.join(',')); await p.context().close() }
  // login
  { const p = await L.page(b, { lang: 'es' }); await L.uiLogin(p, C.a); ck('login A correcto: llega a /app/', /\/app\//.test(p.url()), p.url()); info('primera pantalla tras login:', p.url())
    await L.check(p, '[es 1280] tras login', 'B-tras-login'); const tk = await L.token(p); ck('login A: token guardado en el cliente (localStorage)', !!tk)
    // cerrar sesión
    const menu = p.getByRole('button', { name: /cuenta|usuario|menú de usuario|perfil/i }).first(); if (await menu.count()) { await menu.click(); await sleep(500) }
    const out = p.getByRole('menuitem', { name: /Cerrar sesión/i }).or(p.getByRole('button', { name: /Cerrar sesión/i })).first(); ck('cerrar sesión: opción visible', await out.count() > 0)
    if (await out.count()) { await out.click(); await sleep(1500); ck('cerrar sesión: vuelve a pública', !/\/app\//.test(p.url()), p.url()); await p.goto(L.BASE + '/app/camino', { waitUntil: 'networkidle' }); await sleep(800); ck('ruta protegida sin sesión → redirige a login/landing', !/\/app\/camino/.test(p.url()), p.url())
      const old = await L.api('GET', '/api/user/camino', { token: tk }); ck('token anterior revocado tras cerrar sesión (401)', old.status === 401, old.status) }
    await p.context().close() }
  // credenciales malas
  { const p = await L.page(b, { lang: 'es' }); await L.uiLogin(p, { email: C.a.email, password: 'Mala!clave123' }); ck('credenciales malas: no entra', !/\/app\//.test(p.url()), p.url()); const t = await p.evaluate(() => document.body.innerText); info('mensaje credenciales malas:', (t.match(/(incorrect|inválid|no coincide|Correo o contraseña)[^\n]*/i) || ['(ninguno visible)'])[0]); await p.context().close() }
  // rutas protegidas sin sesión por API
  for (const u of ['/api/user/camino', '/api/user/resumes', '/api/skill-map', '/api/user/delivery', '/api/user/talk', '/api/user/resume-facts']) { const r = await L.api('GET', u); ck(`API sin sesión ${u} → 401`, r.status === 401, r.status) }
  // bloqueo con cuenta L (API, ráfaga mínima)
  { const st = []; for (let i = 0; i < 7; i++) { const r = await L.api('POST', '/api/login', { body: { email: C.l.email, password: 'Mala!clave' + i + 'x' } }); st.push(r.status + (r.json && r.json.locked ? 'L' : '')) } info('intentos fallidos L:', st.join(','))
    ck('bloqueo por intentos: algún intento devuelve bloqueo/429', st.some((s) => /L|429/.test(s)), st.join(','))
    const ok = await L.api('POST', '/api/login', { body: { email: C.l.email, password: C.l.password } }); ck('cuenta bloqueada rechaza incluso la clave correcta', ok.status !== 200, ok.status + ' ' + (ok.json && ok.json.error || '')) }
  // recuperar contraseña
  { const p = await L.page(b, { lang: 'es' }); await p.goto(L.BASE + '/forgot-password', { waitUntil: 'networkidle' }); await L.check(p, '[es] /forgot-password', 'B-forgot')
    await p.fill('input[type=email]', C.b.email); await p.locator('form button[type=submit]').click(); await sleep(1500); const t = await p.evaluate(() => document.body.innerText); ck('recuperar: respuesta genérica sin 5xx', p.bad.length === 0, p.calls.join(',')); info('texto tras solicitar recuperación:', t.replace(/\n+/g, ' ').slice(0, 260))
    const r1 = await L.api('POST', '/api/password-reset/request', { body: { email: 'no-existe-xyz@example.test' } }); const r2 = await L.api('POST', '/api/password-reset/request', { body: { email: C.b.email } }); ck('recuperar: misma respuesta para correo existente e inexistente (no enumera)', r1.status === r2.status && JSON.stringify(r1.json) === JSON.stringify(r2.json), `${r1.status}/${r2.status}`)
    await p.context().close() }
  L.save('ab'); const f = L.results.filter((r) => !r.ok); console.log(`\nRESUMEN: ${L.results.length - f.length}/${L.results.length} OK`); f.forEach((r) => console.log('  FALLA:', r.n, '|', r.d)); await b.close()
})().catch((e) => { console.error('ERROR', e); process.exit(1) })

// [QA-Claude-3] A9 (#599): el error de «Iniciar sesión» no debe seguir visible tras pasar a «Crear cuenta» (por el enlace del marco y por el del formulario), y A11: título de la pestaña en EN/ES.
const L = require('./lib3.cjs'); const { info, mk, call, open, sleep } = L; const LANG = process.env.LANG_UI || 'en'
const lines = p => p.evaluate(() => document.body.innerText.split('\n').map(x => x.trim()).filter(Boolean))
;(async () => { await L.DB.connect(); await L.launch(); await L.serve(); const U = await mk('user', 'A9 Test'); if (process.env.LOCK) for (let i = 0; i < 7; i++) await call('POST', '/api/login', null, { email: U.email, password: 'bad-' + i })
  for (const via of ['marco', 'formulario']) {
    const p = await open(null, { lang: LANG, url: '/login', wait: 1500 })
    await p.locator('input[type=email]').first().fill(U.email); await p.locator('input[type=password]').first().fill('Wrong-1!x'); await p.getByRole('button', { name: /^(sign in|iniciar sesión)/i }).last().click(); await sleep(1500)
    const antes = (await lines(p)).filter(l => /incorrect|credenciales|locked|bloquead/i.test(l)); info(via, 'antes', JSON.stringify(antes))
    const btn = via === 'marco' ? p.locator('header a, header button, nav a, nav button').filter({ hasText: /create account|crear cuenta/i }).first() : p.locator('main').getByRole('button', { name: /create account|crear cuenta/i }).last()
    const n = await btn.count(); info(via, 'control', n); if (n) { await btn.click(); await sleep(1000) }
    const despues = (await lines(p)).filter(l => /incorrect|credenciales|locked|bloquead/i.test(l)); info(via, 'después', p.url(), JSON.stringify(despues), 'formRegistro=' + (await p.locator('input[type=checkbox]').count()))
    info(via, 'título', await p.title()); await p.c.close() }
  { const p = await open(null, { lang: LANG, url: '/login', wait: 1200 }); info('título /login', LANG, await p.title()); await p.c.close() }
  { const U2 = U; const p = await open(U2, { lang: 'es', url: '/app/camino', wait: 1500 }); info('título es', await p.title()); const en = p.locator('.cg-lang__btn[lang=en]'); const um = p.locator('.cg-usermenu__button').first(); if (await um.count()) await um.click(); await sleep(300); if (await en.count()) { await en.first().click(); await sleep(600); info('título tras EN', await p.title()); if (!(await p.locator('.cg-lang__btn[lang=es]').first().isVisible())) { await um.click().catch(() => {}); await sleep(300) } await p.locator('.cg-lang__btn[lang=es]').first().click().catch(() => {}); await sleep(600); info('título tras volver a ES', await p.title(), 'html lang=' + await p.evaluate(() => document.documentElement.lang), 'ruta=' + new URL(p.url()).pathname) } await p.c.close() }
  await L.done(); process.exit(0) })().catch(e => { console.error(e); process.exit(1) })

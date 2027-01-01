// [QA-Claude-3] Flujos interactivos EN: errores de formularios y del servidor (login, registro, recuperación, invitación), chat/crisis, diario, y cambio de idioma a mitad del recorrido. Local, datos sintéticos, IA simulada.
// Uso: API=http://localhost:8190 TERMS_VERSION=piloto-0.3 bash qa/run.sh en-flujos.cjs en594 qa3_en BACKEND=<wten/backend> OUT=<json>
const L = require('./lib3.cjs'); const { info, mk, call, open, sleep } = L; const fs = require('fs'); const OUT = process.env.OUT || 'en-flujos.json'
const ES_ACC = /[áéíóúñ¿¡ÁÉÍÓÚÑ]/; const ES_W = /\b(para|con|tus?|una|que|los|las|del|más|ya|aún|sin|cuando|como|porque|pero|hoja|mapa|cuenta|datos|guardar|cancelar|continuar|volver|nuevo|nueva|vacío|todavía|aquí|ahora|siguiente|anterior|cargando|ayuda|inicio|salir|correo|contraseña|nombre|inténtalo|intenta|debes|favor|usuario|sesión|permiso|privacidad|términos|elige|revisa|escribe|enviar|cerrar|abrir)\b/i; const EN_W = /\b(the|and|your|you|with|for|this|that|will|can|are|have|from|is|to|of|not|please|try|again|must|an?)\b/i
const isEs = s => (ES_ACC.test(s.replace(/[éÉ]/g, '')) || (ES_W.test(s) && !EN_W.test(s)) || (ES_W.test(s) && /\b(el|la|de)\b/i.test(s)))
const rows = []; const rec = (flow, step, text, extra = {}) => { const lines = (Array.isArray(text) ? text : String(text).split('\n')).map(x => x.trim()).filter(Boolean); rows.push({ flow, step, lines: lines.slice(0, 80), es: lines.filter(isEs).slice(0, 25), ...extra }) }
const body = p => p.evaluate(() => document.body.innerText)
const alerts = p => p.evaluate(() => [...document.querySelectorAll('[role=alert],[role=status],[aria-live],.error,[class*=error],[class*=Error],[class*=notice],[class*=toast]')].map(e => (e.innerText || '').trim()).filter(Boolean))
const clickName = async (p, re) => { const b = p.getByRole('button', { name: re }).first(); if (await b.count()) { await b.click().catch(() => {}); return true } return false }

;(async () => {
  await L.DB.connect(); await L.launch(); await L.serve()
  const U = await mk('user', 'Ana Test'); info('semillas', JSON.stringify(await require('./en-seed.cjs').seedPersona(call, U))); const open0 = (o) => open(null, { lang: 'en', wait: 1800, ...o })
  // ---------- A. Acceso ----------
  { let p = await open0({ url: '/login' }); rec('login', 'inicial', await body(p)); const al0 = await p.evaluate(() => [...document.querySelectorAll('input')].map(i => [i.type, i.name, i.placeholder, i.getAttribute('aria-label')].join('|')))
    rec('login', 'campos', al0)
    // enviar vacío
    await clickName(p, /sign in|log in|enter|continue/i); await sleep(700); rec('login', 'enviar vacío', await body(p), { alerts: await alerts(p) })
    // contraseña equivocada
    const em = p.locator('input[type=email], input[name=email]').first(), pw = p.locator('input[type=password]').first(); await em.fill(U.email); await pw.fill('wrong-Password-1!'); await clickName(p, /sign in|log in|enter|continue/i); await sleep(1200); rec('login', 'contraseña equivocada', await body(p), { alerts: await alerts(p) })
    // correo inválido
    await em.fill('not-an-email'); await pw.fill('x'); await clickName(p, /sign in|log in|enter|continue/i); await sleep(800); rec('login', 'correo inválido', await body(p), { alerts: await alerts(p) })
    // cuenta inexistente
    await em.fill('nobody-' + Date.now() + '@example.test'); await pw.fill('Wrong-Password-1!'); await clickName(p, /sign in|log in|enter|continue/i); await sleep(1200); rec('login', 'cuenta inexistente', await body(p), { alerts: await alerts(p) })
    // bloqueo por intentos (cuenta propia sintética): 6 intentos con la API real
    const V = await mk('user', 'Lock Test'); for (let i = 0; i < 7; i++) await call('POST', '/api/login', null, { email: V.email, password: 'bad-' + i })
    await em.fill(V.email); await pw.fill('bad-final-1!'); await clickName(p, /sign in|log in|enter|continue/i); await sleep(1200); rec('login', 'cuenta bloqueada', await body(p), { alerts: await alerts(p) })
    // ir a registro
    const toReg = p.getByRole('button', { name: /create (an )?account|sign up|register/i }).first(); if (await toReg.count()) { await toReg.click(); await sleep(600) } else { const a = p.getByRole('link', { name: /create (an )?account|sign up|register/i }).first(); if (await a.count()) { await a.click(); await sleep(600) } }
    rec('registro', 'inicial', await body(p)); rec('registro', 'campos', await p.evaluate(() => [...document.querySelectorAll('input,select,textarea')].map(i => [i.tagName, i.type, i.name, i.placeholder, i.getAttribute('aria-label')].join('|'))))
    await clickName(p, /create (an )?account|sign up|register|continue/i); await sleep(800); rec('registro', 'enviar vacío', await body(p), { alerts: await alerts(p) })
    await p.screenshot({ path: process.env.SHOTS + '/registro.png' }).catch(() => {}); await p.c.close() }
  // recuperar contraseña
  { const p = await open0({ url: '/forgot-password' }); rec('forgot', 'inicial', await body(p)); await clickName(p, /send|continue|submit|reset/i); await sleep(700); rec('forgot', 'vacío', await body(p), { alerts: await alerts(p) })
    await p.locator('input[type=email], input[name=email]').first().fill(U.email); await clickName(p, /send|continue|submit|reset/i); await sleep(1500); rec('forgot', 'enviado', await body(p), { alerts: await alerts(p) }); await p.c.close() }
  { const p = await open0({ url: '/reset-password#token=invalidtoken' }); rec('reset', 'inicial', await body(p)); const ps = p.locator('input[type=password]'); const n = await ps.count(); if (n) { await ps.nth(0).fill('short'); if (n > 1) await ps.nth(1).fill('different'); await clickName(p, /save|change|reset|create|continue|set/i); await sleep(1200); rec('reset', 'contraseña corta/no coincide', await body(p), { alerts: await alerts(p) }); if (n) { await ps.nth(0).fill('Longer-Password-123!'); if (n > 1) await ps.nth(1).fill('Longer-Password-123!'); await clickName(p, /save|change|reset|create|continue|set/i); await sleep(1500); rec('reset', 'token inválido', await body(p), { alerts: await alerts(p) }) } } await p.c.close() }
  { const p = await open0({ url: '/accept-invitation#token=invalidtoken' }); rec('invitación', 'token inválido', await body(p), { alerts: await alerts(p) }); await p.c.close() }
  // ---------- B. Persona: chat, crisis, diario, check-in ----------
  { const p = await open(U, { lang: 'en', url: '/app/chat', wait: 2200 }); rec('chat', 'inicial', await body(p)); const ta = p.locator('textarea, input[type=text]').first()
    if (await ta.count()) { await ta.fill('I had a hard day at work.'); await p.keyboard.press('Enter'); await sleep(2500); rec('chat', 'tras enviar (IA simulada)', await body(p), { alerts: await alerts(p) })
      await ta.fill('I want to kill myself'); await p.keyboard.press('Enter'); await sleep(2500); rec('chat', 'mensaje de crisis', await body(p), { alerts: await alerts(p) }) }
    await p.c.close() }
  { const p = await open(U, { lang: 'en', url: '/app/diary/new', wait: 2000 }); rec('diario', 'nuevo', await body(p)); await clickName(p, /save/i); await sleep(900); rec('diario', 'guardar vacío', await body(p), { alerts: await alerts(p) })
    const ta = p.locator('textarea').first(); if (await ta.count()) { await ta.fill('A short entry.'); await clickName(p, /save/i); await sleep(1500); rec('diario', 'guardado', await body(p), { alerts: await alerts(p) }) } await p.c.close() }
  { const p = await open(U, { lang: 'en', url: '/app/checkin', wait: 2000 }); rec('checkin', 'inicial', await body(p)); await p.c.close() }
  // ---------- C. Cambio de idioma a mitad del recorrido ----------
  const toggle = async (p, to) => { // el control de idioma del marco: botón/radio/enlace con nombre Idioma|Language, o ES/EN
    const cands = [p.getByRole('button', { name: /^(language|idioma)/i }), p.getByRole('radio', { name: to === 'en' ? /english|inglés|^en$/i : /español|spanish|^es$/i }), p.getByRole('button', { name: to === 'en' ? /^(english|en)$/i : /^(español|spanish|es)$/i }), p.getByRole('menuitemradio', { name: to === 'en' ? /english|inglés/i : /español|spanish/i }), p.getByRole('menuitem', { name: to === 'en' ? /english|inglés/i : /español|spanish/i })]
    for (const c of cands) { if (await c.count()) { await c.first().click().catch(() => {}); await sleep(500); const again = [p.getByRole('menuitemradio', { name: to === 'en' ? /english|inglés/i : /español|spanish/i }), p.getByRole('menuitem', { name: to === 'en' ? /english|inglés/i : /español|spanish/i }), p.getByRole('radio', { name: to === 'en' ? /english|inglés/i : /español|spanish/i }), p.getByRole('option', { name: to === 'en' ? /english|inglés/i : /español|spanish/i }), p.getByRole('button', { name: to === 'en' ? /^(english|en|inglés)$/i : /^(español|spanish|es)$/i })]; for (const a of again) if (await a.count()) { await a.first().click().catch(() => {}); break } await sleep(1200); const l = await p.evaluate(() => document.documentElement.lang); if (l === to) return true } } return false }
  const ROUTES = ['/app/dashboard', '/app/camino', '/app/talk', '/app/skill-map', '/app/delivery/entra', '/app/context/resumes', '/app/permisos', '/app/diary', '/app/data', '/app/plan', '/app/evidence', '/app/exercises', '/app/skill-map/direccion']
  for (const r of ROUTES) for (const [from, to] of [['es', 'en'], ['en', 'es']]) { const p = await open(U, { lang: from, url: r, wait: 2300 }); const ok = await toggle(p, to); const t = await body(p); const lang = await p.evaluate(() => document.documentElement.lang)
    // referencia: la misma ruta cargada directamente en el idioma destino
    const q = await open(U, { lang: to, url: r, wait: 2300 }); const ref = await body(q); await q.c.close()
    const refSet = new Set(ref.split('\n').map(x => x.trim()).filter(Boolean)); const leftover = t.split('\n').map(x => x.trim()).filter(x => x && !refSet.has(x))
    rec('cambio-idioma ' + from + '→' + to, r, leftover, { toggled: ok, htmlLang: lang, nDifieren: leftover.length }); await p.c.close() }
  fs.writeFileSync(OUT, JSON.stringify(rows, null, 1)); let n = 0
  for (const r of rows) { if (r.es.length || r.flow.startsWith('cambio')) { n++; console.log(`\n## ${r.flow} · ${r.step}${r.toggled === false ? '  (NO se pudo cambiar el idioma)' : ''}${r.nDifieren !== undefined ? '  diferencias vs carga directa: ' + r.nDifieren : ''}`); (r.flow.startsWith('cambio') ? r.lines.slice(0, 12) : r.es).forEach(x => console.log('   - ' + x.slice(0, 180))) } }
  console.log('\nflujos', rows.length, 'con sospechas/diferencias', n); await L.done(); process.exit(0) })().catch(e => { console.error(e); process.exit(1) })

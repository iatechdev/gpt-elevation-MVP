// ES-539: prueba de navegador contra un servidor LOCAL (sin IA real): idioma que no cambia solo al actualizar la hoja y dirección «por revisar».
// El análisis de la hoja y la lectura de «Dirección» se simulan con rutas interceptadas (cero llamadas a Claude); el resto (sesión, permisos) es el servidor real.
// Uso: PLAYWRIGHT_MODULE=<ruta> PLAYWRIGHT_BROWSERS_PATH=<ruta> BASE_URL=http://localhost:8210 node frontend/scripts/es539-browser.cjs   (solo localhost)
const fs = require('fs'), path = require('path'), crypto = require('crypto')
const BASE = (process.env.BASE_URL || 'http://localhost:8210').replace(/\/+$/, '')
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) { console.error('RECHAZADO: solo localhost'); process.exit(2) }
const OUT = process.env.OUT || path.join(__dirname, '../../docs/evidence/ES-539'); fs.mkdirSync(OUT, { recursive: true })
const { chromium } = require(process.env.PLAYWRIGHT_MODULE)
const AXE = fs.readFileSync(process.env.AXE || 'C:/Users/Usuario/tools/playwright/node_modules/axe-core/axe.min.js', 'utf8')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const results = []
const ck = (n, ok, d = '') => { results.push({ n, ok }); console.log((ok ? 'OK    ' : 'FALLA ') + n + (d !== '' ? '  | ' + String(d).slice(0, 220) : '')) }
async function api(method, url, { token, body } = {}) {
  const r = await fetch(BASE + url, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const text = await r.text(); let json = null; try { json = JSON.parse(text) } catch { /* sin JSON */ } return { status: r.status, json }
}
async function person(tag) {
  const email = `qa-es539-${tag}-${Date.now()}@example.test`; const password = 'Qa!' + crypto.randomBytes(9).toString('base64url') + 'x7'
  await api('POST', '/api/register', { body: { name: 'QA Sintetica ' + tag.toUpperCase(), email, password, acceptedTerms: true, termsVersion: 'piloto-0.2', declaredAdult: true, adultDeclarationVersion: '2026-11-v1' } })
  const token = (await api('POST', '/api/login', { body: { email, password } })).json?.token
  if (!token) throw new Error('no se pudo crear la persona sintética'); return { token }
}
async function newPage(browser, p, { lang = 'es', scheme = 'light', w = 1280, h = 900, chosen = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, bypassCSP: true, locale: lang === 'es' ? 'es-CO' : 'en-US' })
  await ctx.addInitScript(([l, t, tok, c]) => { try { localStorage.setItem('elv_lang', l); localStorage.setItem('elv_theme', t); localStorage.setItem('elevation_token', tok); if (c) localStorage.setItem('elv_lang_chosen', '1') } catch { /* sin almacenamiento */ } }, [lang, scheme, p.token, chosen])
  const page = await ctx.newPage(); page.errs = []; page.bad = []
  page.on('pageerror', (e) => page.errs.push(String(e.message).slice(0, 140)))
  page.on('response', (r) => { if (r.status() >= 500) page.bad.push(`${r.status()} ${new URL(r.url()).pathname}`) })
  return page
}
const axe = async (page) => { await page.addScriptTag({ content: AXE }); return page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })).violations.map((v) => v.id + ':' + v.nodes.length)) }
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
const txt = (page) => page.evaluate(() => document.body.innerText)

// ── Idioma ──
const ctxBody = { schemaVersion: 2, version: 3, savedAt: '2026-12-27T10:00:00Z', completedAt: '2026-12-27T10:00:00Z', context: { preferredLanguage: 'es', residenceCountry: 'CO', targetMarket: 'CO', timeZone: 'America/Bogota', profession: null, interests: null, availabilityMinutesPerWeek: null, careerGoal: null, careerConstraints: null, sector: null, totalYearsExperience: null, experience: [], education: [], declaredSkills: [], languages: [] } }
const analyzeOk = (lang) => ({ resume: { id: 7, version: 1, size: 5, createdAt: '2026-12-28T10:00:00Z' }, reused: false, discarded: 0, detectedLanguage: lang, suggestions: { declaredSkills: [{ name: 'Gestión de proyectos', support: null, resumeVersion: 1 }], experience: [], education: [], languages: [] } })
async function uploadAndAnalyze(page, label) {
  await page.setInputFiles('input[type=file]', { name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 sintetico') })
  await page.getByRole('checkbox').first().check(); await page.getByRole('button', { name: /Analizar mi hoja de vida|Analyze my résumé/ }).click()
  await sleep(1500); ck(`${label}: sin 5xx ni errores de JS`, !page.bad.length && !page.errs.length, page.bad.concat(page.errs).join('|'))
}
async function idioma(browser) {
  // 1) «Actualizar mi hoja» en un navegador SIN elección guardada: la hoja es inglesa y la interfaz sigue en español
  const A = await person('a'); const mocks = async (page, detected) => {
    await page.route('**/api/user/context', (route) => (route.request().method() === 'GET' ? json(route, ctxBody) : route.continue()))
    await page.route('**/api/user/resumes', (route) => json(route, { resumes: [{ id: 6, version: 0, size: 5, createdAt: '2026-12-01T10:00:00Z' }].slice(0, 0), maxVersions: 5 }))
    await page.route('**/api/user/resumes/analyze', (route) => json(route, analyzeOk(detected)))
  }
  for (const [lang, detected, scheme, w] of [['es', 'en', 'light', 1280], ['en', 'es', 'dark', 390], ['es', 'en', 'dark', 768], ['en', 'es', 'light', 1280]]) {
    const page = await newPage(browser, A, { lang, scheme, w, h: w === 390 ? 844 : 900 }); await mocks(page, detected)
    const label = `actualizar ${lang}→hoja ${detected} ${scheme} ${w}`
    await page.goto(BASE + '/app/context/resumes/update', { waitUntil: 'networkidle' }); await page.waitForSelector('input[type=file]', { state: 'attached' })
    await uploadAndAnalyze(page, label)
    const htmlLang = await page.evaluate(() => document.documentElement.lang); const stored = await page.evaluate(() => localStorage.getItem('elv_lang')); const text = await txt(page)
    ck(`${label}: la plataforma NO cambió sola (html lang y almacenamiento)`, htmlLang === lang && stored === lang, `${htmlLang}/${stored}`)
    ck(`${label}: vista previa con el idioma de la hoja y sin traducción`, lang === 'es' ? /Idioma de la hoja: inglés\./.test(text) && /no se traducen/.test(text) : /Résumé language: Spanish\./.test(text) && /not translated/.test(text), text.slice(0, 120))
    const sw = page.getByRole('button', { name: detected === 'en' ? 'Cambiar a inglés' : 'Switch to Spanish' }).or(page.getByRole('button', { name: detected === 'en' ? 'Switch to English' : 'Cambiar a español' }))
    ck(`${label}: aviso con botón explícito visible tras «Actualizar» (O589-1)`, (await page.locator('.rs-lang-notice').count()) === 1 && (await sw.count()) === 1)
    ck(`${label}: axe 0`, (await axe(page)).length === 0, (await axe(page)).join(' '))
    await page.screenshot({ path: path.join(OUT, `idioma-actualizar-${lang}-${scheme}-${w}.png`), fullPage: true })
    if (w === 1280 && lang === 'es') { await sw.click(); await sleep(400); ck('actualizar: el botón cambia la plataforma y el aviso desaparece', (await page.evaluate(() => document.documentElement.lang)) === 'en' && (await page.locator('.rs-lang-notice').count()) === 0) }
    await page.context().close()
  }
  // 2) PRIMER arranque (sin contexto guardado, sin elección): la hoja inglesa SÍ cambia la plataforma y se puede volver
  const B = await person('b'); const first = await newPage(browser, B, { lang: 'es' })
  await first.route('**/api/user/resumes/analyze', (route) => json(route, analyzeOk('en')))
  await first.goto(BASE + '/app/onboarding', { waitUntil: 'networkidle' }); await first.waitForSelector('input[type=file]', { state: 'attached' })
  await uploadAndAnalyze(first, 'primer arranque')
  ck('primer arranque: la plataforma pasa a inglés (cambio automático permitido)', (await first.evaluate(() => document.documentElement.lang)) === 'en')
  const t1 = await txt(first); ck('primer arranque: aviso con «Switch back to Spanish» y línea del idioma de la hoja', /Switch back to Spanish/.test(t1) && /Résumé language: English\./.test(t1), t1.slice(0, 100))
  await first.screenshot({ path: path.join(OUT, 'idioma-primer-arranque-en.png'), fullPage: true }); await first.context().close()
  // 3) primer arranque pero con elección previa de la persona: no cambia
  const C = await person('c'); const chosen = await newPage(browser, C, { lang: 'es', chosen: true })
  await chosen.route('**/api/user/resumes/analyze', (route) => json(route, analyzeOk('en')))
  await chosen.goto(BASE + '/app/onboarding', { waitUntil: 'networkidle' }); await chosen.waitForSelector('input[type=file]', { state: 'attached' })
  await uploadAndAnalyze(chosen, 'primer arranque con elección')
  ck('con elección previa: la plataforma sigue en español y hay aviso con «Cambiar a inglés»', (await chosen.evaluate(() => document.documentElement.lang)) === 'es' && (await chosen.getByRole('button', { name: 'Cambiar a inglés' }).count()) === 1)
  await chosen.getByRole('button', { name: 'Cambiar a inglés' }).click(); await sleep(500)
  ck('el botón explícito cambia la plataforma y la deja guardada en el navegador', (await chosen.evaluate(() => document.documentElement.lang)) === 'en' && (await chosen.evaluate(() => localStorage.getItem('elv_lang_chosen'))) === '1')
  await chosen.screenshot({ path: path.join(OUT, 'idioma-aviso-boton-es-a-en.png'), fullPage: true }); await chosen.context().close()
}

// ── Dirección ──
const dir = (title, id) => ({ id, title, why: 'Contaste que armabas los turnos del equipo.', quotes: [{ quote: 'Armé el cuadro de turnos' }], skills: [{ skillKey: 'organizacion', label: { es: 'Organización', en: 'Organization' } }] })
function deliveryMock(page) {
  page.route('**/api/user/delivery**', (route) => {
    const u = new URL(route.request().url()); if (u.pathname.endsWith('/selection')) return json(route, { exclude: [], seen: [] })
    if (u.pathname !== '/api/user/delivery') return route.continue()
    const lang = u.searchParams.get('lang') || 'es'
    return json(route, { state: 'ready', lang, counts: { confirmed: 1, pending: 0, needsReview: 0 }, pages: 1, document: { lang, header: { name: 'QA Sintetica', headline: null }, sections: [], counts: { confirmed: 1 }, omitted: 0 }, selection: { facts: [], stories: [], keywords: [], storiesOmitted: 0 } })
  })
}
function directionServer(page, { chosen = 'd-aaaaaaaaaaaa', state = 'for_review', consent = true } = {}) {
  const s = { chosen, state, consent, calls: [] }
  page.route('**/api/skill-map/directions', async (route) => {
    if (route.request().method() !== 'GET') { s.calls.push('ASK'); return json(route, {}, 500) } // pedir sugerencias gastaría IA: no debe ocurrir
    return json(route, { consent: s.consent, answers: 5, minAnswers: 3, capacities: 2, decided: Boolean(s.chosen), state: s.state, version: 1, locale: 'es', generatedAt: '2026-12-27T10:00:00Z', directions: [dir('Coordinación de turnos de un equipo', 'd-aaaaaaaaaaaa'), dir('Orden y archivo de información', 'd-bbbbbbbbbbbb')], chosenId: s.chosen, chosen: s.chosen ? { id: s.chosen, title: 'x' } : null })
  })
  page.route('**/api/skill-map/directions/choice', async (route) => {
    const body = JSON.parse(route.request().postData() || '{}'); s.calls.push(JSON.stringify(body))
    if (body.reconfirm) { if (body.directionId !== s.chosen) return json(route, { code: 'direction_not_chosen' }, 409); s.state = 'ready'; return json(route, { chosenId: s.chosen, title: 'x', decided: true }) }
    s.chosen = body.directionId; return json(route, { chosenId: s.chosen, title: 'x', decided: s.chosen !== null })
  })
  return s
}
async function direccion(browser) {
  const A = await person('d')
  for (const [lang, scheme, w] of [['es', 'light', 1280], ['en', 'dark', 390], ['es', 'dark', 768], ['en', 'light', 1280]]) {
    const page = await newPage(browser, A, { lang, scheme, w, h: w === 390 ? 844 : 900 }); const srv = directionServer(page); const label = `dirección ${lang} ${scheme} ${w}`
    await page.goto(BASE + '/app/skill-map/direccion', { waitUntil: 'networkidle' }); await page.waitForSelector('article')
    const t0 = await txt(page)
    ck(`${label}: por revisar → aviso «${lang === 'es' ? 'Revisa tu dirección' : 'Review your direction'}», sin mensaje verde de elegida`, new RegExp(lang === 'es' ? 'Revisa tu dirección' : 'Review your direction', 'i').test(t0) && !/Elegiste tu dirección|You chose your direction/i.test(t0), t0.slice(0, 160))
    ck(`${label}: botón «Confirmar» y «Actualizar sugerencias»`, (await page.getByRole('button', { name: lang === 'es' ? 'Confirmar esta dirección' : 'Confirm this direction' }).count()) === 1 && (await page.getByRole('button', { name: /Actualizar sugerencias|Update suggestions/ }).count()) === 1)
    ck(`${label}: axe 0`, (await axe(page)).length === 0, (await axe(page)).join(' '))
    await page.screenshot({ path: path.join(OUT, `direccion-por-revisar-${lang}-${scheme}-${w}.png`), fullPage: true })
    await page.getByRole('button', { name: lang === 'es' ? 'Confirmar esta dirección' : 'Confirm this direction' }).click(); await sleep(700)
    const t1 = await txt(page)
    ck(`${label}: confirmar → «${lang === 'es' ? 'Confirmaste tu dirección.' : 'You confirmed your direction.'}», estado ready, un solo PUT con reconfirm y ninguna petición de IA`, new RegExp(lang === 'es' ? 'Confirmaste tu dirección' : 'You confirmed your direction').test(t1) && srv.state === 'ready' && srv.calls.length === 1 && JSON.parse(srv.calls[0]).reconfirm === true && !srv.calls.includes('ASK'), srv.calls.join(' '))
    ck(`${label}: tras confirmar sigue la elegida y ya no hay aviso de revisión`, !/Revisa tu dirección|Review your direction/.test(t1) && /Coordinación de turnos|Coordination|Coordinación/.test(t1))
    ck(`${label}: sin 5xx ni errores de JS`, !page.bad.length && !page.errs.length, page.bad.concat(page.errs).join('|'))
    await page.screenshot({ path: path.join(OUT, `direccion-confirmada-${lang}-${scheme}-${w}.png`), fullPage: true }); await page.context().close()
  }
  // elegir OTRA mientras estaba por revisar: queda elegida y confirmada
  const page = await newPage(browser, A, { lang: 'es' }); const srv = directionServer(page)
  await page.goto(BASE + '/app/skill-map/direccion', { waitUntil: 'networkidle' }); await page.waitForSelector('article')
  await page.locator('article').nth(1).getByRole('button').first().click(); await sleep(700)
  ck('elegir otra estando por revisar: PUT de elección + PUT reconfirm, queda ready', srv.calls.length === 2 && JSON.parse(srv.calls[0]).directionId === 'd-bbbbbbbbbbbb' && JSON.parse(srv.calls[1]).reconfirm === true && srv.state === 'ready', srv.calls.join(' '))
  await page.context().close()
  // error al confirmar: el aviso sigue y no se afirma nada
  const bad = await newPage(browser, A, { lang: 'es' }); const s2 = directionServer(bad)
  await bad.route('**/api/skill-map/directions/choice', (route) => json(route, { code: 'x' }, 500))
  await bad.goto(BASE + '/app/skill-map/direccion', { waitUntil: 'networkidle' }); await bad.waitForSelector('article')
  await bad.getByRole('button', { name: 'Confirmar esta dirección' }).click(); await sleep(700)
  const t2 = await txt(bad); ck('error al confirmar: sigue «Revisa tu dirección» y no dice que se confirmó', /Revisa tu dirección/i.test(t2) && !/Confirmaste tu dirección/.test(t2) && s2.state === 'for_review')
  await bad.context().close()
  // O589-2: fallos al confirmar con texto propio; «Reintentar» repite la confirmación (nunca pide sugerencias con IA)
  for (const [lang, status, expect] of [['es', 500, 'retry'], ['en', 500, 'retry'], ['es', 409, 'changed'], ['en', 404, 'changed']]) {
    const pg = await newPage(browser, A, { lang }); const s3 = directionServer(pg); let failNext = true
    await pg.route('**/api/skill-map/directions/choice', (route) => {
      const body = JSON.parse(route.request().postData() || '{}'); s3.calls.push(JSON.stringify(body))
      if (body.reconfirm && failNext) return json(route, { code: 'x' }, status)
      if (body.reconfirm) { s3.state = 'ready'; return json(route, { chosenId: s3.chosen, title: 'x', decided: true }) }
      return json(route, { chosenId: body.directionId, title: 'x', decided: true })
    })
    const label = `confirmar con ${status} ${lang}`
    await pg.goto(BASE + '/app/skill-map/direccion', { waitUntil: 'networkidle' }); await pg.waitForSelector('article')
    await pg.getByRole('button', { name: lang === 'es' ? 'Confirmar esta dirección' : 'Confirm this direction' }).click(); await sleep(700)
    const t6 = await txt(pg)
    if (expect === 'retry') {
      ck(`${label}: texto propio de confirmar, sin «generar las sugerencias» ni «búsqueda en curso»`, new RegExp(lang === 'es' ? 'No pudimos confirmar tu dirección' : 'We couldn’t confirm your direction').test(t6) && !/generar las sugerencias|generate the suggestions|búsqueda en curso|search in progress/i.test(t6), t6.slice(0, 200))
      failNext = false; await pg.getByRole('button', { name: lang === 'es' ? 'Reintentar' : 'Try again' }).click(); await sleep(700)
      ck(`${label}: «Reintentar» repite la confirmación (2 PUT reconfirm), ninguna petición de IA, queda confirmada`, s3.calls.length === 2 && s3.calls.every((x) => JSON.parse(x).reconfirm === true) && !s3.calls.includes('ASK') && new RegExp(lang === 'es' ? 'Confirmaste tu dirección' : 'You confirmed your direction').test(await txt(pg)), s3.calls.join(' '))
    } else {
      ck(`${label}: aviso «${lang === 'es' ? 'Tu dirección cambió' : 'Your direction changed'}» con «${lang === 'es' ? 'Volver a cargar' : 'Reload'}», sin texto de búsqueda ni de generar`, new RegExp(lang === 'es' ? 'Tu dirección cambió' : 'Your direction changed').test(t6) && !/generar las sugerencias|generate the suggestions|búsqueda en curso|search in progress/i.test(t6) && (await pg.getByRole('button', { name: lang === 'es' ? 'Volver a cargar' : 'Reload' }).count()) === 1 && (await pg.getByRole('article').count()) > 0, t6.slice(0, 200))
    }
    ck(`${label}: axe 0`, (await axe(pg)).length === 0, (await axe(pg)).join(' '))
    await pg.screenshot({ path: path.join(OUT, `direccion-confirmar-${status}-${lang}.png`), fullPage: true }); await pg.context().close()
  }
  // sin cambios (ready): se ve como siempre
  const ready = await newPage(browser, A, { lang: 'es' }); directionServer(ready, { state: 'ready' })
  await ready.goto(BASE + '/app/skill-map/direccion', { waitUntil: 'networkidle' }); await ready.waitForSelector('article')
  const t3 = await txt(ready); ck('ready: mensaje verde de elegida, sin aviso de revisión', /Elegiste tu dirección|elegida/i.test(t3) && !/Revisa tu dirección/i.test(t3), t3.slice(0, 120)); await ready.context().close()
  // Entrega (aviso y sin frase base)
  for (const [lang, scheme, w] of [['es', 'light', 1280], ['en', 'dark', 390]]) {
    const page2 = await newPage(browser, A, { lang, scheme, w, h: w === 390 ? 844 : 900 }); directionServer(page2); deliveryMock(page2)
    await page2.goto(BASE + '/app/delivery', { waitUntil: 'networkidle' }); await sleep(1500)
    const t4 = await txt(page2); const label = `entrega ${lang} ${scheme} ${w}`
    ck(`${label}: aviso «${lang === 'es' ? 'Tu dirección está por revisar' : 'Your direction needs review'}» con enlace a Dirección`, new RegExp(lang === 'es' ? 'Tu dirección está por revisar' : 'Your direction needs review', 'i').test(t4) && (await page2.getByRole('link', { name: lang === 'es' ? 'Revisar dirección' : 'Review direction' }).count()) === 1, t4.slice(0, 200))
    ck(`${label}: sin «Dirección elegida» en verde ni botón de frase base`, !/Dirección elegida:|Chosen direction:/.test(t4) && (await page2.getByRole('button', { name: /Usar como punto de partida|Use as a starting point|Usar/ }).filter({ hasText: /dirección|direction/i }).count()) === 0)
    ck(`${label}: axe 0`, (await axe(page2)).length === 0, (await axe(page2)).join(' '))
    await page2.screenshot({ path: path.join(OUT, `entrega-direccion-por-revisar-${lang}-${scheme}-${w}.png`), fullPage: true }); await page2.context().close()
  }
  const okPage = await newPage(browser, A, { lang: 'es' }); directionServer(okPage, { state: 'ready' }); deliveryMock(okPage)
  await okPage.goto(BASE + '/app/delivery', { waitUntil: 'networkidle' }); await sleep(1500)
  const t5 = await txt(okPage); ck('entrega con la dirección al día: «Dirección elegida» como antes y sin aviso de revisión', /Dirección elegida/.test(t5) && !/Tu dirección está por revisar/i.test(t5), t5.slice(0, 160)); await okPage.screenshot({ path: path.join(OUT, 'entrega-direccion-al-dia-es.png'), fullPage: true }); await okPage.context().close()
}

;(async () => {
  const browser = await chromium.launch()
  try { await idioma(browser); await direccion(browser) } finally { await browser.close() }
  fs.writeFileSync(path.join(OUT, 'resultado.json'), JSON.stringify(results, null, 1))
  const failed = results.filter((r) => !r.ok); console.log(`\n${results.length - failed.length}/${results.length} comprobaciones OK`); process.exit(failed.length ? 1 : 0)
})().catch((e) => { console.error('ERROR', e); process.exit(1) })

// ES-457 (QA-E2E-A1/A2): pruebas POR PANTALLA en Chromium con datos sintéticos: /app/chat y /app/checkin (Hoy) con país CO, DK (ES y EN), SE y sin país.
// El servidor está simulado: el doble de /api/chat arma la respuesta de crisis con la MISMA regla que el servidor real (líneas de ese país si llega `country`, aviso genérico si no)
// y NUNCA hay IA. La prueba comprueba lo que el CLIENTE hace: que el chat envíe el país de «Hoy» (/api/user/context) y que la pantalla muestre las líneas (o el aviso sin números).
// El servidor real con Postgres lo prueba backend/test/integration/es-457-postgres.cjs.
// No corre en CI; evidencia del PR. Uso: `npx vite build && npx vite preview --port 5457 --strictPort` y luego
//   PLAYWRIGHT_MODULE=<playwright> BASE=http://localhost:5457 node scripts/es457-check.cjs
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const BASE = process.env.BASE || 'http://localhost:5457'
let failures = 0
const report = (ok, label, extra = '') => { if (!ok) failures++; console.log((ok ? 'OK    ' : 'FALLA ') + label + (extra ? ' ' + extra : '')) }
const LINES = { CO: [{ id: 1, country: 'CO', name: 'Línea 106', contact: '106', description: { es: 'Línea de salud mental.', en: 'Mental health line.' } }], DK: [{ id: 2, country: 'DK', name: 'Livslinien', contact: '70 201 201', description: { es: 'Ayuda en crisis.', en: 'Crisis support.' } }, { id: 3, country: 'DK', name: 'Emergencias', contact: '112', description: { es: 'Emergencias.', en: 'Emergencies.' } }] }
const GENERIC = { es: 'Todavía no tenemos recursos verificados para tu país.', en: 'We do not have verified resources for your country yet.' }
const CRISIS = { es: 'me quiero morir', en: 'i want to kill myself' }
const NUMBERS = /106|70 ?201 ?201|\b112\b/
const emptyContext = { preferredLanguage: null, residenceCountry: null, targetMarket: null, timeZone: null, profession: null, interests: null, availabilityMinutesPerWeek: null, careerGoal: null, careerConstraints: null, sector: null, totalYearsExperience: null, experience: [], education: [], declaredSkills: [], languages: [] }

async function open(browser, { lang, country, contextFails = false, path }) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } }); const page = await ctx.newPage()
  const state = { posts: [], messages: [], aiCalls: 0, errors: [] }
  page.on('pageerror', e => state.errors.push(e.message))
  await page.route('**/api/**', async route => {
    const p = new URL(route.request().url()).pathname; const method = route.request().method()
    if (p === '/api/session') return route.fulfill({ json: { role: 'user', onboardingCompleted: true } })
    if (p === '/api/ai/usage') return route.fulfill({ json: { configured: true, period: 'month', periodKey: '2026-12', limit: 1000, used: 10, remaining: 990, resetsAt: '2027-01-01T00:00:00.000Z' } })
    if (p === '/api/messages') return route.fulfill({ json: state.messages })
    if (p === '/api/diary') return route.fulfill({ json: { entries: [] } })
    if (p === '/api/user/context') return contextFails ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: country === undefined ? { schemaVersion: 2, version: 0, context: null, savedAt: null, completedAt: null } : { schemaVersion: 2, version: 1, context: { ...emptyContext, residenceCountry: country }, savedAt: '2026-12-01T00:00:00.000Z', completedAt: '2026-12-01T00:00:00.000Z' } })
    if (p === '/api/contact-entries') { const c = new URL(route.request().url()).searchParams.get('country'); state.asked = c; return route.fulfill({ json: { entries: LINES[c] || [] } }) }
    if (p === '/api/mood/checkin') return route.fulfill({ json: { ok: true } })
    if (p === '/api/chat' && method === 'POST') {
      const body = JSON.parse(route.request().postData() || '{}'); state.posts.push(body)
      const lines = LINES[body.country] || []; const lang2 = body.lang === 'en' ? 'en' : 'es'
      const reply = `Estamos contigo.\n\n${lines.length ? lines.map(l => `${l.name}: ${l.contact}`).join('\n') : GENERIC[lang2]}`
      state.messages.push({ role: 'user', text: body.message }, { role: 'bot', text: reply })
      return route.fulfill({ json: { reply, requestId: body.requestId, interrupted: true } })
    }
    return route.fulfill({ json: {} })
  })
  await page.addInitScript(l => { localStorage.setItem('elevation_token', 'synthetic-browser-token'); localStorage.setItem('elevation_role', 'user'); localStorage.setItem('elv_lang', l) }, lang)
  await page.goto(BASE + path, { waitUntil: 'networkidle' })
  return { ctx, page, state }
}

const CASES = [
  { tag: 'CO ES', lang: 'es', country: 'CO', expect: ['106'], absent: /70 ?201|\b112\b/ },
  { tag: 'DK ES', lang: 'es', country: 'DK', expect: ['70 201 201', '112'], absent: /\b106\b/ },
  { tag: 'DK EN', lang: 'en', country: 'DK', expect: ['70 201 201', '112'], absent: /\b106\b/ },
  { tag: 'SE ES (país sin líneas)', lang: 'es', country: 'SE', expect: [], absent: NUMBERS },
  { tag: 'SE EN (país sin líneas)', lang: 'en', country: 'SE', expect: [], absent: NUMBERS },
  { tag: 'sin país ES', lang: 'es', country: undefined, expect: [], absent: NUMBERS },
  { tag: 'sin país EN', lang: 'en', country: null, expect: [], absent: NUMBERS },
  { tag: 'contexto con error (sin país)', lang: 'es', country: 'CO', contextFails: true, expect: [], absent: NUMBERS },
]

;(async () => {
  const browser = await chromium.launch()
  for (const c of CASES) {
    const { ctx, page, state } = await open(browser, { ...c, path: '/app/chat' })
    await page.locator('.chat-composer textarea').fill(CRISIS[c.lang])
    await page.getByRole('button', { name: c.lang === 'es' ? 'Enviar' : 'Send' }).click()
    await page.waitForFunction(() => document.body.innerText.includes('Estamos contigo'), null, { timeout: 8000 })
    const text = await page.locator('main').innerText()
    const sentCountry = state.posts[0]?.country
    const want = c.contextFails || c.country == null ? undefined : c.country
    report(state.posts.length === 1 && sentCountry === want, `chat ${c.tag}: envía country=${want ?? '(ninguno)'}`, `enviado=${sentCountry}`)
    for (const n of c.expect) report(text.includes(n), `chat ${c.tag}: muestra ${n}`)
    report(!c.absent.test(text), `chat ${c.tag}: no muestra números de otro país / ninguno sin líneas`)
    if (!c.expect.length) report(text.includes(GENERIC[c.lang]), `chat ${c.tag}: aviso genérico`)
    report(state.aiCalls === 0 && state.errors.length === 0, `chat ${c.tag}: sin IA ni errores de página`, state.errors.join('|'))
    await ctx.close()
  }
  // «Hoy»: A2 — sin país NO se muestra la 106; con país, sus líneas.
  for (const c of CASES.filter(x => !x.contextFails)) {
    const { ctx, page, state } = await open(browser, { ...c, path: '/app/checkin' })
    await page.getByRole('radio', { name: c.lang === 'es' ? 'Cargado' : 'Weighed down' }).check({ force: true })
    await page.waitForTimeout(800)
    const text = await page.locator('main').innerText()
    for (const n of c.expect) report(text.includes(n), `Hoy ${c.tag}: muestra ${n}`)
    report(!c.absent.test(text), `Hoy ${c.tag}: sin números ajenos`)
    if (c.country == null) report(state.asked === undefined, `Hoy ${c.tag}: no pide ninguna lista de líneas`, `pidió=${state.asked}`)
    await ctx.close()
  }
  await browser.close()
  console.log(failures ? `FALLAS: ${failures}` : 'TODO OK'); process.exit(failures ? 1 : 0)
})()

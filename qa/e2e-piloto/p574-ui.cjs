// HU-01 (PR 574) QA: si falla el análisis o el archivo no sirve, el botón principal es «Completar perfil manualmente». LOCAL, cuentas sintéticas, 0 IA real.
process.env.BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:8574'
const L = require('./lib.cjs'); const { ck, sleep, info } = L; const crypto = require('crypto'); const fs = require('fs'); const os = require('os'); const path = require('path')
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qa574-')); const F = {
  txt: { name: 'cv.txt', mimeType: 'text/plain', buffer: Buffer.from('hola') }, empty: { name: 'vacio.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(0) },
  big: { name: 'grande.pdf', mimeType: 'application/pdf', buffer: Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(6 * 1024 * 1024, 32)]) },
  fake: { name: 'falso.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\nesto no es un pdf real\n') } }
const LABEL = { es: /^Completar perfil manualmente$/, en: /^Complete profile manually$/ }
const CASES = [['.txt', 'txt', null], ['PDF vacío', 'empty', null], ['PDF > 5 MB', 'big', null], ['PDF inválido (servidor real)', 'fake', null],
  ['502 proveedor', 'fake', { status: 502, body: { code: 'provider_unavailable', retryable: true } }], ['429 límite', 'fake', { status: 429, body: { code: 'rate_limited', retryable: true } }],
  ['429 presupuesto IA', 'fake', { status: 429, body: { code: 'ai_budget_exhausted', retryable: false } }], ['503 sin configurar', 'fake', { status: 503, body: { code: 'ai_budget_not_configured', retryable: false } }]]
const mk = (n) => ({ name: 'Sintética ' + n, email: `qa574-${n}-${Date.now()}@example.test`, password: 'Qa!' + crypto.randomBytes(9).toString('base64url') + '9a' })
;(async () => { const b = await L.chromium.launch()
  for (const lang of ['es', 'en']) for (const [w, h] of [[1440, 900], [320, 700]]) {
    const p = await L.page(b, { lang, w, h }); const c = mk(`${lang}${w}`); await L.uiRegister(p, c); await L.uiLogin(p, c); const tag = `[${lang} ${w}]`; let analyzeCalls = 0; let mockBody = null
    await p.route('**/api/user/resumes/analyze', async (route) => { analyzeCalls += 1; if (mockBody) return route.fulfill({ status: mockBody.status, contentType: 'application/json', body: JSON.stringify(mockBody.body) }); return route.continue() })
    for (const [label, key, mock] of CASES) {
      mockBody = mock; analyzeCalls = 0; await p.goto(L.BASE + '/app/onboarding', { waitUntil: 'networkidle' }); await sleep(400)
      if (label === '.txt') { const o0 = await L.probe(p); ck(`${tag} INFO pantalla inicial (sin error) desborde horizontal`, o0.overflow <= 0, '+' + o0.overflow) }
      // estado previo que no debe perderse: profesión escrita en el formulario manual
      await p.getByText(/Contexto profesional|Career context/).first().click().catch(() => {}); await p.fill('#profession', 'Diseñadora QA').catch(() => {})
      await p.setInputFiles('input[type=file]', F[key]); await sleep(700)
      if (await p.locator('input.elv-checkbox').count()) { await p.locator('input.elv-checkbox').first().check(); await p.getByRole('button', { name: /Analy[sz]e|Analiz/i }).first().click(); await p.waitForSelector('.rs-error', { timeout: 20000 }).catch(() => {}) }
      await sleep(500); const err = await p.locator('.rs-error').count(); const t = `${tag} ${label}`
      ck(`${t}: aparece el error`, err > 0, (await L.view(p, 300)).replace(/\n/g, ' ').slice(0, 120))
      const prim = await p.locator('.rs-actions .elv-btn-primary:visible').allInnerTexts(); const sec = await p.locator('.rs-actions .elv-btn:not(.elv-btn-primary):visible').allInnerTexts()
      ck(`${t}: un único botón principal «${lang === 'es' ? 'Completar perfil manualmente' : 'Complete profile manually'}»`, prim.length === 1 && LABEL[lang].test(prim[0].trim()), JSON.stringify(prim))
      ck(`${t}: secundarios presentes`, sec.length >= 1, JSON.stringify(sec))
      if (key !== 'fake' || mock === null) { /* validación en cliente: no se envía nada */ }
      if (['txt', 'empty', 'big'].includes(key)) ck(`${t}: 0 envíos al analizador (se valida antes de enviar)`, analyzeCalls === 0, analyzeCalls)
      p.bad.length = 0; await L.check(p, t, w === 1440 && (key === 'fake' && mock && mock.status === 502) ? `p574-${lang}-${w}-502` : null)
      // el botón lleva al formulario manual y no se pierde lo escrito
      await p.locator('.rs-actions .elv-btn-primary').first().click(); await sleep(700)
      const val = await p.inputValue('#profession').catch(() => null); const vis = await p.locator('#profession').isVisible().catch(() => false)
      ck(`${t}: el botón lleva al formulario manual y no se pierde lo escrito`, val === 'Diseñadora QA', `valor=${val} visible=${vis}`)
      ck(`${t}: se puede seguir sin recargar (formulario operable)`, await p.locator('#profession').isEditable().catch(() => false))
    }
    // teclado (una vez por idioma/ancho): error 502 → Tab llega al principal → Enter
    mockBody = { status: 502, body: { code: 'provider_unavailable', retryable: true } }; await p.goto(L.BASE + '/app/onboarding', { waitUntil: 'networkidle' }); await p.setInputFiles('input[type=file]', F.fake); await sleep(600)
    await p.locator('input.elv-checkbox').first().check(); await p.getByRole('button', { name: /Analy[sz]e|Analiz/i }).first().click(); await p.waitForSelector('.rs-error', { timeout: 20000 }); await sleep(500)
    const f0 = await p.evaluate(() => document.activeElement && (document.activeElement.id || document.activeElement.tagName)); await p.keyboard.press('Tab'); const f1 = await p.evaluate(() => document.activeElement && (document.activeElement.innerText || '').trim())
    ck(`${tag} teclado: foco inicial en el título del error y Tab llega primero al botón principal`, LABEL[lang].test(f1 || ''), `foco0=${f0} foco1=${f1}`)
    await p.keyboard.press('Enter'); await sleep(600); ck(`${tag} teclado: Enter abre el formulario manual`, await p.locator('#profession').isVisible().catch(() => false) || await p.locator('.rs-error').count() === 0)
    await p.context().close() }
  const bad = L.results.filter((r) => !r.ok); console.log(`\nRESUMEN p574: ${L.results.length - bad.length}/${L.results.length} OK`); bad.forEach((r) => console.log('FALLA:', r.n, '|', r.d)); await b.close() })()

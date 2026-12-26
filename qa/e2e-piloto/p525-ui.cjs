// ES-525 (PR 570) QA E2E en navegador, LOCAL (127.0.0.1:8570), cuentas sintéticas, 0 IA. Llenar a mano → paso 1 hecho → Hablar desbloqueado; ES y EN; solo profesión/intereses.
process.env.BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:8570'
const L = require('./lib.cjs'); const { ck, sleep, info } = L; const crypto = require('crypto'); const fs = require('fs')
const mk = (n) => ({ name: 'Sintética ' + n, email: `qa570-${n}-${Date.now()}@example.test`, password: 'Qa!' + crypto.randomBytes(9).toString('base64url') + '9a' })
async function fill(p, { prof, handMade, lang0 = 'es', draft = false }) {
  await p.goto(L.BASE + '/app/onboarding', { waitUntil: 'networkidle' }); await p.locator('button', { hasText: /llenarlo a mano|fill it in myself/i }).first().click(); await sleep(400)
  await p.getByText(/Contexto profesional|Career context/).first().click(); await sleep(500)
  await p.locator('input[name=entry]').first().check({ force: true }); await p.selectOption('#preferredLanguage', lang0); await p.fill('#profession', prof)
  if (handMade) {
    await p.fill('#exp-role-0', 'Diseñadora de producto').catch(async () => { await p.locator('button', { hasText: /Añadir otra experiencia|Add another experience/ }).click(); await p.fill('#exp-role-0', 'Diseñadora de producto') })
    await p.fill('#exp-org-0', 'Estudio Norte'); await p.fill('#exp-period-0', '2020–2024').catch(() => {})
    await p.locator('button', { hasText: /Añadir educación|Add education/ }).click(); await sleep(200); await p.fill('#edu-title-0', 'Diseño Industrial'); await p.fill('#edu-inst-0', 'Universidad Sintética')
    await p.fill('#skill-new', 'Power BI'); await p.locator('button', { hasText: /^Añadir habilidad$|^Add skill$/ }).click(); await sleep(200)
    await p.locator('button', { hasText: /Añadir idioma|Add language/ }).click(); await sleep(200); await p.fill('#lang-name-0', 'Español'); await p.fill('#lang-level-0', 'nativo')
  }
  const done = p.waitForResponse((r) => /\/api\/user\/context/.test(r.url()) && r.request().method() === 'PUT', { timeout: 8000 }).catch(() => null)
  await (draft ? p.locator('button', { hasText: /Guardar avance|Save progress/ }).first() : p.locator('button[type=submit]')).click(); const r = await done; await sleep(1500); if (!r) { console.log('SIN PUT. inválidos:', await p.evaluate(() => [...document.querySelectorAll('[aria-invalid=true]')].map(e => e.id + ':' + (document.getElementById(e.getAttribute('aria-describedby')||'')||{}).innerText).join(' ; '))); console.log((await L.view(p, 3000)).replace(/\n/g, ' | ').slice(-700)); await p.screenshot({ path: 'C:/Users/Usuario/tools/qa570/out/nosave.png', fullPage: true }) } return r ? r.status() : 0
}
;(async () => { const b = await L.chromium.launch(); const out = {}
  for (const lang of ['es', 'en']) {
    const p = await L.page(b, { lang }); const c = mk(lang); fs.writeFileSync(`C:/Users/Usuario/tools/qa570/creds-${lang}.json`, JSON.stringify(c))
    await L.uiRegister(p, c); await L.uiLogin(p, c)
    await p.goto(L.BASE + '/app/camino', { waitUntil: 'networkidle' }); await sleep(800); const before = await L.view(p, 500); info(lang, 'ANTES camino:', before.replace(/\n/g, ' | ').slice(0, 260))
    const st = await fill(p, { prof: 'Diseñadora', handMade: true, lang0: lang }); ck(`[${lang}] guardar contexto a mano → 200`, st === 200, st); info(lang, 'URL tras guardar:', p.url())
    await p.goto(L.BASE + '/app/camino', { waitUntil: 'networkidle' }); await sleep(1200); const after = await L.view(p, 700); info(lang, 'DESPUÉS camino:', after.replace(/\n/g, ' | ').slice(0, 330))
    const api = await p.evaluate(async () => (await (await fetch('/api/user/camino', { headers: { Authorization: 'Bearer ' + localStorage.getItem('elevation_token') } })).json()))
    ck(`[${lang}] API camino: paso 1 «done», paso 2 «now»`, api.steps[0].state === 'done' && api.steps[1].state === 'now', JSON.stringify(api.steps.slice(0, 2)))
    ck(`[${lang}] camino: texto del paso 1 hecho (sin «subiste tu hoja»)`, (lang === 'es' ? /Tus datos de partida están confirmados/ : /Your starting data is confirmed/).test(after) && !/Subiste tu hoja|You uploaded your résumé/.test(after), after.replace(/\n/g, ' | ').slice(250, 520))
    await p.screenshot({ path: `C:/Users/Usuario/tools/qa570/out/camino-${lang}.png` })
    await p.getByRole('link', { name: lang === 'es' ? /Continuar/ : /Continue/ }).first().click(); await sleep(2500); ck(`[${lang}] «Continuar» lleva a Hablar`, /\/app\/talk/.test(p.url()), p.url())
    const talk = await L.view(p, 900); info(lang, 'HABLAR:', talk.replace(/\n/g, ' | ').slice(0, 400)); ck(`[${lang}] Hablar NO está bloqueado por «sin datos confirmados»`, !/confirma tu hoja|confirm your résumé|nothing confirmed|no hay datos confirmados|aún no has confirmado/i.test(talk), '')
    const chk = await L.check(p, `[${lang}] Hablar`, `talk-${lang}`)
    await p.goto(L.BASE + '/app/context/resumes/review', { waitUntil: 'networkidle' }); await sleep(1500); const rev = await L.view(p, 1500); info(lang, 'LO QUE ENTENDIMOS:', rev.replace(/\n/g, ' | ').slice(0, 520))
    ck(`[${lang}] «Lo que entendimos» muestra lo escrito a mano con su marca de origen`, /Estudio Norte/.test(rev) && /Power BI/.test(rev) && (lang === 'es' ? /Lo dijiste tú/ : /You told us|You said/i).test(rev), '')
    await p.screenshot({ path: `C:/Users/Usuario/tools/qa570/out/entendimos-${lang}.png`, fullPage: true }); await p.context().close() }
  { const p = await L.page(b, { lang: 'es' }); const c = mk('borrador'); await L.uiRegister(p, c); await L.uiLogin(p, c); const st = await fill(p, { prof: 'Diseñadora', handMade: true, lang0: 'es', draft: true }); ck('[es] «Guardar avance» (borrador) → 200', st === 200, st)
    const api = await p.evaluate(async () => (await (await fetch('/api/user/camino', { headers: { Authorization: 'Bearer ' + localStorage.getItem('elevation_token') } })).json())); ck('[es] borrador: el paso 1 NO avanza', api.steps[0].state === 'now', JSON.stringify(api.steps[0])); await p.context().close() }
  // solo profesión: no avanza y el mensaje es claro
  for (const lang of ['es', 'en']) { const p = await L.page(b, { lang }); const c = mk('solo-' + lang); await L.uiRegister(p, c); await L.uiLogin(p, c)
    const st = await fill(p, { prof: 'Diseñadora', handMade: false, lang0: lang }); ck(`[${lang}] solo profesión: guardar → 200`, st === 200, st); const savedView = await L.view(p, 2500); ck(`[${lang}] solo profesión: la pantalla dice qué falta`, (lang === 'es' ? /Falta un paso para tu camino[\s\S]*experiencia[\s\S]*idioma/ : /One step left for your path[\s\S]*experience[\s\S]*language/).test(savedView), savedView.replace(/\n/g, ' | ').slice(0, 260)); await p.screenshot({ path: `C:/Users/Usuario/tools/qa570/out/falta-${lang}.png`, fullPage: true }); ck(`[${lang}] solo profesión: no se promete mapa ni se redirige (sigue en el formulario)`, /onboarding/.test(p.url()) && !/ya puedes ver tu mapa|you can see your skills map/i.test(savedView), p.url()); const saved = await L.view(p, 2500); ck(`[${lang}] solo profesión: la pantalla dice qué falta`, (lang === 'es' ? /Falta un paso para tu camino[\s\S]*experiencia[\s\S]*idioma/ : /One step left for your path[\s\S]*experience[\s\S]*language/).test(saved), saved.replace(/\n/g, ' | ').slice(0, 260)); await p.screenshot({ path: `C:/Users/Usuario/tools/qa570/out/falta-${lang}.png`, fullPage: true })
    await p.goto(L.BASE + '/app/camino', { waitUntil: 'networkidle' }); await sleep(1200); const v = await L.view(p, 700); info(lang, 'SOLO PROFESIÓN camino:', v.replace(/\n/g, ' | ').slice(0, 330)); await p.screenshot({ path: `C:/Users/Usuario/tools/qa570/out/solo-${lang}.png` })
    const api = await p.evaluate(async () => (await (await fetch('/api/user/camino', { headers: { Authorization: 'Bearer ' + localStorage.getItem('elevation_token') } })).json())); ck(`[${lang}] solo profesión: el paso 1 sigue en curso (sin datos que confirmar)`, api.steps[0].state === 'now', JSON.stringify(api.steps[0]))
    await p.context().close() }
  const bad = L.results.filter((r) => !r.ok); console.log(`\nRESUMEN p525-ui: ${L.results.length - bad.length}/${L.results.length} OK`); bad.forEach((r) => console.log('FALLA:', r.n, r.d)); await b.close() })()

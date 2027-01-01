const L = require('./lib.cjs'); const { ck, info, sleep } = L
const T = ['Las entregas se retrasaban; reorganicé las rutas por zonas en una hoja de cálculo y los tiempos bajaron cerca de un 20%.', 'Con los proveedores de transporte renegocié las tarifas de tres rutas: preparé una comparación de costos y propuse un contrato por volumen que aceptaron.', 'Al cambiar de empresa de transporte expliqué el cambio a los clientes y calmé sus dudas.']
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b); await L.uiLogin(p, L.creds().a); const tk = await L.token(p)
  await p.setInputFiles('input[type=file]', 'C:/Users/Usuario/qa-local-e2e/pdf/cv-es.pdf'); await sleep(800); await p.locator('input[type=checkbox]').first().check(); await p.getByRole('button', { name: /Analizar mi hoja/i }).click()
  await p.waitForResponse((r) => /resumes\/analyze/.test(r.url()), { timeout: 90000 }); await sleep(2000)
  await p.goto(L.BASE + '/app/context/resumes/review', { waitUntil: 'networkidle' }); await sleep(800)
  for (let i = 0; i < 6; i++) { await p.locator('button:has-text("Está bien")').first().click(); await sleep(350) }
  await p.getByRole('button', { name: /Seguir con lo confirmado/ }).click(); await p.waitForSelector('#cm-talk-answer', { timeout: 20000 })
  for (const m of T) { await p.fill('#cm-talk-answer', m); const t0 = Date.now(); await p.getByRole('button', { name: /^Enviar$/ }).click(); await p.waitForResponse((r) => /\/api\/chat/.test(r.url()) && r.request().method() === 'POST', { timeout: 90000 }).then((r) => info('turno', r.status(), Date.now() - t0, 'ms')); await sleep(2500) }
  console.log((await L.btns(p)).slice(5).join(' / ')); await b.close() })()

// Permiso de hoja de vida: elegir archivo + marcar casilla (SIN pulsar «Analizar»), retirar en /app/permisos, volver a dar. Sin IA.
const L = require('./lib.cjs'); const { ck, info, sleep } = L
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b, { w: 1280, h: 1200 }); await L.uiLogin(p, L.creds().a); const tk = await L.token(p)
  const st = async () => (await L.api('GET', '/api/consents', { token: tk })).json.consents.find((x) => x.purpose === 'resume_ai_reading')?.status
  await p.goto(L.BASE + '/app/onboarding', { waitUntil: 'networkidle' }); await p.setInputFiles('input[type=file]', 'C:/Users/Usuario/qa-local-e2e/pdf/cv-es.pdf'); await sleep(1200)
  info('botones tras elegir archivo', (await L.btns(p)).join(' | ')); const cb = p.locator('input[type=checkbox]'); info('casillas', await cb.count()); info('texto', (await L.view(p, 900)).replace(/\n/g, ' ').slice(0, 600))
  info('antes', await st()); await cb.first().check(); await sleep(1500); info('tras marcar la casilla:', await st(), '| llamadas', p.calls.filter((c) => !/GET/.test(c)).join(' | '))
  await p.goto(L.BASE + '/app/permisos', { waitUntil: 'networkidle' }); await sleep(700); info('PERMISOS:', (await L.view(p, 1600)).replace(/\n/g, ' ').slice(0, 900)); info('botones', (await L.btns(p)).join(' | '))
  const rb = p.getByRole('button', { name: /Retirar|Withdraw/ }); info('botones retirar', await rb.count())
  if (await rb.count() > 1) { await rb.last().click(); await sleep(1500) } else if (await rb.count()) { await rb.first().click(); await sleep(1500) }
  info('estado tras retirar', await st(), '| llamadas', p.calls.filter((c) => !/GET/.test(c)).join(' | ')); info('pantalla', (await L.view(p, 1200)).replace(/\n/g, ' ').slice(0, 700))
  await b.close() })()

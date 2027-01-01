// Armar tu mapa (solo hasta el consentimiento, sin aceptar) y permiso de hoja de vida (casilla sin pulsar «Analizar»): sin IA.
const L = require('./lib.cjs'); const { ck, info, sleep } = L
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b, { w: 390, h: 844 }); await L.uiLogin(p, L.creds().a); const tk = await L.token(p)
  const st = async (pu) => (await L.api('GET', '/api/consents', { token: tk })).json.consents.find((x) => x.purpose === pu)?.status
  await p.goto(L.BASE + '/app/skill-map/armar', { waitUntil: 'networkidle' }); await sleep(900); info('ARMAR:', (await L.view(p, 1500)).replace(/\n/g, ' ')); info('botones', (await L.btns(p)).join(' | ')); info('llamadas POST', p.calls.filter((c) => /POST/.test(c)).join(',') || '(ninguna)')
  await L.check(p, '[es 390] armar', 'P-es-390-armar'); ck('armar sin aceptar: insights_chat no decidido/retirado, sin propuestas', !p.calls.some((c) => /proposals/.test(c)), p.calls.join(','))
  await p.goto(L.BASE + '/app/onboarding', { waitUntil: 'networkidle' }); await sleep(600); const box = p.locator('input[type=checkbox]').first(); info('casillas en onboarding', await p.locator('input[type=checkbox]').count())
  const before = await st('resume_ai_reading'); await box.check().catch((e) => info('no se pudo marcar', e.message.slice(0, 80))); await sleep(1500); const after = await st('resume_ai_reading'); info('resume_ai_reading antes/después de marcar:', before, '/', after); info('llamadas', p.calls.filter((c) => !/GET/.test(c)).join(' | '))
  await p.goto(L.BASE + '/app/permisos', { waitUntil: 'networkidle' }); await sleep(700); info('PERMISOS tras marcar:', (await L.view(p, 1600)).replace(/\n/g, ' ')); info('botones', (await L.btns(p)).join(' | '))
  const rb = p.getByRole('button', { name: /Retirar|Withdraw/ }); if (await rb.count()) { await rb.first().click(); await sleep(1500); info('resume_ai_reading tras retirar:', await st('resume_ai_reading')); info('pantalla:', (await L.view(p, 900)).replace(/\n/g, ' ').slice(0, 500)) }
  info('insights_chat final', await st('insights_chat')); await b.close() })()

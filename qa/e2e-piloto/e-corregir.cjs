const L = require('./lib.cjs'); const { ck, info, sleep } = L
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b); await L.uiLogin(p, L.creds().a)
  await p.goto(L.BASE + '/app/skill-map/respaldos/comunicacion', { waitUntil: 'networkidle' }); await sleep(1200)
  await p.getByRole('button', { name: 'Corregir' }).click(); await sleep(600); console.log((await L.btns(p)).join('\n')); await p.screenshot({ path: L.OUT + '/E-corregir.png', fullPage: true })
  const ta = p.locator('textarea, input[type=text]').first(); if (await ta.count()) { info('campo:', JSON.stringify((await ta.inputValue()).slice(0, 120))); await ta.fill('Expliqué a los clientes el cambio de empresa de transporte y respondí sus dudas.'); await p.getByRole('button', { name: /Guardar/ }).first().click(); await sleep(2500); info('llamadas', p.calls.filter((c) => /PATCH|POST|DELETE/.test(c)).join(' | ')); console.log((await L.view(p, 900))) }
  await b.close() })()

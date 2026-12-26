const L = require('./lib.cjs'); const { ck, info, sleep } = L
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b); await L.uiLogin(p, L.creds().a); const tk = await L.token(p)
  await p.goto(L.BASE + '/app/skill-map', { waitUntil: 'networkidle' }); await sleep(1500)
  await p.getByText('Relieve', { exact: true }).first().click(); await sleep(600); await p.screenshot({ path: L.OUT + '/E-relieve.png' }); await p.getByText('Radar', { exact: true }).first().click(); await sleep(300)
  await L.check(p, '[es 1280] Tu mapa', 'E-mapa')
  await p.getByRole('link', { name: 'Ver respaldos' }).first().click(); await sleep(2500); info('url', p.url()); console.log(await L.view(p, 2200)); console.log((await L.btns(p)).join('\n')); await p.screenshot({ path: L.OUT + '/E-ver-respaldos.png', fullPage: true })
  await L.check(p, '[es 1280] Respaldos', null); await b.close() })()

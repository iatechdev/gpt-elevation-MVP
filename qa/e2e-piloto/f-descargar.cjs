const L = require('./lib.cjs'); const { ck, info, sleep } = L
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b); await L.uiLogin(p, L.creds().a)
  await p.goto(L.BASE + '/app/delivery/competencias', { waitUntil: 'networkidle' }); await sleep(1000)
  const cbs = p.locator('input[type=checkbox]'); await cbs.nth(1).uncheck(); await cbs.nth(3).uncheck()
  await p.getByRole('link', { name: 'Continuar' }).click(); await sleep(1500); await p.getByRole('link', { name: 'Ir a descargar' }).click(); await sleep(2000)
  info('url', p.url()); console.log(await L.view(p, 3500)); console.log((await L.btns(p)).join('\n')); await p.screenshot({ path: L.OUT + '/F-descargar.png', fullPage: true }); await b.close() })()

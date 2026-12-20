const L = require('./lib.cjs'); const { ck, info, sleep } = L
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b); await L.uiLogin(p, L.creds().a)
  await p.goto(L.BASE + '/app/delivery/competencias', { waitUntil: 'networkidle' }); await sleep(1200)
  const cbs = p.locator('input[type=checkbox]'); info('casillas', await cbs.count(), 'marcadas', await p.locator('input[type=checkbox]:checked').count())
  await cbs.nth(1).uncheck(); await cbs.nth(3).uncheck(); await sleep(300); info('marcadas tras excluir 2:', await p.locator('input[type=checkbox]:checked').count())
  await p.getByRole('link', { name: 'Continuar' }).click(); await sleep(2000); info('url', p.url()); console.log(await L.view(p, 2500)); console.log((await L.btns(p)).join('\n')); await p.screenshot({ path: L.OUT + '/F-paso3.png', fullPage: true })
  await p.getByRole('link', { name: 'Continuar' }).click().catch(()=>{}); await sleep(2000); info('url', p.url()); console.log(await L.view(p, 2800)); console.log((await L.btns(p)).join('\n')); await p.screenshot({ path: L.OUT + '/F-paso4.png', fullPage: true })
  console.log(p.calls.filter((c) => /delivery/.test(c)).join(' | ')); await b.close() })()

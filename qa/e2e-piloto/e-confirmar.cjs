const L = require('./lib.cjs'); const { ck, info, sleep } = L
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b); await L.uiLogin(p, L.creds().a); const tk = await L.token(p)
  await p.goto(L.BASE + '/app/skill-map/confirmar', { waitUntil: 'networkidle' }); await sleep(1500)
  await p.locator('input[type=checkbox]').nth(1).check(); await sleep(300); ck('botón refleja 1 elegido', /Confirmar 1 respaldo/.test(await p.evaluate(() => document.body.innerText)))
  await p.getByRole('button', { name: /Confirmar 1 respaldo/ }).click(); await sleep(3500); info('url', p.url()); info('llamadas', p.calls.filter((c) => /POST|PATCH|DELETE/.test(c)).join(' | '))
  console.log(await L.view(p, 1500)); await p.screenshot({ path: L.OUT + '/E-tras-confirmar.png', fullPage: true })
  const m = await L.api('GET', '/api/skill-map', { token: tk }); const s = m.json.skills.map((x) => `${x.skillKey}: estado=${x.state} nivel=${JSON.stringify(x.review && x.review.level)} respaldos=${x.backingCount} tope=${x.levelCeiling} deficit=${x.deficit}`); console.log(s.join('\n'))
  const cam = await p.goto(L.BASE + '/app/camino', { waitUntil: 'networkidle' }); await sleep(1500); console.log('--- camino'); console.log(await L.view(p, 1800)); await p.screenshot({ path: L.OUT + '/E-camino.png', fullPage: true }); await b.close() })()

const L = require('./lib.cjs'); const { ck, info, sleep } = L
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b); await L.uiLogin(p, L.creds().a); const tk = await L.token(p)
  await p.goto(L.BASE + '/app/skill-map/armar', { waitUntil: 'networkidle' }); await sleep(800); const t0 = Date.now(); await p.getByRole('button', { name: 'Autorizar' }).click()
  await p.waitForResponse((r) => /backing\/proposals/.test(r.url()), { timeout: 90000 }).then((r) => info('proposals', r.status(), Date.now() - t0, 'ms')).catch(() => info('sin POST proposals')); await sleep(3000); info('url', p.url().replace(L.BASE, '')); info('llamadas', p.calls.filter((c) => !/GET/.test(c)).join(' | '))
  console.log((await L.view(p, 2600)).replace(/\n/g, ' ')); console.log((await L.btns(p)).slice(5).join(' / ')); await L.check(p, '[es 1280] respaldos propuestos', 'R2-propuestas')
  const c = await L.api('GET', '/api/consents', { token: tk }); info('insights_chat:', JSON.stringify(c.json.consents.find((x) => x.purpose === 'insights_chat'))); await b.close() })()

const L = require('./lib.cjs'); const { ck, info, sleep } = L
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b); await L.uiLogin(p, L.creds().a); const tk = await L.token(p)
  const t0 = Date.now(); await p.goto(L.BASE + '/app/skill-map/confirmar', { waitUntil: 'networkidle' }); await sleep(8000); info('ms', Date.now() - t0)
  info('llamadas', p.calls.filter((c) => !/GET \/api\/(landing|session|user\/context)/.test(c)).join(' | ')); console.log(await L.view(p, 3500)); console.log((await L.btns(p)).join('\n')); await p.screenshot({ path: L.OUT + '/E-confirmar-vista.png', fullPage: true }); await b.close() })()

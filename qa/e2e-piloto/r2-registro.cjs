const L = require('./lib.cjs'); const { ck, info, sleep } = L
;(async () => { const b = await L.chromium.launch(); const C = L.creds()
  { const p = await L.page(b, { w: 1280 }); await p.goto(L.BASE + '/', { waitUntil: 'networkidle' }); console.log((await L.view(p, 6000)).replace(/\n/g, ' ').slice(1800, 4200)); await p.screenshot({ path: L.OUT + '/R2-landing.png', fullPage: true }); await L.check(p, '[es 1280] landing con demo', null); await p.context().close() }
  { const p = await L.page(b); await L.uiRegister(p, C.a); ck('registro R2', p.calls.some((c) => /register 201/.test(c)), p.calls.join(',')); await p.context().close() }
  await b.close() })()

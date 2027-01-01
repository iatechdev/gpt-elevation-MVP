const L = require('./lib.cjs'); const { sleep } = L
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b, { w: 1440, h: 900 }); await L.uiLogin(p, L.creds().a)
  await p.goto(L.BASE + '/app/context/resumes/update', { waitUntil: 'networkidle' }); await sleep(800); console.log(p.url().replace(L.BASE, '')); console.log((await L.view(p, 500)).replace(/\n/g, ' ')); await p.screenshot({ path: L.OUT + '/upd-' + process.argv[2] + '.png' }); await b.close() })()

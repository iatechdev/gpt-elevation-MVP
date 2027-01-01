const L = require('./lib.cjs'); const { ck, info, sleep } = L
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b); await L.uiLogin(p, L.creds().a); const tk = await L.token(p)
  await p.goto(L.BASE + '/app/bridge', { waitUntil: 'networkidle' }); await sleep(1500); const t = await L.view(p, 6000); const i = t.indexOf('Análisis con IA'); console.log(t.slice(i, i + 900).replace(/\n/g, ' ')); console.log((await L.btns(p)).filter((x) => /Retirar|permiso|chat|Autorizar|conversación/i.test(x)).join(' / '))
  await L.check(p, '[es 1280] El Puente', 'R2-puente'); await b.close() })()

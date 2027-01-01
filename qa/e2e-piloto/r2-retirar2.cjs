const L = require('./lib.cjs'); const { ck, info, sleep } = L
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b); await L.uiLogin(p, L.creds().a); const tk = await L.token(p)
  await p.goto(L.BASE + '/app/bridge', { waitUntil: 'networkidle' }); await sleep(1200); await p.getByRole('button', { name: 'Retirar todo' }).click(); await sleep(1200); console.log((await L.btns(p)).filter((x) => /Sí|Confirm|Retirar|Cancel/i.test(x)).join(' / '))
  const yes = p.getByRole('button', { name: /^(Sí|Confirmar|Retirar)/ }).last(); if (await yes.count()) await yes.click(); await sleep(2000); info('llamadas', p.calls.filter((c) => !/GET/.test(c)).join(' | '))
  const c = await L.api('GET', '/api/consents', { token: tk }); const x = c.json.consents.find((y) => y.purpose === 'insights_chat'); ck('retirar permiso: insights_chat revocado', x.status === 'revoked', JSON.stringify(x))
  const pr = await L.api('POST', '/api/skill-map/backing/proposals', { token: tk, body: { locale: 'es' } }); ck('sin permiso, el servidor rechaza proponer (403)', pr.status === 403, pr.status)
  await p.goto(L.BASE + '/app/skill-map/armar', { waitUntil: 'networkidle' }); await sleep(1500); console.log((await L.view(p, 700)).replace(/\n/g, ' ').slice(0, 400)); await b.close() })()

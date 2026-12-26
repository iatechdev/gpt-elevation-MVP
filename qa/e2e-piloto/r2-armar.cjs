const L = require('./lib.cjs'); const { ck, info, sleep } = L
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b); await L.uiLogin(p, L.creds().a); const tk = await L.token(p)
  await p.goto(L.BASE + '/app/talk', { waitUntil: 'networkidle' }); await sleep(800); await p.getByRole('link', { name: 'Ir al mapa' }).click(); await sleep(3000); info('url', p.url()); console.log(await L.view(p, 2000)); console.log((await L.btns(p)).slice(5).join(' / ')); await L.check(p, '[es 1280] Armar tu mapa', 'R2-armar')
  const c0 = await L.api('GET', '/api/consents', { token: tk }); info('insights_chat antes:', JSON.stringify(c0.json.consents.find((x) => x.purpose === 'insights_chat')))
  const ahora = p.getByRole('button', { name: /Ahora no/ }).or(p.getByRole('link', { name: /Ahora no/ })); ck('existe «Ahora no»', await ahora.count() > 0)
  const u0 = await L.api('GET', '/api/ai/usage', { token: tk }); await ahora.first().click(); await sleep(2500); info('tras «Ahora no»:', p.url().replace(L.BASE, '')); console.log((await L.view(p, 900)).replace(/\n/g, ' ').slice(0, 700)); console.log(p.calls.filter((c) => !/GET/.test(c)).join(' | '))
  const u1 = await L.api('GET', '/api/ai/usage', { token: tk }); ck('«Ahora no»: no gasta IA', u1.json.used === u0.json.used, u0.json.used + '→' + u1.json.used)
  const c1 = await L.api('GET', '/api/consents', { token: tk }); ck('«Ahora no»: no concede insights_chat', (c1.json.consents.find((x) => x.purpose === 'insights_chat') || {}).status !== 'granted', JSON.stringify(c1.json.consents.find((x) => x.purpose === 'insights_chat')))
  for (const r of ['/app/camino', '/app/delivery', '/app/talk']) { await p.goto(L.BASE + r, { waitUntil: 'networkidle' }); await sleep(600); ck(`tras «Ahora no» ${r} abre sin IA`, new URL(p.url()).pathname.startsWith('/app/'), p.url().replace(L.BASE, '')) }
  await p.screenshot({ path: L.OUT + '/R2-tras-ahorano.png' }); await b.close() })()

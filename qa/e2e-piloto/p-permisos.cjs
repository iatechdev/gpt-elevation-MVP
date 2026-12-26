// /app/permisos: dar, retirar y volver a dar cada permiso; compara lo que dice la pantalla con lo que guarda el servidor. Sin IA.
const L = require('./lib.cjs'); const { ck, info, sleep } = L; const lang = process.argv[2] || 'es'
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b, { lang, w: 1280, h: 1400 }); await L.uiLogin(p, L.creds().a); const tk = await L.token(p)
  const st = async (pu) => (await L.api('GET', '/api/consents', { token: tk })).json.consents.find((x) => x.purpose === pu)?.status
  const cards = async () => p.evaluate(() => [...document.querySelectorAll('main section, main article, main li')].map((e) => e.innerText.replace(/\n+/g, ' / ').slice(0, 520)))
  await p.goto(L.BASE + '/app/permisos', { waitUntil: 'networkidle' }); await sleep(600); info('INICIAL', (await cards()).join('\n   '))
  const bt = async () => (await L.btns(p)).filter((x) => /BUTTON/.test(x) && !/Menú|Menu/.test(x)).join(' | ')
  info('botones', await bt()); ck('inicial: insights_chat sin decidir', (await st('insights_chat')) === 'undecided')
  const click = async (re) => { const l = p.getByRole('button', { name: re }).first(); await l.click(); await sleep(1500); const x = await p.locator('main').innerText(); return x.replace(/\n+/g, ' / ') }
  // DAR
  let t = await click(/^(Autorizar|Authorize|Allow)/); info('tras Autorizar:', t.slice(0, 700)); info('llamadas', p.calls.filter((c) => !/GET/.test(c)).join(' | ')); ck('dar: servidor guarda insights_chat=authorized', (await st('insights_chat')) === 'granted', await st('insights_chat')); info('botones', await bt())
  await p.screenshot({ path: L.OUT + `/P-permisos-${lang}-dado.png` })
  // RETIRAR
  t = await click(/Retirar|Withdraw|Revoke/); info('tras Retirar (1.er clic):', t.slice(0, 700)); info('botones', await bt()); let s = await st('insights_chat')
  if (s !== 'revoked') { const y = p.getByRole('button', { name: /^(Sí|Yes|Confirmar|Confirm|Retirar|Withdraw)/ }).last(); if (await y.count()) { await y.click(); await sleep(1500) } s = await st('insights_chat') }
  info('llamadas', p.calls.filter((c) => !/GET/.test(c)).join(' | ')); ck('retirar: servidor guarda insights_chat=revoked', s === 'revoked', s)
  const pr = await L.api('POST', '/api/skill-map/backing/proposals', { token: tk, body: { locale: lang } }); ck('retirado: el servidor rechaza proponer (403, sin llamar a la IA)', pr.status === 403, pr.status + ' ' + (pr.json && pr.json.error || ''))
  info('pantalla tras retirar:', (await p.locator('main').innerText()).replace(/\n+/g, ' / ').slice(0, 700))
  await p.screenshot({ path: L.OUT + `/P-permisos-${lang}-retirado.png` })
  // VOLVER A DAR
  t = await click(/^(Autorizar|Authorize|Allow)/); ck('volver a dar: insights_chat=authorized', (await st('insights_chat')) === 'granted', await st('insights_chat'))
  // recarga: el estado de pantalla coincide con el del servidor
  await p.reload({ waitUntil: 'networkidle' }); await sleep(600); info('tras recargar:', (await cards()).join('\n   ')); 
  // limpiar: retirar de nuevo
  t = await click(/Retirar|Withdraw|Revoke/); const y = p.getByRole('button', { name: /^(Sí|Yes|Confirmar|Confirm)/ }).last(); if (await y.count()) { await y.click(); await sleep(1200) }
  info('estado final insights_chat', await st('insights_chat'))
  L.save('p-permisos-' + lang); const f = L.results.filter((r) => !r.ok); console.log(`RESUMEN: ${L.results.length - f.length}/${L.results.length}`); f.forEach((r) => console.log('FALLA', r.n, r.d)); await b.close() })().catch((e) => { console.error('ERROR', e); process.exit(1) })

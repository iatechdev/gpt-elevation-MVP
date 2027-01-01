const L = require('./lib.cjs'); const { ck, info, sleep } = L
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b); await L.uiLogin(p, L.creds().a); const tk = await L.token(p)
  await p.goto(L.BASE + '/app/context/resumes/review', { waitUntil: 'networkidle' }); await sleep(800)
  // corregir la 1.ª tarjeta
  await p.getByRole('button', { name: 'Corregir' }).first().click(); await sleep(400); const ta = p.locator('textarea').first(); info('valor editable:', JSON.stringify((await ta.inputValue()).slice(0, 200)))
  await ta.fill('Coordinadora de logística y despachos'); await p.getByRole('button', { name: 'Guardar mi cambio' }).click(); await sleep(800)
  for (let i = 0; i < 5; i++) { await p.locator('button:has-text("Está bien")').first().click(); await sleep(400) }
  // quitar «comunicación con clientes» (la última habilidad)
  const card = p.locator('li,div,article').filter({ hasText: 'comunicación con clientes' }).last(); await card.getByRole('button', { name: 'Quitar' }).first().click(); await sleep(500)
  console.log((await L.view(p, 1200)).slice(-420))
  await p.getByRole('button', { name: /Seguir con lo confirmado/ }).click(); await sleep(2500); info('url tras seguir', p.url()); info('llamadas', p.calls.filter((c) => !/GET/.test(c)).join(' | '))
  const f = await L.api('GET', '/api/user/resume-facts', { token: tk }); const st = {}; (f.json.facts || []).forEach((x) => { st[x.status] = (st[x.status] || 0) + 1 }); info('estados', JSON.stringify(st))
  const first = f.json.facts[0]; info('1.ª corregida:', JSON.stringify(first.value), 'original:', JSON.stringify(first.original), first.status)
  ck('lo corregido conserva el original', !!first.original, JSON.stringify(first.original))
  const c = await L.api('GET', '/api/user/camino', { token: tk }); info('camino', JSON.stringify(c.json.steps.map((s) => s.key + ':' + s.state)))
  console.log(await L.view(p, 900)); await p.screenshot({ path: L.OUT + '/C-tras-confirmar.png' }); await b.close() })()

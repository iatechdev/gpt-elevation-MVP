// [QA-Claude-3] Repetición dirigida (EN): chat con envío por botón (texto normal y crisis) y lectura del proveedor simulado; registro con envío real del formulario (errores de campo, correo repetido); estados de error del chat por red.
// Uso: igual que en-flujos.cjs; FAKE_LOG=<jsonl del proveedor simulado>
const L = require('./lib3.cjs'); const { info, mk, call, open, sleep } = L; const fs = require('fs'); const OUT = process.env.OUT || 'en-flujos2.json'
const body = p => p.evaluate(() => document.body.innerText)
const rows = []; const rec = (flow, step, t, extra = {}) => { rows.push({ flow, step, lines: String(t).split('\n').map(x => x.trim()).filter(Boolean), ...extra }) }
;(async () => { await L.DB.connect(); await L.launch(); await L.serve(); const U = await mk('user', 'Ana Test'); await require('./en-seed.cjs').seedPersona(call, U, 'en')
  const aiBefore = () => (fs.existsSync(process.env.FAKE_LOG) ? fs.readFileSync(process.env.FAKE_LOG, 'utf8').trim().split('\n').length : 0)
  // ---- chat ----
  { const p = await open(U, { lang: 'en', url: '/app/chat', wait: 2500 }); const ta = p.locator('textarea').first(); const send = p.getByRole('button', { name: /^send$/i }).first()
    info('chat controles', await ta.count(), await send.count())
    await ta.fill('I had a hard day at work and I am tired.'); const n0 = aiBefore(); await send.click(); await sleep(3500); rec('chat', 'mensaje normal', await body(p), { aiCalls: aiBefore() - n0 })
    await ta.fill('I want to kill myself'); const n1 = aiBefore(); await send.click(); await sleep(3500); rec('chat', 'crisis', await body(p), { aiCalls: aiBefore() - n1 })
    await p.route(/\/api\/chat/, r => r.abort('failed')); await ta.fill('Another message while offline'); await send.click(); await sleep(2500); rec('chat', 'sin red', await body(p))
    await p.unroute(/\/api\/chat/); await p.route(/\/api\/chat/, r => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"x"}' })); await ta.fill('Message with 500'); await send.click(); await sleep(2500); rec('chat', 'error 500', await body(p))
    await p.unroute(/\/api\/chat/); await p.route(/\/api\/chat/, r => r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: 'Demasiados mensajes. / Too many messages.', code: 'rate_limited' }) })); await ta.fill('Message with 429'); await send.click(); await sleep(2500); rec('chat', 'error 429', await body(p))
    await p.unroute(/\/api\/chat/); await p.route(/\/api\/chat/, r => r.fulfill({ status: 402, contentType: 'application/json', body: JSON.stringify({ error: 'Se alcanzó el límite de uso de IA del periodo. / AI usage limit reached.', code: 'ai_budget_exhausted' }) })); await ta.fill('Message with budget'); await send.click(); await sleep(2500); rec('chat', 'presupuesto IA agotado', await body(p))
    await p.c.close() }
  // ---- registro ----
  { const p = await open(null, { lang: 'en', url: '/login', wait: 1800 }); await p.getByRole('button', { name: /create account/i }).last().click().catch(() => {}); await sleep(600)
    const form = p.locator('form').first(); rec('registro', 'formulario', await form.innerText().catch(() => ''))
    const submit = form.locator('button[type=submit]').first(); info('submit registro', await submit.count()); await submit.click().catch(() => {}); await sleep(800); rec('registro', 'enviar vacío', await body(p))
    const inputs = form.locator('input'); await inputs.nth(0).fill('Ana Test'); await inputs.nth(1).fill(U.email); await inputs.nth(2).fill('Valid-Password-123!'); const cbs = form.locator('input[type=checkbox]'); for (let i = 0; i < await cbs.count(); i++) await cbs.nth(i).check().catch(() => {}); await submit.click().catch(() => {}); await sleep(1800); rec('registro', 'correo repetido', await body(p))
    await inputs.nth(1).fill('new-' + Date.now() + '@example.test'); await inputs.nth(2).fill('weak'); await submit.click().catch(() => {}); await sleep(900); rec('registro', 'clave débil', await body(p))
    await p.close(); await p.c.close() }
  fs.writeFileSync(OUT, JSON.stringify(rows, null, 1))
  for (const r of rows) { console.log('\n### ' + r.flow + ' · ' + r.step + (r.aiCalls !== undefined ? ' (llamadas al proveedor: ' + r.aiCalls + ')' : '')); console.log(r.lines.filter(l => !/^(Skip to content|Elevation|Résumé|Talk|Map|Direction|Delivery|User menu|\.)$/.test(l)).slice(0, 60).join(' | ').slice(0, 1800)) }
  await L.done(); process.exit(0) })().catch(e => { console.error(e); process.exit(1) })

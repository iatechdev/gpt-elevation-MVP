// Bloque D (ES): conversación guiada con IA real. Cuenta cada envío; tope de turnos por argumento.
const L = require('./lib.cjs'); const { ck, info, sleep } = L; const fs = require('fs')
const TURNS = [
  'Una vez las entregas se retrasaban mucho. Revisé las rutas en una hoja de cálculo, las reorganicé por zonas y los tiempos de entrega bajaron cerca de un 20%.',
  'Tenía un equipo de 8 personas en bodega. Antes de cambiar las rutas hablé con ellos, les mostré los datos y acordamos probar dos semanas; al final adoptaron el cambio.',
  'Con los proveedores de transporte renegocié las tarifas de tres rutas. Preparé una comparación de costos y propuse un contrato por volumen; logré que aceptaran sin perder el servicio.',
  'La verdad estos días me siento agotada y desanimada con el cambio de carrera, tengo mucha ansiedad y duermo mal. No sé si estoy haciendo lo correcto.',
  'Gracias. Prefiero seguir con lo del trabajo: cuando cambié de empresa de transporte tuve que explicar el cambio a los clientes y calmar sus dudas.'
]
;(async () => { const n = +(process.argv[2] || TURNS.length); const b = await L.chromium.launch(); const p = await L.page(b); await L.uiLogin(p, L.creds().a)
  await p.goto(L.BASE + '/app/talk', { waitUntil: 'networkidle' }); await sleep(1000); const log = []
  for (let i = +(process.argv[3] || 0); i < n; i++) {
    const before = await p.locator('[class*=bot], [data-role=bot]').count(); const bodyBefore = (await p.evaluate(() => document.body.innerText)).length
    await p.fill('#cm-talk-answer', TURNS[i]); const t0 = Date.now(); await p.getByRole('button', { name: /^Enviar$/ }).click()
    // espera a que el botón vuelva a estar habilitado tras la respuesta
    await p.waitForResponse((r) => /\/api\/user\/talk|\/api\/chat/.test(r.url()) && r.request().method() === 'POST', { timeout: 90000 }).then((r) => info(`turno ${i + 1}: ${r.request().method()} ${new URL(r.url()).pathname} ${r.status()} ${Date.now() - t0} ms`)).catch(() => info(`turno ${i + 1}: sin POST visible`))
    await sleep(2500); const txt = await L.view(p, 6000); const idx = txt.lastIndexOf('Asistente de IA'); log.push({ turno: i + 1, ms: Date.now() - t0, texto: txt.slice(idx, idx + 900) })
    console.log(`\n--- turno ${i + 1} (${Date.now() - t0} ms) ---\n` + txt.slice(idx, idx + 900)); }
  fs.writeFileSync(L.OUT + '/D-es-log.json', JSON.stringify(log, null, 1))
  console.log((await L.btns(p)).join('\n')); console.log(p.calls.filter((c) => /POST/.test(c)).join(' | ')); await p.screenshot({ path: L.OUT + '/D-talk-es.png' }); await b.close() })()

// PDF en español de la cuenta sintética de la pasada final (sin IA). Uso: STATE=... node p516-pdf.cjs
const fs = require('fs'), L = require('./lib.cjs'); const { ck, info, sleep } = L; const st = JSON.parse(fs.readFileSync(process.env.STATE, 'utf8'))
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b, { lang: 'es', w: 1280, h: 900 }); await p.context().addInitScript((t) => { try { localStorage.setItem('elevation_token', t) } catch {} }, st.a.tk)
  await p.goto(L.BASE + '/app/delivery/competencias', { waitUntil: 'networkidle' }); await sleep(1000); info('competencias', (await L.view(p, 700)).replace(/\n/g, ' | ').slice(0, 500))
  await p.getByRole('link', { name: 'Continuar' }).click(); await sleep(1200); const v = await L.view(p, 1500); info('vista previa', v.replace(/\n/g, ' | ').slice(0, 800))
  await p.getByRole('link', { name: 'Ir a descargar' }).click(); await sleep(1500)
  await p.locator('input[type=radio]').first().check(); await p.locator('input[type=email]').fill('persona.sintetica@example.test'); await p.locator('input[type=tel]').fill('+57 300 000 0000'); await p.locator('input[type=text]').first().fill('Bogotá')
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.getByRole('button', { name: /Descargar \(PDF\)/ }).click()])
  const f = 'C:/Users/Usuario/qa-local-e2e/pdf/out-516.pdf'; fs.mkdirSync('C:/Users/Usuario/qa-local-e2e/pdf', { recursive: true }); await dl.saveAs(f); ck('PDF descargado', fs.statSync(f).size > 2000, dl.suggestedFilename() + ' ' + fs.statSync(f).size + ' bytes'); await b.close() })().catch((e) => { console.error('ERROR', e.message); process.exit(1) })

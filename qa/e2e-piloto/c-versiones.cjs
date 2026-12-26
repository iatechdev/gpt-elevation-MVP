const L = require('./lib.cjs'); const { ck, info, sleep } = L; const fs = require('fs')
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b); await L.uiLogin(p, L.creds().a); const tk = await L.token(p)
  await p.goto(L.BASE + '/app/context/resumes/update', { waitUntil: 'networkidle' }); await sleep(800); console.log((await L.view(p, 600)).slice(0, 500))
  await p.setInputFiles('input[type=file]', 'C:/Users/Usuario/qa-local-e2e/pdf/cv-es2.pdf'); await sleep(800)
  const cb = p.locator('input[type=checkbox]'); if (await cb.count()) { if (!(await cb.first().isChecked())) await cb.first().check() }
  console.log((await L.btns(p)).slice(6).join('\n'))
  await p.getByRole('button', { name: /Analizar|Actualizar|Subir/i }).first().click(); await sleep(9000); info('url', p.url()); console.log((await L.view(p, 900)))
  const r = await L.api('GET', '/api/user/resumes', { token: tk }); info('versiones', JSON.stringify(r.json.resumes.map((x) => x.version + ':' + x.id))); await b.close() })()

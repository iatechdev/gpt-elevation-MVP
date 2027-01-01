const L = require('./lib.cjs'); const { ck, info, sleep } = L; const fs = require('fs'), c = require('crypto')
;(async () => { const f = process.env.CREDS || 'C:/Users/Usuario/qa-local-e2e/creds.json'; const C = JSON.parse(fs.readFileSync(f, 'utf8'))
  if (!C.x) { C.x = { email: C.a.email.replace('-a@', '-x@'), password: 'Qa!' + c.randomBytes(9).toString('base64url') + 'x7', name: '<b>QA</b><img src=x onerror=alert(1)>' }; fs.writeFileSync(f, JSON.stringify(C, null, 1)) }
  const b = await L.chromium.launch(); const p = await L.page(b); p.on('dialog', (d) => { p.xss = true; d.dismiss() })
  await L.uiRegister(p, C.x); info('registro con nombre HTML:', p.calls.filter((x) => /register/.test(x)).join(','), p.url().replace(L.BASE, ''))
  if (p.calls.some((x) => /register 201/.test(x))) { await L.uiLogin(p, C.x); await sleep(1500); const html = await p.content(); ck('nombre con HTML: no se ejecuta ni se inyecta como elemento', !p.xss && (await p.locator('img[src="x"]').count()) === 0); info('el nombre se muestra como:', (await p.evaluate(() => document.body.innerText)).match(/<b>[^\n]*/)?.[0] || '(no visible)') } else ck('nombre con HTML: rechazado sin 5xx', p.calls.some((x) => /register 4\d\d/.test(x)) && p.bad.length === 0, p.calls.join(','))
  await b.close() })()

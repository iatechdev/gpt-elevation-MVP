// Cuenta B (EN): sube la hoja corta en inglés, la analiza y abre «Lo that understood».
const L = require('./lib.cjs'); const { ck, info, sleep } = L
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b, { lang: 'en' }); await L.uiLogin(p, L.creds().b)
  await p.setInputFiles('input[type=file]', 'C:/Users/Usuario/qa-local-e2e/pdf/cv-en.pdf'); await sleep(800); console.log((await L.view(p, 700)).slice(0, 600))
  await p.locator('input[type=checkbox]').first().check(); const t0 = Date.now(); await p.getByRole('button', { name: /Analy[sz]e/i }).click()
  await p.waitForResponse((r) => /resumes\/analyze/.test(r.url()), { timeout: 90000 }).then((r) => info('analyze EN', r.status(), Date.now() - t0, 'ms')); await sleep(2500)
  await p.goto(L.BASE + '/app/context/resumes/review', { waitUntil: 'networkidle' }); await sleep(1000); console.log(await L.view(p, 1500)); console.log((await L.btns(p)).slice(6, 16).join('\n')); await p.screenshot({ path: L.OUT + '/C-en-entendimos.png' }); await b.close() })()

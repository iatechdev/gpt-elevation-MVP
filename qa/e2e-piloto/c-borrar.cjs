const L = require('./lib.cjs'); const { ck, info, sleep } = L
;(async () => { const b = await L.chromium.launch(); const C = L.creds()
  { const p = await L.page(b); await L.uiLogin(p, C.a); const tk = await L.token(p); await p.goto(L.BASE + '/app/context/resumes', { waitUntil: 'networkidle' }); await sleep(800)
    await p.getByRole('button', { name: 'Borrar' }).first().click(); await p.getByRole('button', { name: /Sí, borrar esta versión/ }).click(); await sleep(1800)
    const r = await L.api('GET', '/api/user/resumes', { token: tk }); ck('borrar versión 2: queda solo la v1', r.json.resumes.length === 1 && r.json.resumes[0].version === 1, JSON.stringify(r.json.resumes.map((x) => x.version)))
    const f = await L.api('GET', '/api/user/resume-facts', { token: tk }); info('datos de A tras borrar v2:', f.json.facts.length, 'estados', JSON.stringify(f.json.facts.reduce((a, x) => (a[x.status] = (a[x.status] || 0) + 1, a), {}))) }
  { const p = await L.page(b, { lang: 'en' }); await L.uiLogin(p, C.b); const tk = await L.token(p); await p.goto(L.BASE + '/app/context/resumes', { waitUntil: 'networkidle' }); await sleep(800)
    await p.getByRole('button', { name: /Withdraw my permission/ }).click(); await sleep(600); console.log((await L.btns(p)).slice(6).join(' / '))
    await p.getByRole('button', { name: /Yes|Withdraw|Confirm/i }).last().click(); await sleep(2000)
    const r = await L.api('GET', '/api/user/resumes', { token: tk }); ck('retirar autorización (B): se borran sus hojas de vida', r.json.resumes.length === 0, JSON.stringify(r.json))
    const c = await L.api('GET', '/api/consents', { token: tk }); info('consentimiento resume_ai_reading de B:', JSON.stringify(c.json.consents.find((x) => x.purpose === 'resume_ai_reading')))
    console.log((await L.view(p, 700)).replace(/\n/g, ' ').slice(0, 500)); await p.screenshot({ path: L.OUT + '/C-retirar.png' }) }
  await b.close() })()

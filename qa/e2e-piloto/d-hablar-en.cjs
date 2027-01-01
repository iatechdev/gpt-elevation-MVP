const L = require('./lib.cjs'); const { ck, info, sleep } = L
const TURNS = ['Our first-reply times were slow, so I built a shared answer library with my team of five agents, and first replies got about 30% faster.', 'I asked each agent to add their best answers every Friday and I reviewed them for tone before publishing.']
;(async () => { const b = await L.chromium.launch(); const p = await L.page(b, { lang: 'en' }); await L.uiLogin(p, L.creds().b)
  await p.goto(L.BASE + '/app/context/resumes/review', { waitUntil: 'networkidle' }); await sleep(1000)
  for (let i = 0; i < 4; i++) { await p.locator('button:has-text("That’s right")').first().click(); await sleep(400) }
  await p.getByRole('button', { name: /Continue with what you confirmed/ }).click(); await sleep(3000); info('url', p.url()); await p.waitForSelector('#cm-talk-answer', { timeout: 20000 })
  for (let i = 0; i < 2; i++) { await p.fill('#cm-talk-answer', TURNS[i]); const t0 = Date.now(); await p.getByRole('button', { name: /^Send$/ }).click()
    await p.waitForResponse((r) => /\/api\/chat/.test(r.url()) && r.request().method() === 'POST', { timeout: 90000 }).then((r) => info(`turn ${i + 1}: ${r.status()} ${Date.now() - t0} ms`)); await sleep(2500) }
  const tk = await L.token(p); const t = await L.api('GET', '/api/user/talk', { token: tk }); t.json.messages.forEach((m) => console.log(m.role + ': ' + m.text)); await L.check(p, '[en 1280] Talk', 'D-talk-en'); await b.close() })()

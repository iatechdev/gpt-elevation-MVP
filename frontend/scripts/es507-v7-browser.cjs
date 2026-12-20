// ES-507: «Mis datos» y «Mis hojas de vida» en v7, en un navegador real con la API simulada (datos inventados; nada toca staging ni el dominio del piloto).
// Uso: BASE=http://localhost:5573 OUT=<carpeta> AXE=<axe.min.js> PLAYWRIGHT_MODULE=<ruta> node scripts/es507-v7-browser.cjs
const { chromium } = require(process.env.PLAYWRIGHT_MODULE)
const axeSource = require('fs').readFileSync(process.env.AXE, 'utf8')
const UUID = '123e4567-e89b-42d3-a456-426614174000'
const soon = () => new Date(Date.now() + 10 * 60 * 1000).toISOString()
const R = (id, version, size) => ({ id, version, createdAt: version === 2 ? '2026-12-20T10:00:00.000Z' : '2026-11-21T10:00:00.000Z', size, mimeType: 'application/pdf' })

async function setup(browser, { w, lang, theme, s = {} }) {
  const p = await browser.newPage({ viewport: { width: w, height: 900 } })
  await p.addInitScript(([l, t]) => { localStorage.setItem('elevation_token', 'fx'); localStorage.setItem('elevation_role', 'user'); localStorage.setItem('elv_lang', l); if (t === 'dark') localStorage.setItem('elv_theme', 'dark') }, [lang, theme])
  const calls = []
  await p.route('**/api/session', r => r.fulfill({ json: { role: 'user', onboardingCompleted: true } }))
  await p.route('**/api/exports/preview', async r => { calls.push('preview'); if (s.hang) return; if (s.prepare) return r.fulfill({ status: s.prepare.status, json: s.prepare.json ?? {} }); await r.fulfill({ json: { id: UUID, expiresAt: s.expired ? new Date(Date.now() + 1500).toISOString() : soon(), data: { profile: {}, journal: [1, 2], evidence: [1, 2, 3] } } }) })
  await p.route(`**/api/exports/${UUID}/download`, async r => { calls.push('download'); await r.fulfill({ json: { ok: true } }) })
  await p.route('**/api/account/deletion-requests', async r => { calls.push('delete'); if (s.deleteFail) return r.fulfill({ status: 500, json: { code: 'x' } }); await r.fulfill({ status: 201, json: { id: 'rcpt-1' } }) })
  await p.route('**/api/auth/logout', r => r.fulfill({ json: {} })); await p.route('**/api/logout', r => r.fulfill({ json: {} }))
  let list = s.list ?? [R(2, 2, 188000), R(1, 1, 175000)]; let consent = s.consent ?? true
  await p.route('**/api/user/resumes', r => { if (s.listFail) return r.fulfill({ status: 500, json: {} }); if (s.hangList) return; r.fulfill({ json: { resumes: list, maxVersions: 5 } }) })
  await p.route('**/api/user/resumes/*/file', r => r.fulfill({ body: '%PDF-1.4', contentType: 'application/pdf' }))
  await p.route(/\/api\/user\/resumes\/\d+$/, async r => { if (r.request().method() === 'DELETE') { const id = Number(r.request().url().split('/').pop()); calls.push('del-resume-' + id); list = list.filter(x => x.id !== id); return r.fulfill({ json: { deleted: true } }) } r.continue() })
  await p.route('**/api/consents', r => r.fulfill({ json: { consents: consent ? [{ purpose: 'resume_ai_reading', status: 'granted' }] : [] } }))
  await p.route('**/api/consents/resume_ai_reading', async r => { calls.push('withdraw'); consent = false; list = []; await r.fulfill({ json: { ok: true } }) })
  return { p, calls }
}

;(async () => {
  const b = await chromium.launch(); let bad = 0
  const fail = (...a) => { bad++; console.log('FALLA', ...a) }
  const D = '/app/data', V = '/app/context/resumes'
  // [nombre, ruta, escenario, selector de listo, pasos previos]
  const scenes = [
    ['datos-inicial', D, {}, '#data-export', null],
    ['datos-preparando', D, { hang: true }, '#data-export', async p => { await p.getByRole('button', { name: /Preparar mi archivo|Prepare my file/ }).click(); await p.waitForSelector('button[disabled]') }],
    ['datos-listo', D, {}, '#data-export', async p => { await p.getByRole('button', { name: /Preparar mi archivo|Prepare my file/ }).click(); await p.getByRole('button', { name: /Descargar archivo|Download file/ }).waitFor() }],
    ['datos-descargado', D, {}, '#data-export', async p => { await p.getByRole('button', { name: /Preparar mi archivo|Prepare my file/ }).click(); await p.getByRole('button', { name: /Descargar archivo|Download file/ }).click(); await p.waitForSelector('.pv-nt--ok') }],
    ['datos-vencido', D, { expired: true }, '#data-export', async p => { await p.getByRole('button', { name: /Preparar mi archivo|Prepare my file/ }).click(); await p.waitForSelector('.pv-hint[role=status]', { timeout: 6000 }) }],
    ['datos-error', D, { prepare: { status: 500 } }, '#data-export', async p => { await p.getByRole('button', { name: /Preparar mi archivo|Prepare my file/ }).click(); await p.waitForSelector('.pv-nt--err') }],
    ['datos-demasiadas', D, { prepare: { status: 429 } }, '#data-export', async p => { await p.getByRole('button', { name: /Preparar mi archivo|Prepare my file/ }).click(); await p.waitForSelector('.pv-nt--err') }],
    ['datos-sesion', D, { prepare: { status: 401 } }, '#data-export', async p => { await p.getByRole('button', { name: /Preparar mi archivo|Prepare my file/ }).click(); await p.waitForSelector('.pv-nt--err a') }],
    ['datos-apagada', D, { prepare: { status: 503, json: { code: 'data_rights_unavailable' } } }, '#data-export', async p => { await p.getByRole('button', { name: /Preparar mi archivo|Prepare my file/ }).click(); await p.waitForSelector('.pv-nt--err') }],
    ['datos-dialogo', D, {}, '#data-export', async p => { await p.getByRole('button', { name: /Quiero eliminar mi cuenta|I want to delete my account/ }).click(); await p.waitForSelector('dialog[open]') }],
    ['datos-palabra', D, {}, '#data-export', async p => { await p.getByRole('button', { name: /Quiero eliminar mi cuenta|I want to delete my account/ }).click(); await p.fill('#data-confirm', p.url().includes('x') ? '' : (await p.evaluate(() => document.documentElement.lang)) === 'en' ? 'DELETE' : 'ELIMINAR') }],
    ['datos-dialogo-error', D, { deleteFail: true }, '#data-export', async p => { await p.getByRole('button', { name: /Quiero eliminar mi cuenta|I want to delete my account/ }).click(); await p.fill('#data-confirm', (await p.evaluate(() => document.documentElement.lang)) === 'en' ? 'DELETE' : 'ELIMINAR'); await p.keyboard.press('Enter'); await p.waitForSelector('dialog .pv-nt--err') }],
    ['datos-recibida', D, {}, '#data-export', async p => { await p.getByRole('button', { name: /Quiero eliminar mi cuenta|I want to delete my account/ }).click(); await p.fill('#data-confirm', (await p.evaluate(() => document.documentElement.lang)) === 'en' ? 'DELETE' : 'ELIMINAR'); await p.keyboard.press('Enter'); await p.waitForSelector('.pv-nt--ok') }],
    ['hojas-versiones', V, {}, '#rs-versions', null],
    ['hojas-una', V, { list: [R(2, 2, 188000)] }, '#rs-versions', null],
    ['hojas-vacio', V, { list: [], consent: false }, '#rs-versions', null],
    ['hojas-cargando', V, { hangList: true }, '.pv-hint[role=status]', null],
    ['hojas-error', V, { listFail: true }, '.pv-nt--err', null],
    ['hojas-borrar-dialogo', V, {}, '#rs-versions', async p => { await p.locator('.pv-vi').first().getByRole('button', { name: /Borrar|Delete/ }).click(); await p.waitForSelector('dialog[open]') }],
    ['hojas-borrada', V, {}, '#rs-versions', async p => { await p.locator('.pv-vi').first().getByRole('button', { name: /Borrar|Delete/ }).click(); await p.locator('dialog .pv-b--danger').click(); await p.waitForSelector('.pv-nt--ok') }],
    ['hojas-retirar-dialogo', V, {}, '#rs-withdraw', async p => { await p.getByRole('button', { name: /Retirar mi autorización|Withdraw my permission/ }).click(); await p.waitForSelector('dialog[open]') }],
  ]
  for (const [name, route, s, ready, step] of scenes) for (const lang of ['es', 'en']) for (const theme of ['light', 'dark']) for (const w of (process.env.WIDTHS || '390,768,1280').split(',').map(Number)) {
    const { p, calls } = await setup(b, { w, lang, theme, s })
    await p.goto(process.env.BASE + route); try { await p.waitForSelector(ready, { timeout: 8000 }); if (step) await step(p) } catch (e) { console.log('NO LISTO', name, lang, theme, w, e.message.split('\n')[0], (await p.locator('body').innerText()).slice(0, 200)); bad++; await p.close(); continue }
    await p.waitForTimeout(250)
    await p.evaluate(axeSource)
    const violations = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map(v => v.id + ':' + v.nodes.length))
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)
    const h1 = await p.locator('h1').count()
    const small = await p.evaluate(() => [...document.querySelectorAll('.pv button, .pv a')].filter(e => e.offsetParent !== null && !e.closest('[hidden]')).map(e => e.getBoundingClientRect()).filter(r => r.height > 0 && r.height < 43.5).length)
    if (violations.length || overflow || h1 !== 1 || small) fail(name, lang, theme, w, violations, overflow ? 'desborde' : '', h1 !== 1 ? 'h1=' + h1 : '', small ? 'objetivos<44=' + small : '')
    if (theme === 'light' && lang === 'es') await p.screenshot({ path: `${process.env.OUT}/${name}-${w}.png`, fullPage: true })
    if (theme === 'dark' && lang === 'en' && w === 390) await p.screenshot({ path: `${process.env.OUT}/${name}-oscuro-en-390.png`, fullPage: true })
    await p.close()
  }
  // interacciones de teclado y llamadas
  {
    const { p, calls } = await setup(b, { w: 1280, lang: 'es', theme: 'light' }); await p.goto(process.env.BASE + '/app/data'); await p.waitForSelector('#data-export')
    const opener = p.getByRole('button', { name: 'Quiero eliminar mi cuenta' }); await opener.click(); await p.waitForSelector('dialog[open]')
    const active = await p.evaluate(() => document.activeElement?.tagName + '#' + document.activeElement?.id)
    console.log('foco al abrir el diálogo:', active)
    const confirmBtn = p.locator('dialog').getByRole('button', { name: 'Eliminar mi cuenta' }); if (!(await confirmBtn.isDisabled())) fail('confirmar debe estar desactivado sin la palabra')
    await p.keyboard.press('Enter'); if (calls.includes('delete')) fail('Enter sin palabra NO debe borrar')
    await p.keyboard.press('Escape'); await p.waitForTimeout(150)
    if (await p.locator('dialog[open]').count()) fail('Esc debe cerrar el diálogo'); const back = await p.evaluate(() => document.activeElement?.textContent); if (!/Quiero eliminar/.test(back || '')) fail('el foco debe volver al botón que abrió el diálogo', back)
    await opener.click(); await p.fill('#data-confirm', 'eliminar'); if (await confirmBtn.isDisabled()) fail('la palabra sin distinguir mayúsculas debe habilitar'); await p.keyboard.press('Enter'); await p.waitForSelector('.pv-nt--ok')
    console.log('borrar cuenta (simulado): llamadas', calls.join(','))
    await p.close()
  }
  {
    const { p, calls } = await setup(b, { w: 390, lang: 'es', theme: 'light' }); await p.goto(process.env.BASE + '/app/context/resumes'); await p.waitForSelector('#rs-versions')
    const names = await p.locator('.pv-vi').first().getByRole('button').evaluateAll(e => e.map(x => x.getAttribute('aria-label'))); console.log('nombres accesibles:', names.join(' | '))
    const cur = await p.locator('.pv-chip--ok').allInnerTexts(); console.log('chip vigente:', cur.join(','))
    await p.getByRole('button', { name: /Retirar mi autorización/ }).click(); await p.waitForSelector('dialog[open]'); await p.keyboard.press('Escape'); await p.waitForTimeout(150); if (await p.locator('dialog[open]').count()) fail('Esc cierra retiro')
    await p.getByRole('button', { name: /Retirar mi autorización/ }).click(); await p.locator('dialog .pv-b--danger').click(); await p.waitForSelector('.pv-nt--ok'); console.log('retiro (simulado): llamadas', calls.join(','))
    await p.close()
  }
  console.log(bad ? `FALLAS: ${bad}` : 'axe + desborde + h1 + objetivos ≥ 44 px OK; interacciones OK'); await b.close(); process.exit(bad ? 1 : 0)
})().catch(e => { console.error(e); process.exit(1) })

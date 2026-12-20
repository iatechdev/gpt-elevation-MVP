// ES-470: «Ver respaldos» y «Confirmar respaldos» en un navegador real con la API simulada (datos inventados; nada toca staging ni el dominio del piloto).
// Uso: BASE=http://localhost:5199 OUT=<carpeta> AXE=<axe.min.js> PLAYWRIGHT_MODULE=<ruta> node scripts/es470-respaldos-browser.cjs
const { chromium } = require(process.env.PLAYWRIGHT_MODULE)
const axeSource = require('fs').readFileSync(process.env.AXE, 'utf8')
const SKILLS = [['comunicacion', 'Comunicación', 'Communication'], ['organizacion', 'Organización', 'Organization'], ['equipo', 'Trabajo en equipo', 'Teamwork']]
const lv = n => ({ es: 'Nivel ' + n, en: 'Level ' + n }); const rubric = { levels: { 1: lv(1), 2: lv(2), 3: lv(3), 4: lv(4) }, source: 'x', verifiedAt: '2026-01-01' }
const skillMap = { catalogVersion: 1, skills: SKILLS.map(([skillKey, es, en]) => ({ skillKey, type: 'transversal', labels: { es, en }, rubric, self: null, review: null, state: 'no_evidence' })) }
const item = (id, sentence, quote, extra = {}) => ({ evidenceId: id, version: 1, source: 'conversation', date: '2026-11-14T10:00:00.000Z', sentence, quote, saysWhatYouDid: true, experienceId: id, ...extra })
const mk = (backings, level, max, leads = false) => ({ skillKey: 'comunicacion', level, ceiling: { max, distinct: backings.length }, leadsDeclared: leads, backings })
const THREE = [item(1, 'Escribía a proveedores cada semana.', 'Escribía a los proveedores cada semana.'), item(2, 'Expliqué el inventario al equipo nuevo.', 'Le expliqué al equipo nuevo cómo cargar el inventario.'), item(3, 'Calmé a un cliente molesto.', null, { source: 'direct' })]
const DRAFT = { proposals: [
  { skillKey: 'comunicacion', label: { es: 'Comunicación', en: 'Communication' }, sentence: 'Expliqué el inventario al equipo nuevo.', quote: 'Le expliqué al equipo nuevo cómo cargar el inventario.' },
  { skillKey: 'organizacion', label: { es: 'Organización', en: 'Organization' }, sentence: 'Ordené el archivo por año.', quote: null }], expiresAt: '2026-12-26T12:00:00.000Z' }

async function setup(browser, { w, lang, theme, state }) {
  const p = await browser.newPage({ viewport: { width: w, height: 900 } })
  await p.addInitScript(([l, t]) => { localStorage.setItem('elevation_token', 'fx'); localStorage.setItem('elevation_role', 'user'); localStorage.setItem('elv_lang', l); if (t === 'dark') localStorage.setItem('elv_theme', 'dark') }, [lang, theme])
  await p.route('**/api/session', r => r.fulfill({ json: { role: 'user', onboardingCompleted: true } }))
  await p.route('**/api/skill-map', r => r.fulfill({ json: skillMap }))
  const calls = []
  let view = state.view; let draft = state.draft
  await p.route('**/api/skill-map/skills/*/backings', r => (state.fail ? r.fulfill({ status: 500, json: { code: 'x' } }) : r.fulfill({ json: view })))
  await p.route('**/api/skill-map/skills/*/backings/*', async r => {
    if (r.request().method() === 'PATCH') {
      const body = r.request().postDataJSON(); const id = Number(r.request().url().split('/').pop()); calls.push(['PATCH', id, body.sentence, typeof body.requestId])
      if (state.patchFail) return r.fulfill({ status: 500, json: { code: 'x' } })
      view = { ...view, backings: view.backings.map(x => (x.evidenceId === id ? { ...x, sentence: body.sentence, version: x.version + 1 } : x)) }
      return r.fulfill({ json: view })
    }
    calls.push(['DELETE', r.request().url().split('/').slice(-3).join('/')])
    const id = Number(r.request().url().split('/').pop()); const rest = view.backings.filter(b => b.evidenceId !== id)
    view = { ...view, backings: rest, level: rest.length ? Math.min(view.level, rest.length + 1) : null, ceiling: { max: rest.length ? Math.min(view.ceiling.max, rest.length + 1) : 0, distinct: rest.length } }
    await r.fulfill({ json: view })
  })
  await p.route('**/api/skill-map/skills/*/leadership', async r => { const b = r.request().postDataJSON(); calls.push(['leadership', b.declared]); view = { ...view, leadsDeclared: b.declared, level: b.declared ? 4 : 3, ceiling: { ...view.ceiling, max: b.declared ? 4 : 3 } }; await r.fulfill({ json: { changed: true } }) })
  await p.route('**/api/skill-map/skills/*/recalculate', async r => { calls.push(['recalculate', r.request().url().split('/').slice(-2)[0]]); await r.fulfill({ json: { level: 2 } }) })
  await p.route('**/api/skill-map/backing/draft', async r => { if (r.request().method() === 'DELETE') { calls.push(['discard']); draft = { proposals: [], expiresAt: null }; return r.fulfill({ json: { deleted: true } }) } return state.fail ? r.fulfill({ status: 500, json: {} }) : r.fulfill({ json: draft }) })
  await p.route('**/api/skill-map/backing/confirm', async r => { const b = r.request().postDataJSON(); calls.push(['confirm', JSON.stringify(b.accept), b.fromDraft, typeof b.requestId]); if (state.confirmStatus) return r.fulfill({ status: state.confirmStatus, json: { code: 'x' } }); await r.fulfill({ status: 201, json: { saved: b.accept.map(skillKey => ({ skillKey, evidenceId: 9, version: 1 })), created: true } }) })
  return { p, calls }
}

;(async () => {
  const b = await chromium.launch(); let bad = 0
  const fail = (...a) => { bad++; console.log('FALLA', ...a) }
  const scenes = [
    ['dos', '/app/skill-map/respaldos/comunicacion', { view: mk(THREE.slice(0, 2), 3, 3) }, '.bk-ev'],
    ['tres', '/app/skill-map/respaldos/comunicacion', { view: mk(THREE, 3, 3) }, '.bk-opt'],
    ['vacio', '/app/skill-map/respaldos/comunicacion', { view: mk([], null, 0) }, '.cm-msg--empty'],
    ['error', '/app/skill-map/respaldos/comunicacion', { view: mk([], null, 0), fail: true }, '.cm-msg--error'],
    ['confirmar', '/app/skill-map/confirmar', { draft: DRAFT }, '.bk-opt'],
    ['confirmar-vacio', '/app/skill-map/confirmar', { draft: { proposals: [], expiresAt: null } }, '.cm-msg--empty'],
  ]
  for (const [name, route, state, ready] of scenes) for (const lang of ['es', 'en']) for (const theme of ['light', 'dark']) for (const w of [390, 768, 1280]) {
    const { p } = await setup(b, { w, lang, theme, state })
    await p.goto(process.env.BASE + route); try { await p.waitForSelector(ready, { timeout: 8000 }) } catch (e) { console.log('NO LISTO', name, lang, theme, w, (await p.locator('body').innerText()).slice(0, 300)); throw e }; await p.waitForTimeout(250)
    await p.evaluate(axeSource)
    const violations = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] })).violations.map(v => v.id + ':' + v.nodes.length))
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)
    if (violations.length || overflow) fail(name, lang, theme, w, violations, overflow)
    if (theme === 'light' && lang === 'es') await p.screenshot({ path: `${process.env.OUT}/${name}-${w}.png`, fullPage: true })
    await p.close()
  }
  // Interacciones
  { // quitar un respaldo
    const { p, calls } = await setup(b, { w: 390, lang: 'es', theme: 'light', state: { view: mk(THREE.slice(0, 2), 3, 3) } })
    await p.goto(process.env.BASE + '/app/skill-map/respaldos/comunicacion'); await p.waitForSelector('.bk-ev')
    await p.getByRole('button', { name: 'Quitar respaldo 2 de Comunicación' }).click()
    await p.getByRole('alertdialog').waitFor(); await p.screenshot({ path: `${process.env.OUT}/quitar-pregunta-390.png`, fullPage: true })
    await p.getByRole('button', { name: 'Mejor no' }).click(); if (await p.getByRole('alertdialog').count()) fail('Mejor no no cierra')
    await p.getByRole('button', { name: 'Quitar respaldo 2 de Comunicación' }).click(); await p.getByRole('button', { name: 'Sí, quitar' }).click()
    await p.waitForSelector('.cm-msg--saved'); const txt = await p.locator('.bk-notice').innerText(); const focused = await p.evaluate(() => document.activeElement.className)
    console.log('quitar ->', txt.replace(/\n/g, ' | '), '| foco:', focused, '| llamadas:', JSON.stringify(calls))
    if (!/Quitaste el respaldo/.test(txt) || !/bk-notice/.test(focused) || calls.length !== 1) fail('quitar')
    await p.screenshot({ path: `${process.env.OUT}/quitar-hecho-390.png`, fullPage: true })
    await p.getByRole('button', { name: /Quitar respaldo 1/ }).click(); await p.getByRole('button', { name: 'Sí, quitar' }).click(); await p.waitForSelector('.cm-msg--off')
    console.log('último ->', (await p.locator('.bk-notice').innerText()).replace(/\n/g, ' | ')); await p.close()
  }
  { // corregir
    const { p, calls } = await setup(b, { w: 390, lang: 'es', theme: 'light', state: { view: mk(THREE.slice(0, 2), 3, 3) } })
    await p.goto(process.env.BASE + '/app/skill-map/respaldos/comunicacion'); await p.waitForSelector('.bk-ev')
    await p.getByRole('button', { name: 'Corregir respaldo 2 de Comunicación' }).click()
    const box = p.getByLabel('Tu frase (puedes corregirla)'); await box.waitFor()
    if ((await box.inputValue()) !== THREE[1].sentence) fail('corregir: no parte de la frase vigente')
    await box.fill('   '); if (!(await p.getByRole('button', { name: 'Guardar corrección' }).isDisabled())) fail('corregir vacío debería desactivar guardar')
    await p.screenshot({ path: `${process.env.OUT}/corregir-vacio-390.png`, fullPage: true })
    await box.fill('Expliqué el inventario al equipo nuevo, paso a paso.'); await p.screenshot({ path: `${process.env.OUT}/corregir-390.png`, fullPage: true })
    await p.getByRole('button', { name: 'Cancelar' }).click(); await p.getByRole('button', { name: 'Corregir respaldo 2 de Comunicación' }).click()
    if ((await p.getByLabel('Tu frase (puedes corregirla)').inputValue()) !== THREE[1].sentence) fail('corregir: tras cancelar no vuelve a la frase vigente')
    await p.getByLabel('Tu frase (puedes corregirla)').fill('Expliqué el inventario al equipo nuevo, paso a paso.')
    await p.getByRole('button', { name: 'Guardar corrección' }).click(); await p.waitForSelector('.cm-msg--saved')
    const shown = await p.locator('.bk-ev').nth(1).innerText(); const note = await p.locator('.bk-notice').innerText()
    console.log('corregir ->', note.replace(/\n/g, ' | '), '|', JSON.stringify(calls))
    if (!/paso a paso/.test(shown) || calls.length !== 1 || calls[0][0] !== 'PATCH' || calls[0][1] !== 2) fail('corregir: no se ve la frase nueva o llamadas')
    await p.screenshot({ path: `${process.env.OUT}/corregir-hecho-390.png`, fullPage: true }); await p.close()
  }
  { // corregir con error
    const { p } = await setup(b, { w: 390, lang: 'en', theme: 'dark', state: { view: mk(THREE.slice(0, 2), 3, 3), patchFail: true } })
    await p.goto(process.env.BASE + '/app/skill-map/respaldos/comunicacion'); await p.waitForSelector('.bk-ev')
    await p.getByRole('button', { name: 'Edit backing 1 for Communication' }).click(); await p.getByLabel('Your sentence (you can edit it)').fill('Changed text')
    await p.getByRole('button', { name: 'Save edit' }).click(); await p.waitForSelector('.cm-msg--error')
    if (!(await p.getByLabel('Your sentence (you can edit it)').inputValue()).includes('Changed text') && await p.getByLabel('Your sentence (you can edit it)').count()) fail('corregir error: pierde lo escrito')
    console.log('corregir error ->', (await p.locator('.bk-notice').innerText()).replace(/\n/g, ' | ')); await p.close()
  }
  { // declaración
    const { p, calls } = await setup(b, { w: 768, lang: 'en', theme: 'light', state: { view: mk(THREE, 3, 3) } })
    await p.goto(process.env.BASE + '/app/skill-map/respaldos/comunicacion'); await p.waitForSelector('.bk-opt')
    await p.getByLabel('I lead or teach this in complex situations').click(); await p.waitForSelector('.cm-msg--saved')
    console.log('declarar ->', (await p.locator('.bk-big').innerText()).replace(/\n/g, ' '), '|', await p.locator('.bk-lede').innerText(), '|', JSON.stringify(calls)); if (!/Level 4/.test(await p.locator('.bk-big').innerText())) fail('declaración no sube a 4')
    await p.screenshot({ path: `${process.env.OUT}/declaracion-768.png`, fullPage: true }); await p.close()
  }
  { // confirmar
    const { p, calls } = await setup(b, { w: 390, lang: 'es', theme: 'light', state: { draft: DRAFT } })
    await p.route('**/api/skill-map', r => r.fulfill({ json: skillMap }))
    await p.goto(process.env.BASE + '/app/skill-map/confirmar'); await p.waitForSelector('.bk-opt')
    if (!(await p.getByRole('button', { name: /^Confirmar \d/ }).isDisabled())) fail('confirmar sin elegir debería estar desactivado')
    await p.getByLabel(/Expliqué el inventario/).check(); await p.getByRole('button', { name: 'Confirmar 1 respaldo' }).click()
    await p.waitForURL('**/app/skill-map'); console.log('confirmar ->', JSON.stringify(calls)); if (calls.length !== 1 || calls[0][1] !== '["comunicacion"]' || calls[0][2] !== true) fail('confirmar llamadas'); await p.close()
  }
  { // vencido (410) y sin autorización (403)
    for (const status of [410, 403]) {
      const { p } = await setup(b, { w: 390, lang: 'es', theme: 'light', state: { draft: DRAFT, confirmStatus: status } })
      await p.goto(process.env.BASE + '/app/skill-map/confirmar'); await p.waitForSelector('.bk-opt'); await p.getByLabel(/Ordené/).check(); await p.getByRole('button', { name: 'Confirmar 1 respaldo' }).click()
      await p.waitForSelector('.bk-notice'); console.log(status, '->', (await p.locator('.bk-notice').innerText()).replace(/\n/g, ' | ')); await p.screenshot({ path: `${process.env.OUT}/confirmar-${status}-390.png`, fullPage: true }); await p.close()
    }
  }
  { // axe con el formulario de corregir abierto
    for (const lang of ['es', 'en']) for (const theme of ['light', 'dark']) for (const w of [390, 768, 1280]) {
      const { p } = await setup(b, { w, lang, theme, state: { view: mk(THREE.slice(0, 2), 3, 3) } })
      await p.goto(process.env.BASE + '/app/skill-map/respaldos/comunicacion'); await p.waitForSelector('.bk-ev')
      await p.locator('.bk-ev').first().getByRole('button').first().click(); await p.waitForSelector('.bk-fix')
      await p.evaluate(axeSource); const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] })).violations.map(x => x.id + ':' + x.nodes.length))
      const ov = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)
      if (v.length || ov) fail('corregir-abierto', lang, theme, w, v, ov)
      if (theme === 'light' && lang === 'es') await p.screenshot({ path: `${process.env.OUT}/corregir-abierto-${w}.png`, fullPage: true })
      await p.close()
    }
  }
  console.log(bad ? `${bad} fallos` : 'axe + desborde OK en 72 combinaciones; interacciones OK'); await b.close(); process.exit(bad ? 1 : 0)
})()

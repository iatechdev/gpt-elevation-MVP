const assert = require('node:assert/strict'); const fs = require('node:fs'); const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
// ES-515 (PR 560) QA: compara main (829e0aab) contra la cabeza del PR con API SIMULADA (misma simulación del PR, copiada de frontend/scripts/es110-actualizar-check.cjs). Pantallas: /app/onboarding y /app/context/resumes (deben dar 0 px de diferencia) y las del flujo «Actualizar» (v7).
// Uso: BASE_H=http://127.0.0.1:4110 BASE_B=http://127.0.0.1:4111 OUT=<carpeta> PLAYWRIGHT_MODULE=... AXE_PATH=... node p515.cjs
const axeSource = fs.readFileSync(process.env.AXE_PATH, 'utf8'); let BASE = ''
const PDF = Buffer.from('%PDF-1.4\n% sintético\n%%EOF\n')
const EMOJI = /[\u{1F300}-\u{1FAFF}★☆♡]/u
const sk = (name, resumeVersion, support = null) => ({ name, support, resumeVersion })
const baseContext = (skills) => ({ preferredLanguage: 'es', residenceCountry: 'CO', targetMarket: 'DK', timeZone: 'America/Bogota', profession: 'Docencia sintética', interests: null, availabilityMinutesPerWeek: 90, careerGoal: null,
  careerConstraints: null, sector: null, totalYearsExperience: null, experience: [], education: [], declaredSkills: skills, languages: [] })
const CURRENT = [sk('Excel', 1, 'cita Excel'), sk('SQL', 1, 'cita SQL'), sk('Power BI', 4), sk('Dibujo', null)]
const SUGGESTED = [sk('Python', 4, 'cita Python'), sk('sql', 4, 'cita SQL nueva'), sk('Power BI', 4), sk('Dibujo', 4)]
const results = []; let failures = 0, total = 0
const check = (label, ok, detail = '') => { total++; if (!ok) failures++; results.push(`${ok ? 'PASS' : 'FALLA'} ${label}${ok ? '' : ' :: ' + detail}`); console.log(results.at(-1)) }

function newState(over = {}) {
  return { snapshot: { schemaVersion: 2, version: 3, context: baseContext(CURRENT), savedAt: '2026-11-20T10:00:00.000Z', completedAt: '2026-11-01T10:00:00.000Z' }, writes: [], analyzeCalls: 0, getContext: 0, deleted: [],
    resumes: [{ id: 3, version: 3, size: 420000, createdAt: '2026-10-12T12:00:00Z' }, { id: 2, version: 2, size: 400000, createdAt: '2026-09-02T12:00:00Z' }, { id: 1, version: 1, size: 370000, createdAt: '2026-07-18T12:00:00Z' }],
    suggested: SUGGESTED, putMode: 'ok', ...over }
}
async function open(browser, state, { width = 1360, lang = 'es', scheme = 'light', cpu = 1 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: 'reduce' }); const page = await ctx.newPage(); const errors = []
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()) })
  await page.addInitScript(([l, sc]) => { localStorage.setItem('elv_theme', sc); localStorage.setItem('elevation_token', 'synthetic-browser-token'); localStorage.setItem('elevation_role', 'user'); localStorage.setItem('elv_lang', l); window.__cls = 0; new PerformanceObserver(list => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value }).observe({ type: 'layout-shift', buffered: true }) }, [lang, scheme])
  await page.route('**/api/**', async route => {
    const req = route.request(); const p = new URL(req.url()).pathname
    if (p === '/api/session') return route.fulfill({ json: { role: 'user', onboardingCompleted: true } })
    if (p === '/api/user/context') {
      if (req.method() === 'PUT') {
        const body = req.postDataJSON(); state.writes.push(body)
        if (state.putMode === 'conflict') return route.fulfill({ status: 409, json: { error: 'context_conflict' } })
        if (state.putMode === 'expired') return route.fulfill({ status: 401, json: { error: 'x' } })
        state.snapshot = { schemaVersion: 2, version: state.snapshot.version + 1, context: body.context, savedAt: new Date().toISOString(), completedAt: state.snapshot.completedAt }
        if (state.putMode === 'lost') return route.abort('failed') // el servidor lo aplicó, la respuesta se perdió
        return route.fulfill({ json: state.snapshot })
      }
      state.getContext++; return route.fulfill({ json: state.snapshot })
    }
    if (p === '/api/consents') return route.fulfill({ json: { consents: [{ purpose: 'resume_ai_reading', status: 'granted' }] } })
    if (p === '/api/consents/resume_ai_reading') return route.fulfill({ json: { status: 'granted' } })
    if (p === '/api/user/resumes/analyze') { state.analyzeCalls++; return route.fulfill({ json: { resume: { id: 9, version: 4, size: PDF.length, createdAt: '2026-11-20T12:00:00Z' }, reused: false, suggestions: { profession: null, interests: null, sector: null, totalYearsExperience: null, experience: [], education: [], declaredSkills: state.suggested, languages: [] }, discarded: 0 } }) }
    const del = p.match(/^\/api\/user\/resumes\/(\d+)$/)
    if (del && req.method() === 'DELETE') { state.deleted.push(Number(del[1])); state.resumes = state.resumes.filter(r => r.id !== Number(del[1])); return route.fulfill({ json: { deleted: true } }) }
    if (p === '/api/user/resumes') return route.fulfill({ json: { resumes: state.resumes, maxVersions: 5 } })
    if (p === '/api/user/resume-skills') return route.fulfill({ json: { skills: state.skillsList ?? [], orphaned: state.orphaned ?? [] } })
    if (p === '/api/evidence') return route.fulfill({ json: { evidence: [{ id: 7, version: 1, status: 'draft', authoring: 'person', createdAt: '2026-11-10T10:00:00Z', payload: { title: 'Excel avanzado (ejemplo)' }, origin: { kind: 'resume', version: 1, date: '2026-07-18T12:00:00Z', needsReview: true } }] } })
    return route.fulfill({ json: {} })
  })
  if (cpu > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu }) }
  return { ctx, page, errors }
}
const T = (lang) => lang === 'es'
  ? { update: 'Actualizar mi hoja de vida', help: 'Se guarda como una versión nueva; la anterior se conserva.', changes: 'Cambios frente a tu contexto actual', n1: 'Habilidades nuevas', n2: 'Siguen en tu hoja de vida', n3: 'Ya no aparecen en esta versión', keep: 'Mantener en mi contexto', quit: 'Quitar de mi contexto', conf: 'Tu evidencia confirmada no cambia.', none: 'Tu hoja no cambió las habilidades.', link: 'Vincular a la versión 4', save: 'Guardar', analyze: 'Analizar mi hoja de vida', saved: 'Contexto guardado', old: 'Subir una nueva versión' }
  : { update: 'Update my résumé', help: 'It is saved as a new version; the previous one is kept.', changes: 'Changes compared with your current context', n1: 'New skills', n2: 'Still in your résumé', n3: 'No longer in this version', keep: 'Keep in my context', quit: 'Remove from my context', conf: 'Your confirmed evidence does not change.', none: 'Your résumé did not change your skills.', link: 'Link to version 4', save: 'Save', analyze: 'Analyze my résumé', saved: 'Context saved', old: 'Upload a new version' }
const goto = async (page, path, lang) => { await page.goto(BASE + path, { waitUntil: 'networkidle' }); await page.locator('h1').first().waitFor({ timeout: 8000 }) }
async function toChanges(page, lang) {
  await goto(page, '/app/context/resumes/update', lang)
  await page.setInputFiles('input[type="file"]', { name: 'cv.pdf', mimeType: 'application/pdf', buffer: PDF })
  await page.getByRole('checkbox').check(); await page.getByRole('button', { name: T(lang).analyze }).click()
  await page.getByRole('heading', { level: 1, name: T(lang).changes }).waitFor({ timeout: 8000 })
}
const SCENES = {
  lista: async (page, lang) => goto(page, '/app/context/resumes', lang),
  subir: async (page, lang) => goto(page, '/app/context/resumes/update', lang),
  autorizacion: async (page, lang) => { await goto(page, '/app/context/resumes/update', lang); await page.setInputFiles('input[type="file"]', { name: 'cv.pdf', mimeType: 'application/pdf', buffer: PDF }); await page.locator('h2#rs-heading').waitFor() },
  cambios: toChanges,
  guardado: async (page, lang) => { await toChanges(page, lang); await page.getByRole('button', { name: T(lang).save }).click(); await page.getByText(T(lang).saved).waitFor() },
  evidencia: async (page, lang) => goto(page, '/app/evidence', lang),
  huerfanas: async (page, lang) => goto(page, '/app/evidence/resume-skills', lang),
  sincambios: toChanges,
  conflicto: async (page, lang) => { await toChanges(page, lang); await page.getByRole('checkbox', { name: /Python/ }).check(); await page.getByRole('button', { name: T(lang).save }).click(); await page.getByRole('button', { name: /Recargar contexto|Reload context/ }).waitFor() },
}
const ORPHANS = [{ name: 'Excel avanzado (ejemplo)', origin: 'deleted', classified: { skillKey: 'excel', labels: { es: 'Excel', en: 'Excel' } }, added: false }, { name: 'Gestión de proyectos (ejemplo)', origin: 'deleted', classified: null, added: true }]
const SCENE_STATE = { huerfanas: () => newState({ orphaned: ORPHANS }), sincambios: () => newState({ suggested: [sk('Excel', 4), sk('SQL', 4)], snapshot: { schemaVersion: 2, version: 3, context: baseContext([sk('Excel', 4), sk('SQL', 4)]), savedAt: '2026-11-20T10:00:00.000Z', completedAt: null } }), conflicto: () => newState({ putMode: 'conflict' }) }
const mustPass = (ok, label) => { if (!ok) throw new Error(label) }

const OUT = process.env.OUT || '.'; fs.mkdirSync(OUT, { recursive: true })
const SIDES = { base: process.env.BASE_B || 'http://127.0.0.1:4111', head: process.env.BASE_H || 'http://127.0.0.1:4110' }
for (const u of Object.values(SIDES)) assert.ok(['127.0.0.1', 'localhost'].includes(new URL(u).hostname), 'solo local')
const only = process.argv[2]
// cuenta de píxeles distintos entre dos PNG (canvas del propio navegador)
async function pixdiff(browser, a, b) {
  const page = await browser.newPage(); await page.setContent('<canvas id=c></canvas>')
  const r = await page.evaluate(async ([x, y]) => { const load = async (s) => { const bm = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()); const c = new OffscreenCanvas(bm.width, bm.height); const g = c.getContext('2d'); g.drawImage(bm, 0, 0); return { w: bm.width, h: bm.height, d: g.getImageData(0, 0, bm.width, bm.height).data } }
    const A = await load(x), B = await load(y); if (A.w !== B.w || A.h !== B.h) return { size: `${A.w}x${A.h} vs ${B.w}x${B.h}`, diff: -1 }; let n = 0; for (let i = 0; i < A.d.length; i += 4) if (A.d[i] !== B.d[i] || A.d[i + 1] !== B.d[i + 1] || A.d[i + 2] !== B.d[i + 2] || A.d[i + 3] !== B.d[i + 3]) n++; return { size: `${A.w}x${A.h}`, diff: n } }, [a.toString('base64'), b.toString('base64')])
  await page.close(); return r
}
const shot = async (page) => { await page.waitForTimeout(400); return page.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide' }) }
;(async () => { const browser = await chromium.launch()
  try {
    if (!only || only === 'diff') { console.log('\n== A 0 px de diferencia, main vs PR (API simulada igual en ambos)')
      const PAGES = { onboarding: '/app/onboarding', lista: '/app/context/resumes', 'lista-vacia': '/app/context/resumes' }
      for (const [name, path] of Object.entries(PAGES)) for (const lang of ['es', 'en']) for (const width of [390, 1440]) for (const scheme of ['light', 'dark']) {
        const imgs = {}; for (const side of ['base', 'head']) { BASE = SIDES[side]; const st = newState(name === 'lista-vacia' ? { resumes: [] } : {}); const { ctx, page, errors } = await open(browser, st, { width, lang, scheme }); await goto(page, path, lang); imgs[side] = await shot(page); if (errors.length) console.log('   errores JS', side, errors.slice(0, 2).join('|')); await ctx.close() }
        const d = await pixdiff(browser, imgs.base, imgs.head); check(`${name} ${lang} ${width}px ${scheme}: 0 px de diferencia (${d.size})`, d.diff === 0, `${d.diff} px distintos`)
        if (d.diff !== 0) { fs.writeFileSync(`${OUT}/diff-${name}-${lang}-${width}-${scheme}-base.png`, imgs.base); fs.writeFileSync(`${OUT}/diff-${name}-${lang}-${width}-${scheme}-head.png`, imgs.head) } } }
    if (!only || only === 'v7') { console.log('\n== B pantalla «Actualizar» en v7 (cabeza) y comparación con main')
      const SC = ['subir', 'autorizacion', 'cambios', 'guardado', 'sincambios', 'conflicto']
      for (const name of SC) for (const [lang, width, scheme] of [['es', 390, 'dark'], ['es', 1440, 'light'], ['en', 390, 'light'], ['en', 1440, 'dark']]) {
        const info = {}; for (const side of ['base', 'head']) { BASE = SIDES[side]; const { ctx, page, errors } = await open(browser, (SCENE_STATE[name] || newState)(), { width, lang, scheme }); try { await SCENES[name](page, lang) } catch (e) { check(`${side} ${name} ${lang} ${width} ${scheme}: escena alcanzada`, false, String(e.message).split('\n')[0]); await ctx.close(); continue }
          await page.waitForTimeout(300)
          info[side] = await page.evaluate(() => { const h = document.querySelector('h1'); const cs = h && getComputedStyle(h); const root = document.querySelector('.v7, [data-v7], .pv-scope, main'); return { font: cs ? cs.fontFamily.split(',')[0] : null, bg: getComputedStyle(document.body).backgroundColor, color: cs ? cs.color : null, cg: [...new Set([...document.querySelectorAll('[class*="cg-"]')].flatMap(e => [...e.classList].filter(c => c.startsWith('cg-') && !/^cg-(frame|skip|header|brand|nav|usermenu|tag|lang|seg|body|main|footer)/.test(c))))].length, pv: document.querySelectorAll('[class*="pv-"]').length, fixedHex: 0, text: document.body.innerText.replace(/\s+/g, ' ').trim() } })
          info[side].errors = errors.length; if (name === 'cambios' || name === 'subir') fs.writeFileSync(`${OUT}/v7-${side}-${name}-${lang}-${width}-${scheme}.png`, await shot(page)); await ctx.close() }
        if (!info.head) continue; const T = `${name} ${lang} ${width} ${scheme}`
        check(`${T}: h1 en Playfair (v7)`, /Playfair/i.test(info.head.font || ''), `${info.head.font} (main: ${info.base?.font})`)
        check(`${T}: sin clases cg-* de contenido (solo quedan las del marco: cabecera, menú, pie)`, info.head.cg === 0, `${info.head.cg} (main: ${info.base?.cg})`)
        check(`${T}: textos iguales a main (minúsculas y mayúsculas aparte)`, (info.base?.text || '').toLowerCase().replace(/ (mi espacio|my space)(?= )/, '') === info.head.text.toLowerCase(), 'difiere')
        check(`${T}: 0 errores de JS`, info.head.errors === 0) } }
    if (!only || only === 'kbd') { console.log('\n== C teclado y foco (cabeza)')
      for (const [lang, width, scheme] of [['es', 390, 'dark'], ['en', 1440, 'light']]) { BASE = SIDES.head; const { ctx, page } = await open(browser, newState(), { width, lang, scheme }); await toChanges(page, lang)
        const first = await page.evaluate(() => document.activeElement === document.querySelector('h1')); check(`[${lang} ${width}] foco en el h1 al llegar a los cambios`, first)
        const seen = []; for (let i = 0; i < 40; i++) { await page.keyboard.press('Tab'); seen.push(await page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); const sty = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2) || cs.boxShadow !== 'none'; const lab = e.closest('label'); const lcs = lab ? getComputedStyle(lab) : null; return { tag: e.tagName + (e.type ? ':' + e.type : ''), vis: r.width > 0 && r.height > 0, ring: sty || (lab && lcs && ((lcs.outlineStyle !== 'none') || lab.matches(':has(:focus-visible)'))) , label: (e.getAttribute('aria-label') || e.textContent || (lab && lab.textContent) || '').trim().slice(0, 30) } })) }
        const real = seen.filter(Boolean); check(`[${lang} ${width}] Tab recorre ≥ 8 controles sin perder el foco`, real.length >= 8, real.length); check(`[${lang} ${width}] todo foco es visible`, real.every(s => s.vis)); const noRing = real.filter(s => !s.ring).map(s => s.tag + ' ' + s.label); check(`[${lang} ${width}] anillo de foco en todos`, noRing.length === 0, noRing.slice(0, 4).join(' | '))
        // casilla con Espacio, grupo Mantener/Quitar con flechas, guardar con Enter
        const cb = page.getByRole('checkbox').first(); await cb.focus(); await page.keyboard.press('Space'); check(`[${lang} ${width}] Espacio marca la casilla`, await cb.isChecked())
        const rad = page.getByRole('radio').first(); await rad.focus(); await page.keyboard.press('ArrowRight'); check(`[${lang} ${width}] flechas cambian Mantener/Quitar`, await page.getByRole('radio').nth(1).isChecked() || await page.getByRole('radio').first().isChecked() === false)
        const save = page.getByRole('button', { name: T(lang).save }); await save.focus(); await page.keyboard.press('Enter'); await page.getByText(T(lang).saved).waitFor({ timeout: 6000 }).then(() => check(`[${lang} ${width}] Enter en Guardar guarda`, true), () => check(`[${lang} ${width}] Enter en Guardar guarda`, false)); await ctx.close() } }
    if (!only || only === 'dlg') { console.log('\n== D diálogo de borrar (5/5): Escape, foco devuelto, Tab atrapado')
      BASE = SIDES.head; const st = newState({ resumes: [5, 4, 3, 2, 1].map(n => ({ id: n, version: n, size: 400000, createdAt: `2026-0${n + 3}-02T12:00:00Z` })) }); const { ctx, page } = await open(browser, st, { width: 390, lang: 'es', scheme: 'dark' }); await goto(page, '/app/context/resumes/update', 'es')
      const btn = page.getByRole('button', { name: /^Borrar:/ }).first(); await btn.focus(); await page.keyboard.press('Enter'); await page.getByRole('dialog').waitFor(); const inDlg = async () => page.evaluate(() => !!document.activeElement?.closest('dialog,[role=dialog]'))
      check('el foco entra al diálogo', await inDlg()); let ok = true; for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); ok = ok && await inDlg() } check('Tab no sale del diálogo', ok); await page.keyboard.press('Escape'); await page.waitForTimeout(300)
      check('Escape cierra el diálogo', await page.getByRole('dialog').count() === 0); check('el foco vuelve al botón «Borrar»', await page.evaluate(() => /Borrar/.test(document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent || ''))); check('sin borrar nada (0 DELETE)', st.deleted.length === 0); await ctx.close() }
  } catch (e) { failures++; console.log('ABORTA', e.stack.split('\n').slice(0, 3).join(' | ')) }
  await browser.close(); console.log(`\nRESUMEN p515 ${only || 'todo'}: ${total - failures}/${total} OK`); results.filter(r => r.startsWith('FALLA')).forEach(r => console.log('  ' + r.slice(0, 260))) })()
// extra: desborde a 320 px (main vs PR) y el elemento que lo causa
if (process.argv[2] === 'ov320') (async () => { const browser = await chromium.launch(); for (const side of ['base', 'head']) for (const name of ['onboarding', 'lista', 'subir']) { BASE = SIDES[side]; const { ctx, page } = await open(browser, newState(), { width: 320, lang: 'es', scheme: 'light' }); await goto(page, name === 'onboarding' ? '/app/onboarding' : name === 'lista' ? '/app/context/resumes' : '/app/context/resumes/update', 'es'); await page.waitForTimeout(400)
  console.log(side, name, JSON.stringify(await page.evaluate(() => ({ ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, culprits: [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5).slice(0, 3).map(e => e.tagName + '.' + String(e.className).slice(0, 40)) })))); await ctx.close() } await browser.close() })()
if (process.argv[2] === 'txt') (async () => { const browser = await chromium.launch(); const t = {}; const cgs = {}; for (const side of ['base', 'head']) { BASE = SIDES[side]; const { ctx, page } = await open(browser, newState(), { width: 1440, lang: 'es', scheme: 'light' }); await toChanges(page, 'es'); await page.waitForTimeout(300); t[side] = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim()); cgs[side] = await page.evaluate(() => [...new Set([...document.querySelectorAll('[class*="cg-"]')].flatMap(e => [...e.classList].filter(c => c.startsWith('cg-'))))].join(' ')); await ctx.close() }
  const a = t.base.toLowerCase().split(' '), b = t.head.toLowerCase().split(' '); let i = 0; while (i < a.length && a[i] === b[i]) i++; console.log('primera diferencia en palabra', i, '| main:', a.slice(i - 2, i + 8).join(' '), '| PR:', b.slice(i - 2, i + 8).join(' ')); console.log('largo main/PR', a.length, b.length); console.log('cg- main:', cgs.base); console.log('cg- PR:', cgs.head); await browser.close() })()
if (process.argv[2] === 'dlgside') (async () => { const browser = await chromium.launch(); for (const side of ['base', 'head']) { BASE = SIDES[side]; const st = newState({ resumes: [5, 4, 3, 2, 1].map(n => ({ id: n, version: n, size: 400000, createdAt: `2026-0${n + 3}-02T12:00:00Z` })) }); const { ctx, page } = await open(browser, st, { width: 390, lang: 'es', scheme: 'dark' }); await goto(page, '/app/context/resumes/update', 'es'); const btn = page.getByRole('button', { name: /^Borrar:/ }).first(); await btn.focus(); await page.keyboard.press('Enter'); await page.getByRole('dialog').waitFor(); await page.waitForTimeout(300)
  const r = []; for (let i = 0; i < 6; i++) { r.push(await page.evaluate(() => { const e = document.activeElement; return (e.closest('dialog,[role=dialog]') ? 'DENTRO ' : 'FUERA ') + e.tagName + ' ' + (e.textContent || '').trim().slice(0, 20) })); await page.keyboard.press('Tab') } console.log(side, JSON.stringify(r)); await page.keyboard.press('Escape'); await page.waitForTimeout(300); console.log(side, 'tras Escape: dialogos', await page.getByRole('dialog').count(), 'foco', await page.evaluate(() => (document.activeElement.getAttribute('aria-label') || document.activeElement.textContent || '').slice(0, 30))); await ctx.close() } await browser.close() })()
if (process.argv[2] === 'txt2') (async () => { const browser = await chromium.launch(); const t = {}; for (const side of ['base', 'head']) { BASE = SIDES[side]; for (const lang of ['es', 'en']) { const { ctx, page } = await open(browser, newState(), { width: 1440, lang, scheme: 'light' }); await toChanges(page, lang); await page.waitForTimeout(300); t[side + lang] = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim().toLowerCase()); await ctx.close() } }
  for (const lang of ['es', 'en']) { const a = t['base' + lang].split(' '), b = t['head' + lang].split(' '); const A = new Set(a), B = new Set(b); console.log(lang, 'solo en main:', a.filter(w => !B.has(w)).join(' '), '| solo en PR:', b.filter(w => !A.has(w)).join(' ')); let i = 0; while (a[i] === b[i]) i++; console.log(lang, 'contexto main:', a.slice(Math.max(0, i - 4), i + 6).join(' ')); console.log(lang, 'contexto PR  :', b.slice(Math.max(0, i - 4), i + 6).join(' ')) } await browser.close() })()
if (process.argv[2] === 'links') (async () => { const browser = await chromium.launch(); for (const side of ['base', 'head']) for (const path of ['/app/context/resumes/update', '/app/onboarding', '/app/context/resumes']) { BASE = SIDES[side]; const { ctx, page } = await open(browser, newState(), { width: 1440, lang: 'es', scheme: 'light' }); await goto(page, path, 'es'); await page.waitForTimeout(300); console.log(side, path, JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => (a.textContent || a.getAttribute('aria-label') || '').trim().slice(0, 18) + '→' + a.getAttribute('href'))))); await ctx.close() } await browser.close() })()
if (process.argv[2] === 'conf') (async () => { const browser = await chromium.launch(); const t = {}; for (const side of ['base', 'head']) { BASE = SIDES[side]; const { ctx, page } = await open(browser, newState({ putMode: 'conflict' }), { width: 390, lang: 'es', scheme: 'dark' }); await SCENES.conflicto(page, 'es'); await page.waitForTimeout(300); t[side] = await page.evaluate(() => ({ txt: document.body.innerText.replace(/\s+/g, ' ').trim().toLowerCase(), cg: [...new Set([...document.querySelectorAll('[class*="cg-"]')].flatMap(e => [...e.classList].filter(c => c.startsWith('cg-') && !/^cg-(frame|skip|header|brand|nav|usermenu|tag|lang|seg|body|main|footer)/.test(c))))] })); await ctx.close() }
  const a = t.base.txt.split(' '), b = t.head.txt.split(' '); console.log('solo main:', a.filter(w => !b.includes(w)).join(' '), '| solo PR:', b.filter(w => !a.includes(w)).join(' ')); console.log('orden/largo', a.length, b.length); let i = 0; while (a[i] === b[i]) i++; console.log('main:', a.slice(i - 3, i + 12).join(' ')); console.log('PR  :', b.slice(i - 3, i + 12).join(' ')); console.log('cg PR:', t.head.cg.join(' ')); await browser.close() })()

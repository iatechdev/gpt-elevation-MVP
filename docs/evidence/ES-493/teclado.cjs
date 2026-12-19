// Evidencia ES-493: capturas de Entrega v2 con API simulada y DATOS SINTÉTICOS. No llama a Claude.
const { chromium } = require('C:/Users/Usuario/tools/playwright/node_modules/playwright')
const OUT = 'C:/Users/Usuario/AppData/Local/Temp/claude/s/617198708331/scratchpad/shots'
const fact = [{ factId: 1, origin: 'resume' }], ev = { evidenceId: 7, version: 1, origin: 'talk' }, sk = { skillKey: 'organizacion', origin: 'map' }
const doc = (lang) => ({ omitted: 0, header: { name: 'Ana Ejemplo', headline: { text: 'Auxiliar administrativa', sources: fact } }, counts: { confirmed: 3, achievements: 1, achievementsOmitted: 0, skills: 2, contributions: 1 }, sections: [
  { key: 'profile', heading: 'Perfil profesional', blocks: [{ kind: 'inline', text: 'Auxiliar administrativa con experiencia en organización.', generated: true, sources: [...fact, sk] }] },
  { key: 'experience', heading: 'Experiencia', blocks: [{ kind: 'entry', title: 'Auxiliar administrativa', detail: 'Distribuidora Norte', dates: '2019 – 2023', emphasis: true, sources: fact }] },
  { key: 'achievement', heading: 'Logros', blocks: [{ kind: 'story', title: 'Armé un calendario', lines: ['Todo el equipo lo usó'], sources: [ev] }] },
  { key: 'skill', heading: 'Competencias', blocks: [{ kind: 'inline', heading: 'Gestión', text: 'Organización', sources: [sk] }] },
  { key: 'contribution', heading: 'Qué puedo aportar', blocks: [{ kind: 'card', title: 'Organización', text: 'Armé un calendario que todo el equipo usó', sources: [sk, ev] }] }] })
const selection = { facts: [{ key: 'f1', section: 'experience', label: 'Auxiliar administrativa', excluded: false }, { key: 'f2', section: 'education', label: 'Técnico en gestión', excluded: false }], stories: [{ key: 'e7', title: 'Armé un calendario', origin: 'talk', excluded: false }],
  keywords: [{ key: 'korganizacion', label: 'Organización', territory: { id: 'gestion', label: 'Gestión' }, backers: [{ key: 'e7', title: 'Armé un calendario', origin: 'talk' }], backerCount: 1, level: 2, excluded: false, withoutBacking: false }], storiesOmitted: 0 }
const ready = (lang) => ({ state: 'ready', lang, counts: { confirmed: 3, pending: 0, needsReview: 0 }, document: doc(lang), selection })
const BASE = process.env.BASE || 'http://localhost:5199'
;(async () => { const b = await chromium.launch()

  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const page = await ctx.newPage()
  await page.addInitScript(() => { localStorage.setItem('elevation_token', 'h.' + btoa(JSON.stringify({ id: 7 })) + '.s'); localStorage.setItem('elevation_role', 'user') })
  const calls = []
  await page.route('**/api/**', route => { const u = new URL(route.request().url()); calls.push(u.pathname + u.search); if (u.pathname === '/api/session') return route.fulfill({ json: { role: 'user', onboardingCompleted: true } })
    if (u.pathname === '/api/user/delivery') return route.fulfill({ json: ready(u.searchParams.get('lang') || 'es') }); return route.fulfill({ json: {} }) })
  await page.goto(BASE + '/app/delivery/entra', { waitUntil: 'load', timeout: 90000 }); await page.waitForSelector('.dl-parts', { timeout: 60000 })
  const seen = []; let toggled = false
  for (let k = 0; k < 40; k++) { await page.keyboard.press('Tab')
    const d = await page.evaluate(() => { const e = document.activeElement; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { tag: e.tagName, label: (e.getAttribute('aria-label') || e.innerText || e.id || '').slice(0, 40).replace(/\n/g, ' '), type: e.type || '', visible: r.width > 0 && r.height > 0, outline: cs.outlineStyle + ' ' + cs.outlineWidth } })
    seen.push(d)
    if (d.type === 'checkbox' && !toggled) { await page.keyboard.press('Space'); toggled = true; await page.waitForTimeout(500) }
    if (d.label.startsWith('Continuar')) { await page.keyboard.press('Enter'); await page.waitForTimeout(500); break } }
  console.log(seen.map(x => x.tag + ':' + x.type + ':' + x.label + (x.visible ? '' : ' [NO VISIBLE]')).join('\n'))
  console.log('checkbox alternado con Espacio:', toggled, '| URL tras Enter en Continuar:', page.url().replace(BASE, ''))
  console.log('exclude en la última lectura:', calls.filter(c => c.includes('delivery?')).slice(-1)[0])
  await b.close() })()

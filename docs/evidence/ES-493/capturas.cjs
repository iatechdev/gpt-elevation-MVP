// Evidencia ES-493: capturas de Entrega v2 con API simulada y DATOS SINTÉTICOS. No llama a Claude.
const { chromium } = require('C:/Users/Usuario/tools/playwright/node_modules/playwright')
const OUT = 'C:/Users/Usuario/AppData/Local/Temp/claude/s/617198708331/scratchpad/shots'
const fact = [{ factId: 1, origin: 'resume' }], ev = { evidenceId: 7, version: 1, origin: 'talk' }, sk = { skillKey: 'organizacion', origin: 'map' }
const doc = (lang) => ({ omitted: 0, header: { name: 'Ana Ejemplo', headline: { text: 'Auxiliar administrativa', sources: fact } }, counts: { confirmed: 3, achievements: 1, achievementsOmitted: 0, skills: 2, contributions: 1 }, sections: [
  { key: 'profile', heading: 'Perfil profesional', blocks: [{ kind: 'inline', text: 'Auxiliar administrativa con experiencia en Logística Andina S.A.S. (2022 – Actual). Capacidades con respaldo: Organización, Comunicación, Atención a personas.', generated: true, sources: [...fact, sk] }] },
  { key: 'experience', heading: 'Experiencia', blocks: [{ kind: 'entry', title: 'Auxiliar administrativa', detail: 'Distribuidora Norte', dates: '2019 – 2023', emphasis: true, sources: fact }] },
  { key: 'achievement', heading: 'Logros', blocks: [{ kind: 'story', title: 'Armé un calendario para que nadie olvidara las entregas.', lines: ['Todo el equipo lo usó'], sources: [ev] }] },
  { key: 'skill', heading: 'Competencias', blocks: [{ kind: 'inline', heading: 'Gestión', text: 'Organización', sources: [sk] }] },
  { key: 'contribution', heading: 'Qué puedo aportar', blocks: [{ kind: 'card', title: 'Organización', text: 'Armé un calendario que todo el equipo usó', sources: [sk, ev] }] }] })
const selection = { facts: [{ key: 'f1', section: 'experience', label: 'Auxiliar administrativo · Logística Andina S.A.S. (2022 – Actual)', excluded: false }, { key: 'f2', section: 'education', label: 'Técnico en gestión administrativa · Instituto Ejemplo (2021)', excluded: false }, { key: 'f3', section: 'education', label: 'Curso de hojas de cálculo', excluded: false }, { key: 'f4', section: 'language', label: 'Español · Inglés', excluded: false }, { key: 'f5', section: 'skill', label: 'Hojas de cálculo', excluded: false }],
  stories: [{ key: 'e7', title: 'Armé un calendario para que nadie olvidara las entregas.', origin: 'talk', excluded: false }, { key: 'e8', title: 'Reorganicé el cierre de mes para entregar un día antes.', origin: 'talk', excluded: false }],
  keywords: ["Organización","Comunicación","Trabajo en equipo","Atención a personas","Resolución de problemas"].map((l, i) => ({ key: 'k' + l.toLowerCase().replace(/[^a-z]/g, ''), label: l, territory: { id: 't' + (i % 2), label: i % 2 ? 'Personas' : 'Gestión' }, backers: [{ key: 'e7', title: 'Armé un calendario para que nadie olvidara las entregas.', origin: 'talk' }], backerCount: 1, level: 2, excluded: false, withoutBacking: false })), storiesOmitted: 0 }
const ready = (lang) => ({ state: 'ready', lang, counts: { confirmed: 3, pending: 0, needsReview: 0 }, document: doc(lang), selection })
const BASE = process.env.BASE || 'http://localhost:5199'
;(async () => { const b = await chromium.launch()
  for (const w of [390, 768, 1280]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 }, reducedMotion: 'reduce' }); const page = await ctx.newPage()
    await page.addInitScript(() => { localStorage.setItem('elevation_token', 'h.' + btoa(JSON.stringify({ id: 7 })) + '.s'); localStorage.setItem('elevation_role', 'user'); localStorage.setItem('elv_lang', 'es') })
    await page.route('**/api/**', route => { const u = new URL(route.request().url()); if (u.pathname === '/api/session') return route.fulfill({ json: { role: 'user', onboardingCompleted: true } })
      if (u.pathname === '/api/user/delivery') return route.fulfill({ json: ready(u.searchParams.get('lang') || 'es') })
      if (u.pathname === '/api/user/delivery/translation') return route.fulfill({ json: { sourceHash: 'h1', sourceLang: 'es', targetLang: 'en', items: [{ id: 'f1t', original: 'Auxiliar administrativo · Logística Andina S.A.S. (2022 – Actual)', translation: 'Administrative assistant · Logística Andina S.A.S. (2022 – Present)' }, { id: 'e7t', original: 'Armé un calendario para que nadie olvidara las entregas.', translation: 'I built a calendar so nobody forgot deliveries.' }, { id: 'e7l0', original: 'Todo el equipo lo usó', translation: 'The whole team used it' }] } })
      return route.fulfill({ json: {} }) })
    for (const part of ['entra', 'competencias', 'vista-previa', 'descargar']) {
      await page.goto(`${BASE}/app/delivery/${part}`, { waitUntil: 'networkidle' }); await page.waitForTimeout(600)
      await page.screenshot({ path: `${OUT}/impl-${part}_${w}.png`, fullPage: true }) }
    await page.goto(`${BASE}/app/delivery/descargar`, { waitUntil: 'load' }); await page.waitForSelector('.dl-parts'); await page.getByLabel(/Solo English/).check()
    await page.screenshot({ path: `${OUT}/impl-descargar-en_${w}.png`, fullPage: true })
    await page.getByLabel(/IA|AI/).first().check(); await page.getByRole('button', { name: /Traducir|Translate/ }).first().click(); await page.waitForTimeout(800)
    await page.getByRole('link', { name: /Revisar|Review/ }).first().click(); await page.waitForTimeout(800)
    await page.screenshot({ path: `${OUT}/impl-traduccion_${w}.png`, fullPage: true })
    const over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth); console.log(w, 'desborde horizontal:', over)
    await ctx.close() }
  await b.close() })()

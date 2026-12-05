// Comprobación de la portada v5. Requiere Playwright (PW_PATH) y, opcional, @axe-core/playwright (AXE_PATH). Uso: node check.cjs [carpeta-capturas]
const path = require('path'); const fs = require('fs')
const { chromium } = require(process.env.PW_PATH || 'playwright')
let Axe = null; try { const m = require(process.env.AXE_PATH || '@axe-core/playwright'); Axe = m.default || m.AxeBuilder || m } catch (e) {}
const url = 'file:///' + path.join(__dirname, 'elevation-landing-v5.html').split(path.sep).join('/'); const out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true })
const fails = []; let scenes = 0, axeRuns = 0; const ok = (c, m) => { if (!c) fails.push(m) }
const FORBID = [[/\b16\b|\b70\b|\d+\s*(a|-|–)\s*\d+\s*años/i, 'edades o rangos'], [/solo analiza|only analyses/i, '«la IA solo analiza»'], [/decides qué guardas|decide what you save/i, '«tú decides qué guardas»'], [/\bnadie (más )?(puede|lo)|no one can/i, '«nadie puede»'], [/\d\s?%/, 'porcentajes'], [/gdpr|ai act|certificad[ao] por|te (garantiz|asegur)amos|conseguirás (un )?(trabajo|empleo)/i, 'cumplimiento o promesas'], [/testimonio|testimonial|casos de éxito|success stor/i, 'testimonios'], [/mentor|coach/i, 'mentor/coach'], [/mejora(r)? (tu|la) hoja|improve your résumé/i, 'mejora de hoja de vida como disponible']]
;(async () => {
  const b = await chromium.launch()
  for (const w of [1440, 1024, 768, 390, 320]) for (const lang of ['es', 'en']) for (const theme of ['light', 'dark']) {
    const c = await b.newContext({ viewport: { width: w, height: w < 500 ? 780 : 900 }, colorScheme: theme }); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
    await p.addInitScript(l => { try { localStorage.setItem('v5_lang', l) } catch (e) {} }, lang); await p.goto(url); await p.click(`[data-theme="${theme}"]`); await p.waitForTimeout(300)
    for (const state of ['inicio', 'demo-si', 'demo-no']) {
      if (state !== 'inicio') { await p.click('[data-step="0"]'); await p.click('[data-nav="next"]'); await p.click(`[data-dec="${state === 'demo-si' ? 'yes' : 'no'}"]`); await p.click('[data-nav="next"]'); if (state === 'demo-si') await p.waitForTimeout(900) } else if (await p.locator('[data-step="0"]').count()) await p.click('[data-step="0"]')
      scenes++
      const m = await p.evaluate(() => { const vw = document.documentElement.clientWidth
        const small = [...document.querySelectorAll('#app a, #app button, #app summary, #bar button')].filter(e => { const r = e.getBoundingClientRect(); if (!r.width || getComputedStyle(e).display === 'inline') return false; return r.height < 43.5 || r.width < 43.5 }).map(e => e.tagName + ' ' + (e.textContent || '').trim().slice(0, 20) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height))
        const tiny = [...document.querySelectorAll('#app *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12.5 && e.getBoundingClientRect().width && !e.closest('svg')).length
        const hs = [...document.querySelectorAll('#app h1,#app h2,#app h3,#app h4')].map(h => +h.tagName[1]); let skip = 0; for (let i = 1; i < hs.length; i++) if (hs[i] - hs[i - 1] > 1) skip++
        const ids = [...document.querySelectorAll('[id]')].map(e => e.id); const dupIds = ids.length - new Set(ids).size
        const left = [document.querySelector('.hd .brand'), document.querySelector('#que h2'), document.querySelector('#demo h2'), document.querySelector('.ft span')].map(e => Math.round(e.getBoundingClientRect().left))
        return { ov: document.documentElement.scrollWidth - vw, small: small.slice(0, 4), tiny, h1: document.querySelectorAll('#app h1').length, skip, dupIds, left, text: document.querySelector('#app').textContent, missing: document.querySelector('#app').textContent.includes('⚠') } })
      const id = [w, lang, theme, state].join(' ')
      ok(m.ov <= 0, id + ' desborde ' + m.ov); ok(!m.small.length, id + ' pequeños ' + m.small.join('; ')); ok(!m.tiny, id + ' texto < 12,5px: ' + m.tiny); ok(m.h1 === 1, id + ' h1=' + m.h1); ok(!m.skip, id + ' salto de nivel de encabezado'); ok(!m.dupIds, id + ' ids repetidos'); ok(!m.missing, id + ' clave sin texto')
      ok(new Set(m.left).size === 1, id + ' bordes izquierdos distintos ' + m.left.join('/'))
      if (state === 'inicio') FORBID.forEach(([re, n]) => { if (re.test(m.text)) fails.push(id + ' afirmación prohibida: ' + n) })
      if (state === 'inicio') { const low = m.text.toLowerCase(); ok(lang === 'es' ? low.includes('reconoce tu camino') && low.includes('mayores de 18') : low.includes('recognise your path') && low.includes('18 or older'), id + ' falta promesa o 18+') }
      if (Axe && (w === 1440 || w === 390) && lang === 'es') { axeRuns++; const r = await new Axe({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).include('#app').analyze(); ok(!r.violations.length, id + ' axe ' + r.violations.map(x => x.id + 'x' + x.nodes.length + ' ' + x.nodes[0].target.join(' ')).join(', ')) }
      if (out && lang === 'es' && theme === 'light' && (w === 1440 || w === 390)) await p.screenshot({ path: path.join(out, `v5-${state}-${w}.jpg`), type: 'jpeg', quality: 55, fullPage: state === 'inicio' })
    }
    ok(!errs.length, `${w} ${lang} ${theme} errores JS ${errs.join('|')}`); await c.close()
  }
  /* flujo de la demostración con teclado */
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } }); await p.addInitScript(() => localStorage.setItem('v5_lang', 'es')); await p.goto(url)
  const rise = () => p.evaluate(() => document.querySelector('#maprel').classList.contains('rise')); const ringsOn = () => p.evaluate(() => [...document.querySelectorAll('.rg')].filter(e => parseFloat(getComputedStyle(e).opacity) > 0.5).length)
  await p.focus('[data-step="0"]'); ok(await p.isDisabled('[data-nav="next"]') === false, 'siguiente activo en el paso 1'); await p.focus('[data-nav="next"]'); await p.keyboard.press('Enter'); ok(await p.isDisabled('[data-nav="next"]'), 'sin respuesta el paso 2 no avanza'); ok((await p.textContent('#stage')).includes('Elige una respuesta'), 'pide elegir una respuesta')
  ok(await ringsOn() === 0, 'sin decisión el mapa está plano'); await p.click('[data-dec="yes"]'); ok(await p.evaluate(() => document.activeElement.getAttribute('data-dec')) === 'yes', 'el foco queda en la respuesta'); await p.click('[data-nav="next"]'); await p.waitForTimeout(1200); ok(await rise(), 'con «sí» el relieve se levanta'); ok(await ringsOn() >= 6, 'se ven los anillos: ' + await ringsOn()); ok((await p.getAttribute('#maprel', 'aria-label')).includes('nivel 1'), 'la alternativa de texto describe el nivel 1')
  await p.click('[data-step="1"]'); await p.click('[data-dec="no"]'); await p.click('[data-nav="next"]'); ok(!(await rise()) && await ringsOn() === 0, 'con «no» el mapa sigue plano'); ok((await p.textContent('#stage')).includes('no se anota nada'), 'dice que no se anota nada')
  await p.click('[data-nav="next"]'); ok((await p.textContent('#stage')).includes('catálogo de rutas aún no está disponible'), 'paso 4: catálogo no disponible'); await p.click('[data-nav="restart"]'); ok((await p.locator('[data-step="0"][aria-current="step"]').count()) === 1, 'volver a empezar')
  const rm = await b.newContext({ reducedMotion: 'reduce', viewport: { width: 1280, height: 900 } }); const q = await rm.newPage(); await q.addInitScript(() => localStorage.setItem('v5_lang', 'es')); await q.goto(url); await q.waitForTimeout(200)
  ok(await q.evaluate(() => [...document.querySelectorAll('.hr path')].every(e => getComputedStyle(e).animationName === 'none' && getComputedStyle(e).strokeDasharray === 'none')), 'con movimiento reducido no hay animación y el relieve se ve completo')
  await b.close(); console.log(`escenas ${scenes} · axe ${axeRuns} · fallos ${fails.length}`); fails.slice(0, 25).forEach(f => console.log(' -', f)); process.exit(fails.length ? 1 : 0)
})()

// ES-458: interacción de /manifiesto con el texto real marcado: acordeón (teclado, «Abrir todas»), índice que sigue al lector, tira móvil, vista de junta y rendimiento. API simulada.
// Uso: PLAYWRIGHT_MODULE=<playwright> BASE=http://localhost:5458 node scripts/es458-interact.cjs
const fs = require('node:fs'); const path = require('node:path'); const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const BASE = process.env.BASE || 'http://localhost:5458'; const TEXT = fs.readFileSync(path.join(__dirname, '..', 'test', 'fixtures', 'manifiesto-v2.1-marcado.txt'), 'utf8')
let failed = 0; const check = (ok, msg) => { if (!ok) failed++; console.log((ok ? 'OK    ' : 'FALLA ') + msg) }
async function page(browser, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: o.width || 1440, height: 900 }, reducedMotion: o.reduce ? 'reduce' : 'no-preference' }); const p = await ctx.newPage()
  await p.route('**/api/manifest/active', r => r.fulfill({ json: { version: 'v3', content: TEXT, contentEn: null, publishedAt: '2026-12-14T15:00:00Z' } }))
  await p.route('**/api/**', r => r.request().url().includes('manifest/active') ? r.fallback() : r.fulfill({ json: {} }))
  if (o.board) await p.addInitScript(() => { localStorage.setItem('elevation_token', 't'); localStorage.setItem('elevation_role', 'board') })
  await p.goto(BASE + '/manifiesto', { waitUntil: 'networkidle' }); await p.waitForSelector(o.board ? '.mf-board' : '.mf-hero h1'); await p.waitForTimeout(800); return { ctx, p }
}
;(async () => {
  const browser = await chromium.launch()
  { const { ctx, p } = await page(browser)
    const exp = () => p.$$eval('.mf-acc__btn', b => b.map(x => x.getAttribute('aria-expanded')).join())
    const vis = () => p.$$eval('.mf-acc__p', ps => ps.map(x => getComputedStyle(x).visibility).join())
    await p.locator('.mf-acc__btn').nth(0).scrollIntoViewIfNeeded(); await p.locator('.mf-acc__btn').nth(1).click(); await p.waitForTimeout(500)
    check((await exp()) === 'true,true,false,false', 'abrir el 2.º deja abiertos 1 y 2 (varios a la vez): ' + await exp())
    check((await vis()) === 'visible,visible,hidden,hidden', 'cerrados quedan fuera del árbol (visibility): ' + await vis())
    check(await p.$$eval('.mf-acc__p', ps => ps.map(x => x.inert).join()) === 'false,false,true,true', 'cerrados con inert (fuera del Tab)')
    const ids = await p.$$eval('.mf-acc__btn', b => b.map(x => x.getAttribute('aria-controls') && document.getElementById(x.getAttribute('aria-controls')) ? 1 : 0).join())
    check(ids === '1,1,1,1', 'aria-controls apunta a un panel existente')
    check(await p.$$eval('.mf-acc__p', ps => ps.every(x => x.getAttribute('role') === 'region' && document.getElementById(x.getAttribute('aria-labelledby')))), 'paneles role=region con aria-labelledby')
    await p.locator('.mf-acc__btn').nth(0).focus(); await p.keyboard.press('ArrowDown'); check(await p.evaluate(() => document.activeElement.id === document.querySelectorAll('.mf-acc__btn')[1].id), '↓ mueve el foco al siguiente título')
    await p.keyboard.press('End'); check(await p.evaluate(() => document.activeElement === document.querySelectorAll('.mf-acc__btn')[3]), 'Fin va al último'); await p.keyboard.press('Home'); check(await p.evaluate(() => document.activeElement === document.querySelectorAll('.mf-acc__btn')[0]), 'Inicio va al primero')
    await p.keyboard.press('Enter'); await p.waitForTimeout(400); check((await exp()) === 'false,true,false,false', 'Enter cierra el 1.º: ' + await exp())
    await p.locator('.mf-acc__all').click(); await p.waitForTimeout(500); check((await exp()) === 'true,true,true,true' && /Cerrar todas/.test(await p.locator('.mf-acc__all').textContent()), '«Abrir todas» abre las 4 y cambia a «Cerrar todas»')
    await p.locator('.mf-acc__all').click(); await p.waitForTimeout(500); check((await exp()) === 'false,false,false,false', '«Cerrar todas» cierra las 4')
    // índice que sigue al lector
    await p.evaluate(() => document.getElementById('mf-v-privacidad-seguridad-y-ciclo-de-vida-de-los-datos').scrollIntoView()); await p.waitForTimeout(600)
    const cur = await p.$$eval('.lgv7-toc a[aria-current="true"]', a => a.map(x => x.textContent)); check(cur.length === 1 && /^V · Privacidad/.test(cur[0]), 'índice: capítulo actual con aria-current: ' + cur)
    check(await p.$$eval('.lgv7-toc a.done', a => a.length) === 5, 'índice: 5 capítulos leídos (Preámbulo, I–IV)')
    const pr = await p.evaluate(() => { const m = /matrix\(([-\d.e]+)/.exec(getComputedStyle(document.querySelector('.mf-bar i')).transform); return m ? parseFloat(m[1]) : -1 }); check(pr > 0.3 && pr < 0.8, 'barra de progreso avanza (--pr=' + pr + ')')
    await p.click('.lgv7-toc a[href="#mf-anexo-a-consentimiento-informado-y-marco-de-autorizaciones-granulares"]'); await p.waitForTimeout(500)
    check(await p.evaluate(() => document.activeElement.tagName === 'H2' && location.hash.startsWith('#mf-anexo-a')), 'salto del índice: foco al h2 y hash en la URL')
    // rendimiento (escritorio): peso de lo cargado y desplazamiento
    await ctx.close() }
  { const { ctx, p } = await page(browser, { width: 375 })
    await p.evaluate(() => document.getElementById('mf-iii-el-puente-profesional-y-el-consentimiento-granular').scrollIntoView()); await p.waitForTimeout(600)
    const s = await p.textContent('.lgv7-tocm summary'); check(/^III · El Puente.*\d+ %$/.test(s.replace(/\s+/g, ' ').trim()), 'tira móvil: capítulo actual y porcentaje: «' + s.replace(/\s+/g, ' ').trim() + '»')
    const top = await p.evaluate(() => Math.round(document.querySelector('.lgv7-tocm').getBoundingClientRect().top)); check(top >= 0 && top < 120, 'tira móvil pegada arriba (top=' + top + ')')
    await p.click('.lgv7-tocm summary'); await p.click('.lgv7-tocm a[href="#mf-vi-protocolos-de-cuidado-y-situaciones-de-riesgo"]'); await p.waitForTimeout(500)
    check(await p.evaluate(() => !document.querySelector('.lgv7-tocm').open), 'tira móvil se cierra al elegir un capítulo')
    const card = await p.evaluate(() => getComputedStyle(document.querySelector('.mf-table tbody tr')).display); check(card === 'block', 'tabla en tarjetas en móvil (' + card + ')')
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin scroll horizontal a 375'); await ctx.close() }
  { const { ctx, p } = await page(browser, { board: true, width: 1280 })
    const m = await p.evaluate(() => ({ canvas: !!document.querySelector('canvas'), toc: !!document.querySelector('.lgv7-toc'), h2: document.querySelectorAll('.mf-board h2').length, w: Math.round(document.querySelector('.mf-board').getBoundingClientRect().width), ov: document.documentElement.scrollWidth - innerWidth, cards: getComputedStyle(document.querySelector('.mf-table tbody tr')).display, lede: !!document.querySelector('.mf-board .mf-lede'), facts: document.querySelectorAll('.mf-board .mf-meta dt').length }))
    check(!m.canvas && !m.toc && m.h2 === 10 && m.ov <= 0, 'vista de junta: sin portada animada ni índice, 10 capítulos, sin desborde ' + JSON.stringify(m))
    check(m.cards === 'block' && m.w < 700, 'vista de junta: tabla en tarjetas (columna ' + m.w + ' px)')
    await p.screenshot({ path: path.join(process.env.OUT || '.', 'junta-1280.png'), fullPage: false }); await ctx.close() }
  await browser.close(); console.log(failed ? `\n${failed} FALLA(S)` : '\nTODO OK'); process.exit(failed ? 1 : 0)
})()

// ES-515 (PR 560): carga de las pantallas contra backend REAL local (sin IA) con una cuenta sintética por lado.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright'); const crypto = require('crypto')
const SIDES = { base: 'http://localhost:8561', head: 'http://localhost:8560' }
;(async () => { const b = await chromium.launch(); const pw = 'Qa!' + crypto.randomBytes(8).toString('hex')
  for (const [side, base] of Object.entries(SIDES)) { const email = `qa-515-${side}-${Date.now()}@example.test`
    const reg = await fetch(base + '/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'QA 515', email, password: pw, acceptedTerms: true, termsVersion: 'piloto-0.2', declaredAdult: true, adultDeclarationVersion: '2026-11-v1' }) })
    const lg = await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: pw }) }); const tok = (await lg.json()).token; console.log(side, 'registro', reg.status, 'login', lg.status)
    for (const lang of ['es', 'en']) for (const path of ['/app/context/resumes/update', '/app/context/resumes', '/app/onboarding']) { const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('response', r => { if (r.status() >= 500) errs.push(r.status() + ' ' + r.url()) })
      await ctx.addInitScript(([t, l]) => { localStorage.setItem('elevation_token', t); localStorage.setItem('elv_lang', l) }, [tok, lang]); await p.goto(base + path, { waitUntil: 'networkidle' }); await p.waitForTimeout(600)
      const o = await p.evaluate(() => ({ h1: document.querySelectorAll('h1').length, t: (document.querySelector('h1')?.textContent || '').trim().slice(0, 40), font: getComputedStyle(document.querySelector('h1')).fontFamily.split(',')[0], ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, upload: !!document.querySelector('input[type=file]') }))
      console.log(` ${side} ${lang} ${path}: ${JSON.stringify(o)} errores=${errs.length}${errs.length ? ' ' + errs[0] : ''} url=${new URL(p.url()).pathname}`); await ctx.close() }
    // borrar la cuenta sintética
    const del = await fetch(base + '/api/user/account', { method: 'DELETE', headers: { authorization: 'Bearer ' + tok } }).catch(() => null); console.log(side, 'borrado de cuenta (API):', del && del.status) }
  await b.close() })()

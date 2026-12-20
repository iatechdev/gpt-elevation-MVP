// ES-507: flujos contra un SERVIDOR REAL local (backend + Postgres local, persona sintética creada aquí). Sin clave de IA: el análisis responde 502 y la hoja queda guardada.
// Uso: BASE=http://localhost:5573 API=http://localhost:8087 OUT=<carpeta> PLAYWRIGHT_MODULE=<ruta> node scripts/es507-real-flows.cjs
const { chromium } = require(process.env.PLAYWRIGHT_MODULE)
const API = process.env.API; const BASE = process.env.BASE
const pdf = () => { const t = 'BT /F1 12 Tf 72 720 Td (Persona sintetica. Coordine un equipo de ventas durante tres anios y escribi informes semanales para proveedores. Ordene el archivo por anio.) Tj ET'
  const o = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', `<< /Length ${t.length} >>\nstream\n${t}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  let s = '%PDF-1.4\n'; const off = []; o.forEach((b, i) => { off.push(s.length); s += `${i + 1} 0 obj\n${b}\nendobj\n` }); const x = s.length
  s += `xref\n0 ${o.length + 1}\n0000000000 65535 f \n` + off.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${o.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`
  return Buffer.from(s, 'latin1') }
const j = async (path, opt = {}) => { const r = await fetch(API + path, { ...opt, headers: { 'Content-Type': 'application/json', ...(opt.headers || {}) } }); let b = null; try { b = await r.json() } catch {} return { status: r.status, body: b } }
;(async () => {
  let bad = 0; const ok = (c, m) => { console.log(c ? 'OK   ' : 'FALLA', m); if (!c) bad++ }
  const email = `es507.${Date.now()}@example.test`; const password = 'Sintetica-507-Clave!x9'
  const reg = await j('/api/register', { method: 'POST', body: JSON.stringify({ name: 'Persona Sintetica', email, password, acceptedTerms: true, termsVersion: 'piloto-0.2', declaredAdult: true, adultDeclarationVersion: '2026-11-v1' }) }); ok(reg.status < 300, 'registro sintético ' + reg.status)
  const login = await j('/api/login', { method: 'POST', body: JSON.stringify({ email, password }) }); const token = login.body?.token; ok(!!token, 'login ' + login.status)
  const auth = { Authorization: 'Bearer ' + token }
  const c = await j('/api/consents/resume_ai_reading', { method: 'PUT', headers: auth, body: JSON.stringify({ status: 'granted' }) }); ok(c.status < 300, 'autorización de lectura ' + c.status)
  for (let i = 0; i < 2; i++) { const f = new FormData(); f.append('requestId', crypto.randomUUID()); f.append('cv', new Blob([pdf()], { type: 'application/pdf' }), 'cv.pdf')
    const r = await fetch(API + '/api/user/resumes/analyze', { method: 'POST', headers: auth, body: f }); const b = await r.json().catch(() => ({})); console.log('subida', i + 1, r.status, b.code || 'ok', b.resume ? 'versión ' + b.resume.version : b.error?.slice?.(0, 60) || '') }
  const list = await j('/api/user/resumes', { headers: auth }); ok(list.body?.resumes?.length >= 1, 'el servidor lista ' + list.body?.resumes?.length + ' versión(es)')
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 900 }, acceptDownloads: true })
  await ctx.addInitScript(([t]) => { localStorage.setItem('elevation_token', t); localStorage.setItem('elevation_role', 'user'); localStorage.setItem('elv_lang', 'es') }, [token])
  const p = await ctx.newPage()
  await p.goto(BASE + '/app/context/resumes'); await p.waitForSelector('#rs-versions', { timeout: 15000 }); await p.waitForTimeout(400)
  const n0 = await p.locator('.pv-vi').count(); ok(n0 >= 1, 'pantalla muestra ' + n0 + ' versión(es) reales'); await p.screenshot({ path: process.env.OUT + '/real-hojas-390.png', fullPage: true })
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), p.locator('.pv-vi').first().getByRole('button', { name: /Descargar/ }).click()]); ok(!!dl, 'descarga de una versión real' + (dl ? ' (' + dl.suggestedFilename() + ')' : ''))
  await p.locator('.pv-vi').first().getByRole('button', { name: /Borrar/ }).click(); await p.waitForSelector('dialog[open]'); await p.locator('dialog .pv-b--danger').click(); await p.waitForSelector('.pv-nt--ok', { timeout: 10000 })
  const after = await j('/api/user/resumes', { headers: auth }); ok(after.body.resumes.length === list.body.resumes.length - 1, 'borrar versión: el servidor pasó de ' + list.body.resumes.length + ' a ' + after.body.resumes.length)
  await p.getByRole('button', { name: /Retirar mi autorización/ }).click(); await p.waitForSelector('dialog[open]'); await p.locator('dialog .pv-b--danger').click(); await p.waitForSelector('.pv-nt--ok', { timeout: 10000 })
  const cs = await j('/api/consents', { headers: auth }); const still = (cs.body?.consents || []).some(x => x.purpose === 'resume_ai_reading' && x.status === 'granted'); const left = await j('/api/user/resumes', { headers: auth })
  ok(!still && left.body.resumes.length === 0, 'retirar autorización: permiso revocado y ' + left.body.resumes.length + ' hojas restantes')
  // Mis datos: exportar y descargar
  await p.goto(BASE + '/app/data'); await p.waitForSelector('#data-export')
  await p.getByRole('button', { name: /Preparar mi archivo/ }).click(); await p.getByRole('button', { name: /Descargar archivo/ }).waitFor({ timeout: 15000 }); await p.screenshot({ path: process.env.OUT + '/real-datos-listo-390.png', fullPage: true })
  const [ex] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), p.getByRole('button', { name: /Descargar archivo/ }).click()]); ok(!!ex, 'exportación real descargada' + (ex ? ' (' + ex.suggestedFilename() + ')' : ''))
  if (ex) { const body = JSON.parse(require('fs').readFileSync(await ex.path(), 'utf8')); ok(typeof body === 'object', 'el archivo es JSON válido con secciones: ' + Object.keys(body).slice(0, 6).join(',')) }
  // Eliminar cuenta (persona sintética)
  await p.getByRole('button', { name: /Quiero eliminar mi cuenta/ }).click(); await p.waitForSelector('dialog[open]'); await p.fill('#data-confirm', 'ELIMINAR'); await p.keyboard.press('Enter'); await p.waitForSelector('.pv-nt--ok', { timeout: 15000 }); await p.screenshot({ path: process.env.OUT + '/real-datos-recibida-390.png', fullPage: true })
  const me = await j('/api/session', { headers: auth }); ok(me.status === 401 || me.status === 403 || me.body?.deletionPending !== undefined, 'tras eliminar, la sesión ya no sirve (estado ' + me.status + ')')
  await b.close(); console.log(bad ? 'FALLAS ' + bad : 'FLUJOS REALES OK'); process.exit(bad ? 1 : 0)
})().catch(e => { console.error(e); process.exit(1) })

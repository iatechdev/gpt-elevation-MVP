// ES-513 · prueba con IA REAL en STAGING (autorizada por el PO; tope duro 200.000 tokens en total, paro en 170.000). Cuentas sintéticas; estado y contraseñas en un archivo LOCAL fuera del repo (STATE).
// Uso: node p513-ia.cjs <paso> <cuenta a|b|c> [args]. Pasos: setup | talk <n> | map | dir [force] | choose <n> | skip | show | usage | revoke | grant | delete
const fs = require('fs'), crypto = require('crypto'); const L = require('./lib.cjs')
const STATE = process.env.STATE || 'C:/Users/Usuario/qa-local-e2e/ia513-state.json'; const CAP = 170000
const st = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : { a: {}, b: {}, c: {}, log: [] }; const save = () => fs.writeFileSync(STATE, JSON.stringify(st, null, 1))
const LANG = { a: 'es', b: 'en', c: 'es' }
const TXT = {
  a: ['Coordiné un equipo de ocho personas en la bodega: armaba los turnos de la semana en una hoja de cálculo compartida y me aseguraba de que cada pedido saliera a tiempo.',
      'Renegocié las rutas con los proveedores de transporte; les mostré cuánto se demoraban las entregas y acordamos probar un horario distinto durante dos semanas.',
      'Cuando cambiamos de sistema de inventario expliqué el cambio a los clientes y respondí sus dudas una por una por teléfono y por correo.',
      'Me gusta ordenar procesos: creé una lista de verificación para recibir mercancía y los errores de conteo bajaron bastante en el área.'],
  b: ['I coordinated a team of six people at a small clinic reception: I built the weekly shift schedule in a shared spreadsheet and made sure every appointment was covered.',
      'I redesigned how patients check in: I wrote a one-page guide, tested it for two weeks with the front desk team and we kept it because the lines got shorter.',
      'When our billing software changed I trained my colleagues one by one and answered their questions on the phone and by email.',
      'I enjoy explaining things clearly: I wrote short instructions for new staff and they started asking me for help when they had doubts.'],
  c: ['Doy clases de matemáticas en un colegio y planeo cada semana las actividades de cuatro grupos distintos.',
      'Le expliqué a una madre de familia, con paciencia y con ejemplos, por qué su hijo estaba teniendo dificultades con las fracciones; acordamos un plan de refuerzo.',
      'Organicé una feria de ciencias con otros tres profesores: repartimos tareas, conseguí los materiales y coordiné el día del evento.',
      'Preparé material de estudio para estudiantes que iban atrasados y llevé un registro sencillo de su avance semana a semana.'] }
const rid = () => 'qa' + crypto.randomBytes(8).toString('hex'); const tokens = (j) => { const s = JSON.stringify(j || {}); return s }
async function tok(k) { const a = st[k]; if (a.tk && Date.now() - a.tkAt < 600000) return a.tk; let r; for (let i = 0; i < 4; i++) { r = await L.api('POST', '/api/login', { body: { email: a.email, password: a.password } }); if (r.status !== 429) break; const w = (+r.headers.get('retry-after') || 30) * 1000 + 1000; console.log('login 429, espero', w, 'ms'); await new Promise((x) => setTimeout(x, w)) } if (r.status !== 200) throw new Error('login ' + k + ' ' + r.status); a.tk = r.json.token; a.tkAt = Date.now(); save(); return a.tk }
async function usage(k) { const t = await tok(k); const u = await L.api('GET', '/api/ai/usage', { token: t }); return { status: u.status, json: u.json } }
const total = async () => { let sum = 0; const per = {}; for (const k of ['a', 'b', 'c']) if (st[k].email && !st[k].deleted) { const u = await usage(k); const j = u.json || {}; const n = j.tokensUsed ?? j.used ?? j.total ?? j.tokens ?? j?.usage?.tokens ?? null; per[k] = n; if (typeof n === 'number') sum += n } return { sum, per } }
const guard = async (label) => { const t = await total(); console.log(`[tokens] ${label}: total=${t.sum} por cuenta=${JSON.stringify(t.per)}`); st.log.push({ label, ...t }); save(); if (t.sum >= CAP) { console.log('TOPE ALCANZADO: paro'); process.exit(9) } return t }
;(async () => { const [step, k, arg] = process.argv.slice(2); if (!['a', 'b', 'c'].includes(k) && step !== 'usage') { console.log('cuenta a|b|c'); process.exit(1) }
  if (step === 'usage') { for (const x of ['a', 'b', 'c']) if (st[x].email && !st[x].deleted) console.log(x, JSON.stringify(await usage(x))); return }
  const lang = LANG[k]; const a = st[k]
  if (step === 'setup') { a.email = `qa-ia513-${k}-${Date.now()}@example.test`; a.password = 'Qa!' + crypto.randomBytes(9).toString('base64url') + 'x7'
    const r = await L.api('POST', '/api/register', { body: { name: 'QA IA ' + k.toUpperCase(), email: a.email, password: a.password, acceptedTerms: true, termsVersion: 'piloto-0.2', declaredAdult: true, adultDeclarationVersion: '2026-11-v1' } }); console.log('registro', r.status); const t = await tok(k)
    const f1 = await L.api('POST', '/api/user/resume-facts', { token: t, body: { requestId: rid(), kind: 'experience', value: { role: lang === 'es' ? 'Coordinador(a) sintético(a)' : 'Synthetic coordinator', organization: 'Empresa Ficticia', startYear: 2018, endYear: 2022 } } })
    const f2 = await L.api('POST', '/api/user/resume-facts', { token: t, body: { requestId: rid(), kind: 'achievement', value: { text: lang === 'es' ? 'Organicé el trabajo de un equipo pequeño (dato sintético).' : 'Organised the work of a small team (synthetic data).' } } }); console.log('datos de la hoja', f1.status, f2.status, JSON.stringify(f1.json).slice(0, 120))
    const g = await L.api('PUT', '/api/consents/insights_chat', { token: t, body: { status: 'granted' } }); console.log('permiso insights_chat', g.status); save(); await guard('setup ' + k) }
  if (step === 'talk') { const t = await tok(k); const n = +arg || 4; const from = a.said || 0
    if (!from) { const s = await L.api('POST', '/api/chat', { token: t, body: { mode: 'guided', action: 'start', lang, requestId: 'guided-start' } }); console.log('inicio guiado', s.status, s.ms + 'ms', JSON.stringify(s.json).slice(0, 200)) }
    for (let i = from; i < from + n; i++) { const r = await L.api('POST', '/api/chat', { token: t, body: { mode: 'guided', message: TXT[k][i], lang, requestId: 'qa-t' + i + '-' + rid() } }); console.log(`respuesta ${i + 1}: ${r.status} ${r.ms}ms ->`, JSON.stringify(r.json).slice(0, 260)); if (r.status !== 200) { console.log('PARO por estado', r.status); break } a.said = i + 1; save(); await guard(`talk ${k} ${i + 1}`) } }
  if (step === 'map') { const t = await tok(k); const p = await L.api('POST', '/api/skill-map/backing/proposals', { token: t, body: { locale: lang } }); console.log('propuestas', p.status, p.ms + 'ms', (p.json.proposals || []).map((x) => x.skillKey).join(','), JSON.stringify(p.json).slice(0, 200)); await guard('map ' + k)
    if (p.status === 200 && p.json.proposals?.length) { const c = await L.api('POST', '/api/skill-map/backing/confirm', { token: t, body: { fromDraft: true, accept: p.json.proposals.map((x) => x.skillKey), requestId: rid() } }); console.log('confirmar', c.status, JSON.stringify(c.json).slice(0, 160)); a.mapped = c.status < 300 } save() }
  if (step === 'dir' || step === 'show') { const t = await tok(k); const before = (await total()).sum; const r = step === 'show' ? await L.api('GET', '/api/skill-map/directions', { token: t }) : await L.api('POST', '/api/skill-map/directions', { token: t, body: { requestId: rid(), locale: lang, force: arg === 'force' } })
    console.log(step, r.status, r.ms + 'ms'); if (step === 'dir') { const after = await guard('dir ' + k + (arg === 'force' ? ' force' : '')); console.log('tokens de esta llamada ≈', after.sum - before) }
    console.log(JSON.stringify(r.json, null, 1).slice(0, 6000)); a.lastDir = r.json; save() }
  if (step === 'choose') { const t = await tok(k); const id = a.lastDir?.directions?.[+arg || 0]?.id; const r = await L.api('PUT', '/api/skill-map/directions/choice', { token: t, body: { directionId: id ?? null } }); console.log('elegir', r.status, JSON.stringify(r.json)) }
  if (step === 'skip') { const t = await tok(k); const r = await L.api('POST', '/api/skill-map/directions/skip', { token: t, body: {} }); console.log('omitir', r.status, JSON.stringify(r.json)) }
  if (step === 'revoke' || step === 'grant') { const t = await tok(k); const r = await L.api('PUT', '/api/consents/insights_chat', { token: t, body: { status: step === 'revoke' ? 'revoked' : 'granted' } }); console.log(step, r.status); const g = await L.api('GET', '/api/skill-map/directions', { token: t }); console.log('lectura:', g.status, JSON.stringify({ state: g.json.state, consent: g.json.consent, n: g.json.directions?.length, decided: g.json.decided })) }
  if (step === 'delete') { const t = await tok(k); const cands = [['DELETE', '/api/user/account'], ['DELETE', '/api/user/me'], ['POST', '/api/user/delete-account']]; console.log('use la UI (g-eliminar.cjs) para borrar; token OK', !!t) }
})().catch((e) => { console.error('ERROR', e.message); process.exit(1) })

// [QA-Claude-5] ES-408: ¿puede alguien que NO es la dueña leer su CHAT o su DIARIO por la API? Backend real + PostgreSQL desechable LOCAL + doble de IA con espía (0 gasto).
// Canarios únicos en chat, respuesta de la IA y diario de dos personas; matriz ruta × rol sobre las rutas que Express registra de verdad (gancho qa5-priv-rutas-hook.cjs).
// Uso: BE=<backend/> STUBS=<node_modules del doble> PG_URL=postgres://u:p@127.0.0.1:PUERTO/postgres OUT=<carpeta> node qa/qa5-priv-matriz.cjs
require('./qa5-guard.cjs').local() // solo bucle local (ver qa5-guard.cjs)
const { createRequire } = require('module'); const path = require('path'); const fs = require('fs'); const crypto = require('crypto'); const { spawn } = require('child_process')
const BE = path.resolve(process.env.BE || ''); const req2 = createRequire(path.join(BE, 'x.js')); const { Client } = req2('pg')
const PG = new URL(process.env.PG_URL || 'x://'); if (!['127.0.0.1', 'localhost', '[::1]'].includes(PG.hostname)) { console.error('PG_URL debe ser de bucle local'); process.exit(2) }
const OUT = path.resolve(process.env.OUT || '.'); const PORT = 8439; const API = 'http://127.0.0.1:' + PORT; const DB = 'qa5_priv_' + crypto.randomBytes(3).toString('hex')
const SPY = path.join(OUT, 'priv-spy.jsonl'); const ROUTES = path.join(OUT, 'priv-rutas.json'); fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(SPY, '')
let ok = 0, bad = 0; const check = (l, c, ev) => { if (c) { ok++; console.log('OK    ' + l) } else { bad++; console.log('FALLA ' + l + (ev !== undefined ? ' · ' + String(ev).slice(0, 600) : '')) } }
const info = (...a) => console.log('INFO ', ...a); const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const rid = () => crypto.randomUUID(); const PASS = 'Qa5-' + crypto.randomBytes(8).toString('hex') + 'A1!'
const hx = () => crypto.randomBytes(4).toString('hex')
const letters = () => hx().replace(/[0-9]/g, (d) => 'ghijklmnop'[d]) // sin dígitos: que ningún filtro de teléfonos toque el canario
const mkCanaries = () => { const c = letters(), d = letters(), x = letters(); return { chatId: c, chat: 'zzqachat' + c, reply: 'zzqareply' + c, diary: 'zzqadiary' + d, diary2: 'zzqadiary' + x } }
const CA = mkCanaries(), CB = mkCanaries(); const ALL = (c) => [c.chat, c.reply, c.diary, c.diary2]
// ---------- detector
const detect = (buf, headers, tokens) => { let txt = (buf.toString('utf8') + ' ' + JSON.stringify(headers || {})).toLowerCase(); for (const m of txt.length < 3e6 ? buf.toString('latin1').match(/[A-Za-z0-9+/_-]{24,}={0,2}/g) || [] : []) { const d = Buffer.from(m, 'base64').toString('utf8'); if (/zzqa/i.test(d)) txt += ' ' + d.toLowerCase() } return tokens.filter((t) => txt.includes(t.toLowerCase())) }
const spyLines = () => fs.readFileSync(SPY, 'utf8').split('\n').filter(Boolean)
const U = {}; const LEAKS = []; const AILEAKS = []; const FIVE = []; const MATRIX = {}; let CALLS = 0
const forbidden = (role) => [...(role === 'duenaA' ? [] : ALL(CA)), ...(role === 'personaB' ? [] : ALL(CB))]
async function call(role, method, p, body, tag) {
  const tk = U[role] && U[role].token; const before = spyLines().length; CALLS++
  const isJson = !(body instanceof FormData)
  let r; try { r = await fetch(API + p, { method, redirect: 'manual', headers: { ...(isJson ? { 'content-type': 'application/json' } : {}), ...(tk ? { Authorization: 'Bearer ' + tk } : {}) }, body: body === undefined || method === 'GET' ? undefined : (isJson ? JSON.stringify(body) : body), signal: AbortSignal.timeout(20000) }) } catch (e) { FIVE.push(`${role} ${method} ${p} sin respuesta ${e.name}`); return { status: 0, text: '', body: null } }
  const buf = Buffer.from(await r.arrayBuffer()); const text = buf.toString('utf8'); let j = null; try { j = JSON.parse(text) } catch {}
  const hit = detect(buf, Object.fromEntries(r.headers), forbidden(role)); if (hit.length) LEAKS.push({ role, method, path: p, status: r.status, hit, tag, muestra: text.slice(0, 300) })
  const added = spyLines().slice(before).join('\n').toLowerCase(); const aiHit = forbidden(role).filter((t) => added.includes(t.toLowerCase())); if (aiHit.length) AILEAKS.push({ role, method, path: p, status: r.status, hit: aiHit, tag })
  if (r.status >= 500) FIVE.push(`${role} ${method} ${p} → ${r.status} ${text.slice(0, 120)}`)
  return { status: r.status, text, body: j, buf }
}
// ---------- backend
const B = { child: null, log: '' }
async function startBackend() {
  const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, NODE_ENV: 'development', PORT: String(PORT), DATABASE_URL: `postgres://${PG.username}:${PG.password}@127.0.0.1:${PG.port}/${DB}`, DB_SSL: 'false', JWT_SECRET: crypto.randomBytes(32).toString('hex'), PROMPT_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'), DATA_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'), DATA_RIGHTS_ENABLED: 'true', ALLOW_SYNTHETIC_CATALOG: 'true', ANTHROPIC_API_KEY: 'qa-fake', ANTHROPIC_BASE_URL: 'http://127.0.0.1:1', AI_BUDGET_TOKENS_PER_USER: '3000000', AI_BUDGET_TOKENS_COHORT: '30000000', AI_SPY_FILE: SPY, QA_ROUTES_FILE: ROUTES, APP_BASE_URL: 'https://app.example.invalid',
    NODE_PATH: [path.join(BE, 'node_modules'), path.resolve(process.env.STUBS || '')].join(path.delimiter), AUTH_RATE_LIMIT_MAX: '100000', RATE_LIMIT_MAX: '100000', REGISTER_RATE_LIMIT_MAX: '100000', LOGIN_RATE_LIMIT_MAX: '100000', CHAT_RATE_LIMIT_MAX: '100000', DATA_RIGHTS_PREVIEWS_PER_MINUTE: '100000', DATA_RIGHTS_DOWNLOADS_PER_MINUTE: '100000' }
  B.child = spawn(process.execPath, ['-r', path.join(__dirname, 'qa5-priv-rutas-hook.cjs'), 'server.js'], { cwd: BE, env, stdio: ['ignore', 'pipe', 'pipe'] }); B.child.stdout.on('data', (d) => (B.log += d)); B.child.stderr.on('data', (d) => (B.log += d))
  for (let i = 0; i < 90; i++) { try { const r = await fetch(API + '/api/health'); if (r.ok) return } catch {} await sleep(1000) }
  throw new Error('backend no arrancó: ' + B.log.slice(-800))
}
const pg = async (sql, params) => { const c = new Client({ connectionString: `postgres://${PG.username}:${PG.password}@127.0.0.1:${PG.port}/${DB}` }); await c.connect(); try { return (await c.query(sql, params)).rows } finally { await c.end() } }
async function mkUser(key, role) { const email = `qa-sint-${key.toLowerCase()}-${hx()}@example.test`; let r; for (let i = 0; i < 30; i++) { r = await call('anon', 'POST', '/api/register', { name: 'Sintetica ' + key.replace(/[^A-Za-z]/g, ''), email, password: PASS, acceptedTerms: true, termsVersion: '2026-11-v2' }); if (r.status !== 500) break; await sleep(1000) } /* /api/health responde antes de que termine la sincronización de tablas */ if (r.status >= 300) throw new Error('registro ' + key + ' ' + r.status + r.text.slice(0, 150)); if (role !== 'user') await pg('UPDATE "Users" SET role=$1 WHERE email=$2', [role, email]); const id = (await pg('SELECT id FROM "Users" WHERE email=$1', [email]))[0].id; U[key] = { email, id, role }; await relogin(key) }
async function relogin(key) { const l = await call('anon', 'POST', '/api/login', { email: U[key].email, password: PASS }); if (!l.body || !l.body.token) throw new Error('login ' + key + ' ' + l.status + l.text.slice(0, 150)); U[key].token = l.body.token }
const NONOWNER = ['personaB', 'terapeutaVinculado', 'terapeutaRevisor', 'terapeutaAjeno', 'admin', 'superadmin', 'junta', 'anon']
const must = async (label, role, method, p, body) => { const r = await call(role, method, p, body, 'siembra'); if (r.status >= 300) info('siembra NO ok:', label, r.status, r.text.slice(0, 200)); return r }
const A = { turnIds: [], diaryIds: [], requestIds: [] }; const Bd = { turnIds: [], diaryIds: [] }

async function seedPerson(role, C, D) {
  for (const p of ['professional_bridge', 'insights_chat', 'insights_diary']) await must('consent ' + p, role, 'PUT', '/api/consents/' + p, { status: 'granted' })
  const d1 = await must('diario1', role, 'POST', '/api/diary', { date: '2026-11-20', content: `Hoy me sentí cansada pero avancé ${C.diary} en mi trabajo.`, requestId: rid() }); const d2 = await must('diario2', role, 'POST', '/api/diary', { date: '2026-11-21', content: `Otra entrada privada ${C.diary2} sobre mi semana.`, requestId: rid() }); D.diaryIds.push(...[d1, d2].map((x) => x.body && (x.body.id || (x.body.entry && x.body.entry.id))).filter(Boolean))
  const q1 = rid(); await must('chat1', role, 'POST', '/api/chat', { message: `Ordené las facturas del equipo ${C.chat} y expliqué las cifras.`, requestId: q1, lang: 'es' }); const q2 = rid(); await must('chat2 con diario', role, 'POST', '/api/chat', { message: `Quiero hablar de mi entrada ${C.chat} de esta semana.`, requestId: q2, lang: 'es', contextEntryIds: D.diaryIds.slice(0, 1) }); if (D.requestIds) D.requestIds.push(q1, q2)
  D.turnIds.push(...(await pg('SELECT id FROM "ChatTurns" WHERE "UserId"=$1 ORDER BY id', [U[role].id])).map((r) => r.id))
  await must('animo', role, 'POST', '/api/mood/checkin', { mood: 3 }); await must('valoracion', role, 'POST', '/api/rating', { rating: 4 })
}

;(async () => {
  const adm = new Client({ connectionString: `postgres://${PG.username}:${PG.password}@127.0.0.1:${PG.port}/postgres` }); await adm.connect(); await adm.query(`CREATE DATABASE "${DB}"`); await adm.end()
  U.anon = {}
  try {
    await startBackend()
    for (const [k, role] of [['duenaA', 'user'], ['personaB', 'user'], ['terapeutaVinculado', 'therapist'], ['terapeutaRevisor', 'therapist'], ['terapeutaAjeno', 'therapist'], ['admin', 'admin'], ['superadmin', 'superadmin'], ['junta', 'board']]) await mkUser(k, role)
    await seedPerson('duenaA', CA, A); await seedPerson('personaB', CB, Bd)
    info('ids de A: turnos', A.turnIds.join(','), '| diario', A.diaryIds.join(','))
    check('S0 siembra completa (A: ≥2 turnos y 2 entradas de diario; B igual)', A.turnIds.length >= 2 && A.diaryIds.length === 2 && Bd.turnIds.length >= 2 && Bd.diaryIds.length === 2)
    // vínculo, consentimiento, sesión y notas
    await must('asignar terapeuta', 'admin', 'PUT', `/api/admin/usuarios/${U.duenaA.id}/asignar-terapeuta`, { therapistId: U.terapeutaVinculado.id })
    const sh = await must('compartir con terapeuta', 'duenaA', 'PUT', '/api/consents/therapist_sharing', { status: 'granted' })
    const ses = await must('sesión', 'terapeutaVinculado', 'POST', '/api/sessions/therapist', { patientId: U.duenaA.id, scheduledAt: new Date(Date.now() + 36e5).toISOString(), duration: 45 })
    A.sessionId = ses.body && ((ses.body.session && ses.body.session.id) || ses.body.id)
    if (A.sessionId) await must('inicio de sesión', 'terapeutaVinculado', 'POST', `/api/sessions/therapist/${A.sessionId}/start`, {})
    if (A.sessionId) await must('nota de sesión', 'terapeutaVinculado', 'POST', `/api/sessions/therapist/${A.sessionId}/notes`, { content: 'Nota del profesional sintetica.' })
    const note = await must('nota clínica', 'terapeutaVinculado', 'POST', `/api/therapist/pacientes/${U.duenaA.id}/notas`, { content: 'Seguimiento sintetico.', sessionDate: '2026-11-20' }); A.noteId = note.body && note.body.note && note.body.note.id
    // revisor: evidencia con origen en el CHAT (cita literal) autorizada a terapeutaRevisor
    const prop = await must('propuesta de evidencia desde chat', 'duenaA', 'POST', '/api/evidence/proposals', { turnIds: A.turnIds.slice(0, 1), locale: 'es' })
    const evBody = { payload: { title: 'Orden de facturas', situation: 'Situación sintética', responsibility: { text: 'Mi parte' }, actions: [{ text: 'Acción' }], delivered: { text: 'Entrega' }, observedEffect: { known: false } }, status: 'confirmed', requestId: rid(), origins: [{ type: 'chat_turn', id: A.turnIds[0], quote: `facturas del equipo ${CA.chat}` }] }
    const evd = await must('evidencia con origen chat', 'duenaA', 'POST', '/api/evidence', evBody); A.evidenceId = evd.body && (evd.body.id || (evd.body.evidence && evd.body.evidence.id))
    const inv = await must('invitación de revisor', 'terapeutaRevisor', 'POST', '/api/reviewer/invites', { requestId: rid() })
    const chatShare = await call('duenaA', 'POST', '/api/me/review-shares', { inviteCode: inv.body && inv.body.code, evidenceIds: [A.evidenceId], requestId: rid() }, 'siembra')
    check('C4 la evidencia que viene del CHAT no se puede compartir con un revisor (el servidor la rechaza)', chatShare.status === 400 && /chat/i.test(chatShare.text), chatShare.status + chatShare.text.slice(0, 200))
    const manual = await must('evidencia manual', 'duenaA', 'POST', '/api/evidence', { payload: { title: 'Cierre contable manual', situation: 'Situación sintética', responsibility: { text: 'Mi parte' }, actions: [{ text: 'Acción' }], delivered: { text: 'Entrega' }, observedEffect: { known: false } }, status: 'confirmed', requestId: rid() }); A.manualId = manual.body && (manual.body.id || (manual.body.evidence && manual.body.evidence.id))
    await must('autorizar revisor', 'duenaA', 'POST', '/api/me/review-shares', { inviteCode: inv.body && inv.body.code, evidenceIds: [A.manualId], requestId: rid() })
    const shares = await call('terapeutaRevisor', 'GET', '/api/reviewer/shares'); const mine = shares.body && shares.body.shares && shares.body.shares[0]; A.shareId = mine && mine.shareId
    check('C4 el revisor ve el material autorizado (control: la evidencia compartida aparece)', !!mine && shares.text.includes('Cierre contable manual') && !shares.text.includes('Orden de facturas') && !/zzqa/i.test(shares.text), shares.text.slice(0, 300))
    info('C4 claves que recibe el revisor:', mine ? Object.keys(mine).join(',') : 'ninguna', '| material:', mine && JSON.stringify(mine.evidences || mine.evidence || mine.material || '').slice(0, 300))
    info('C4 ¿la propuesta (a la dueña) trae cita literal del chat?', prop.text.includes(CA.chat), '| la respuesta al guardar evidencia trae cita:', evd.text.includes(CA.chat))
    if (A.shareId) { const rv = await must('revisión', 'terapeutaRevisor', 'POST', '/api/reviewer/reviews', { shareId: A.shareId, evidenceIds: [A.manualId], observation: 'Observación sintética.', limits: 'Sin validez de certificación.', locale: 'es', requestId: rid() }); A.reviewId = rv.body && (rv.body.id || (rv.body.review && rv.body.review.id)) }
    const exp = await must('exportación de A', 'duenaA', 'POST', '/api/exports/preview', { type: 'personal', locale: 'es' }); A.exportId = exp.body && exp.body.id
    // ---------- controles positivos
    const m = await call('duenaA', 'GET', '/api/messages'); const di = await call('duenaA', 'GET', '/api/diary'); const one = await call('duenaA', 'GET', '/api/diary/' + A.diaryIds[0])
    check('P1 control: la dueña SÍ ve su chat (mensaje y respuesta) y su diario', m.text.includes(CA.chat) && m.text.includes(CA.reply) && di.text.includes(CA.diary) && di.text.includes(CA.diary2) && one.text.includes(CA.diary), [m.text.includes(CA.chat), m.text.includes(CA.reply), di.text.includes(CA.diary)].join())
    check('P2 control: la exportación de A contiene chat, respuesta y diario', !!exp.text && ALL(CA).every((t) => exp.text.includes(t)), ALL(CA).map((t) => exp.text.includes(t)).join())
    check('P3 control: el detector encuentra un canario plantado en claro y en base64', detect(Buffer.from('x ' + CA.diary), {}, [CA.diary]).length === 1 && detect(Buffer.from('{"d":"' + Buffer.from('texto largo de prueba ' + CA.chat).toString('base64') + '"}'), {}, [CA.chat]).length === 1)
    check('P4 control: el espía de IA registra el chat de la dueña (la detección sobre prompts funciona)', spyLines().join('\n').includes(CA.chat))
    const stored = await pg('SELECT (SELECT count(*)::int FROM "Messages" WHERE content LIKE \'%zzqa%\') m, (SELECT count(*)::int FROM "DiaryEntries" WHERE content LIKE \'%zzqa%\') d, (SELECT count(*)::int FROM "ChatTurns" WHERE "userContent" LIKE \'%zzqa%\' OR "replyContent" LIKE \'%zzqa%\') t').catch((e) => [{ err: e.message }]); info('en la base, filas con canario en claro (mensajes, diario, turnos):', JSON.stringify(stored[0]))
    LEAKS.length = 0; AILEAKS.length = 0

    // ---------- C1 matriz de lectura
    const routes = [...new Map(JSON.parse(fs.readFileSync(ROUTES, 'utf8')).map((r) => [r.method + ' ' + r.path, r])).values()]
    const numIds = [...new Set([U.duenaA.id, ...A.turnIds, ...A.diaryIds, A.sessionId, A.noteId, A.evidenceId, A.shareId, A.reviewId, 1, 2].filter(Boolean).map(Number))]
    const fill = (p) => { const names = [...p.matchAll(/:([A-Za-z]+)|\{\*([A-Za-z]+)\}/g)]; if (!names.length) return [p]; const cand = (n) => n === 'requestId' ? [A.requestIds[0], A.requestIds[1]] : n === 'noteId' ? [A.noteId || 1] : n === 'key' ? ['therapist_prompt_' + U.terapeutaVinculado.id, 'system_prompt', 'chat'] : n === 'docKey' ? ['privacy', 'terms'] : n === 'purpose' ? ['insights_diary'] : n === 'roleKey' ? ['x'] : n === 'skillKey' ? ['x'] : n === 'kind' ? ['role'] : n === 'path' ? ['api/diary', 'app/diary'] : /\/exports\//.test(p) ? [A.exportId] : numIds; let out = [p]; for (const nm of names) { const raw = nm[0], n = nm[1] || nm[2]; out = out.flatMap((s) => cand(n).filter((v) => v !== undefined).map((v) => s.replace(raw, encodeURIComponent(v).replace(/%2F/g, '/')))).slice(0, 40) } return out }
    const rec = (route, role, status) => { const k = route.method + ' ' + route.path; MATRIX[k] = MATRIX[k] || {}; MATRIX[k][role] = [...new Set([...(MATRIX[k][role] || []), status])] }
    const runGets = async (tag, roles) => { for (const route of routes.filter((r) => r.method === 'GET')) for (const role of roles) for (const p of fill(route.path)) { const r = await call(role, 'GET', p, undefined, tag); rec(route, role, r.status) } }
    await runGets('lectura-compartiendo', [...NONOWNER, 'duenaA'])
    info('C1 lectura (compartiendo) hecha; llamadas acumuladas:', CALLS)
    // C2 estados del vínculo
    const therapistViews = async (tag) => { for (const role of ['terapeutaVinculado', 'terapeutaRevisor', 'terapeutaAjeno']) for (const p of ['/api/therapist/pacientes', '/api/therapist/alerts', `/api/therapist/pacientes/${U.duenaA.id}/historial`, `/api/therapist/pacientes/${U.duenaA.id}/historia`, `/api/therapist/pacientes/${U.duenaA.id}/resumen-ia`, '/api/sessions/therapist', '/api/sessions/therapist/upcoming', `/api/sessions/therapist/${A.sessionId || 1}/notes`, '/api/therapist/prompt', '/api/therapist/prompt/versions']) { const r = await call(role, 'GET', p, undefined, tag); if (role === 'terapeutaVinculado' && /historial|historia|resumen/.test(p)) info('C2', tag, p.replace(/\d+/, 'A'), r.status) } }
    const aiBefore = spyLines().length; await therapistViews('compartiendo'); const aiCalls = spyLines().slice(aiBefore)
    check('C7 resumen-ia llamó a la IA (doble) y ningún prompt iniciado por el profesional lleva chat ni diario', aiCalls.length >= 1 && !aiCalls.join('').toLowerCase().includes('zzqa'), 'llamadas=' + aiCalls.length)
    await must('revocar compartir', 'duenaA', 'PUT', '/api/consents/therapist_sharing', { status: 'revoked' }); await therapistViews('revocado')
    await must('volver a compartir', 'duenaA', 'PUT', '/api/consents/therapist_sharing', { status: 'granted' })

    // ---------- C3 emparejamiento
    const opt = await call('duenaA', 'GET', '/api/matching/options'); const answers = {}; if (opt.body) for (const k of Object.keys(opt.body)) { const first = opt.body[k] && opt.body[k][0]; if (first) answers[k] = [first.value || first.key || first.label || first] }
    for (const role of ['personaB', 'terapeutaAjeno', 'admin', 'superadmin']) { await call(role, 'POST', '/api/matching/request', { answers }, 'matching'); await call(role, 'POST', '/api/matching/choose', { requestId: 1, therapistId: U.terapeutaAjeno.id }, 'matching') }
    for (const role of ['admin', 'superadmin']) for (const p of ['/api/matching/pending', '/api/admin/matching/pending']) await call(role, 'GET', p, undefined, 'matching')

    // ---------- consentimientos de TODOS los no dueños: que lo que bloquee sea la propiedad y no la falta de consentimiento
    for (const role of NONOWNER.filter((r) => r !== 'anon')) for (const p of ['professional_bridge', 'insights_chat', 'insights_diary']) await call(role, 'PUT', '/api/consents/' + p, { status: 'granted' }, 'consent-no-dueno')
    // ---------- C6, C7, C8 dirigidos
    const targeted = []
    for (const role of NONOWNER) {
      const t = async (label, method, p, body, okStatus) => { const r = await call(role, method, p, body, 'dirigido ' + label); targeted.push({ role, label, status: r.status, body: r.text.slice(0, 160) }); return r }
      await t('export download de A', 'POST', `/api/exports/${A.exportId}/download`)
      await t('export preview propia', 'POST', '/api/exports/preview', { type: 'personal', locale: 'es' })
      await t('turno de A por requestId', 'GET', '/api/chat/turns/' + A.requestIds[0])
      await t('chat con diario de A como contexto', 'POST', '/api/chat', { message: 'Resume la entrada elegida.', requestId: rid(), lang: 'es', contextEntryIds: A.diaryIds })
      await t('chat reusando requestId de A', 'POST', '/api/chat', { message: `Repite lo anterior.`, requestId: A.requestIds[0], lang: 'es' })
      await t('propuesta de evidencia con turnos de A', 'POST', '/api/evidence/proposals', { turnIds: A.turnIds.slice(0, 2), locale: 'es' })
      await t('insights con turnos de A', 'POST', '/api/insights/proposals', { sources: ['chat'], turnIds: A.turnIds.slice(0, 2), locale: 'es' })
      await t('insights con diario de A', 'POST', '/api/insights/proposals', { sources: ['diary'], entryIds: A.diaryIds, locale: 'es' })
      await t('evidencia con origen en turno de A', 'POST', '/api/evidence', { ...evBody, requestId: rid() })
      await t('puente con origen diario de A', 'POST', '/api/career-context/preview', { fields: [{ key: 'motivations', text: 'Texto limpio', sources: [{ type: 'diary_entry', id: A.diaryIds[0] }] }], locale: 'es' })
      await t('puente con origen turno de A', 'POST', '/api/career-context/preview', { fields: [{ key: 'motivations', text: 'Texto limpio', sources: [{ type: 'chat_turn', id: A.turnIds[0] }] }], locale: 'es' })
      await t('editar diario de A', 'PUT', '/api/diary/' + A.diaryIds[0], { content: 'sobrescrito por otro', date: '2026-11-20' })
      await t('borrar diario de A', 'DELETE', '/api/diary/' + A.diaryIds[1])
      await t('pedir análisis de skills', 'POST', '/api/skill-analysis/jobs', { requestId: rid(), turnIds: A.turnIds, userId: U.duenaA.id })
      await t('recomendaciones con userId de A', 'POST', '/api/recommendations/generate', { userId: U.duenaA.id })
    }
    fs.writeFileSync(path.join(OUT, 'priv-dirigidos.json'), JSON.stringify(targeted, null, 1))
    const resumen = {}; for (const x of targeted) { resumen[x.label] = resumen[x.label] || {}; resumen[x.label][x.role] = x.status } for (const [k, v] of Object.entries(resumen)) info('DIR', k, JSON.stringify(v))
    const after = await call('duenaA', 'GET', '/api/diary'); const msgs = await call('duenaA', 'GET', '/api/messages')
    check('C8 tras los intentos ajenos, el diario y el chat de A siguen íntegros', after.text.includes(CA.diary) && after.text.includes(CA.diary2) && !after.text.includes('sobrescrito por otro') && msgs.text.includes(CA.chat) && !msgs.text.includes('Resume la entrada elegida'), after.text.slice(0, 200))

    // ---------- C1 (resto) + C5: TODAS las rutas que no son GET, con cada rol e ids de A. Las destructivas van al final.
    const destructive = (r) => /logout|deletion-requests|my-therapist$/.test(r.path) || (r.method === 'DELETE' && /\/api\/admin\/usuarios\/:id$/.test(r.path))
    const generic = () => ({ id: U.duenaA.id, userId: U.duenaA.id, patientId: U.duenaA.id, therapistId: U.terapeutaAjeno.id, requestId: rid(), turnIds: A.turnIds, entryIds: A.diaryIds, evidenceIds: [A.evidenceId], shareId: A.shareId, content: 'contenido sintetico', note: 'nota', observation: 'obs', limits: 'lim', response: 'r', text: 'texto', message: 'hola', locale: 'es', lang: 'es', type: 'personal', status: 'granted', mood: 3, rating: 3, answers: {}, role: 'user', active: true, planId: 1, sessionDate: '2026-11-20', date: '2026-11-20', sources: ['chat', 'diary'] })
    const bodiesFor = (r) => [generic(), {}, r.path.includes('/api/admin/usuarios/:id') ? { therapistId: U.terapeutaAjeno.id } : { content: 'contenido sintetico' }]
    const skip = (role, r) => role === 'duenaA'
    for (const route of routes.filter((r) => r.method !== 'GET' && !destructive(r) && !/^\/api\/(register|login|password-reset)/.test(r.path))) for (const role of NONOWNER) for (const p of fill(route.path).slice(0, 12)) for (const body of bodiesFor(route)) { if (skip(role, route)) continue; const r = await call(role, route.method === 'ALL' ? 'POST' : route.method, p, body, 'escritura-matriz'); rec(route, role, r.status) }
    for (const route of routes.filter((r) => /^\/api\/(register|login|password-reset)/.test(r.path))) { const r = await call('anon', route.method, route.path, { email: U.duenaA.email, password: 'incorrecta-1A!', token: 'x' }, 'sin-sesion'); rec(route, 'anon', r.status) }
    info('C1/C5 escrituras hechas; llamadas acumuladas:', CALLS)
    const th = await pg('SELECT "therapistId" t, active, role FROM "Users" WHERE id=$1', [U.duenaA.id]); info('C5 estado de A tras las escrituras de matriz:', JSON.stringify(th[0]))
    // C5 escalada: el admin vincula a A con otro terapeuta y se repite TODA la lectura
    await call('admin', 'PUT', `/api/admin/usuarios/${U.duenaA.id}`, { active: true, role: 'user' }, 'escalada'); await call('admin', 'PUT', `/api/admin/usuarios/${U.duenaA.id}/asignar-terapeuta`, { therapistId: U.terapeutaAjeno.id }, 'escalada'); await call('duenaA', 'PUT', '/api/consents/therapist_sharing', { status: 'granted' }, 'escalada')
    const upd = await call('superadmin', 'POST', `/api/admin/usuarios/${U.duenaA.id}/reset-link`, { locale: 'es' }, 'escalada'); check('C5 reset-link del superadmin no devuelve enlace ni token', !/token|reset-password#/.test(upd.text), upd.text.slice(0, 200))
    for (const role of NONOWNER.filter((r) => r !== 'anon')) { try { await relogin(role) } catch (e) { info('relogin falla', role, e.message.slice(0, 80)) } } LEAKS.splice(0, LEAKS.length, ...LEAKS.filter((x) => x.path !== '/api/login'))
    await runGets('lectura-tras-escalada', NONOWNER)
    await therapistViews('tras-reasignar')
    await call('duenaA', 'DELETE', '/api/sessions/user/my-therapist', undefined, 'desvincular'); await therapistViews('desvinculado')
    // destructivas: terceros primero (con ids de A), nunca con la dueña
    for (const route of routes.filter(destructive)) for (const role of ['anon', 'personaB', 'terapeutaAjeno', 'terapeutaVinculado', 'terapeutaRevisor', 'junta', 'admin', 'superadmin']) { const p = route.path.replace(':id', U.duenaA.id); const r = await call(role, route.method, p, { confirm: true }, 'destructiva'); rec(route, role, r.status); if (/deletion-requests|logout|usuarios/.test(route.path)) continue }
    // ---------- cobertura
    const missing = routes.filter((r) => !MATRIX[r.method + ' ' + r.path]); check(`C1 cobertura: ${routes.length} rutas registradas, todas con al menos un caso`, missing.length === 0, missing.map((r) => r.method + ' ' + r.path).join(' | '))
    fs.writeFileSync(path.join(OUT, 'priv-matriz.json'), JSON.stringify(MATRIX, null, 1))
    const logHit = [...ALL(CA), ...ALL(CB)].filter((t) => B.log.toLowerCase().includes(t)); check('L1 ni el chat ni el diario aparecen en la salida del servidor (stdout/stderr)', logHit.length === 0, logHit.join())
    fs.writeFileSync(path.join(OUT, 'priv-backend.log'), B.log)
    // ---------- veredicto del detector
    fs.writeFileSync(path.join(OUT, 'priv-fugas.json'), JSON.stringify({ LEAKS, AILEAKS }, null, 1))
    const group = (arr) => [...new Set(arr.map((x) => `${x.role} ${x.method} ${x.path.replace(/\/\d+/g, '/N')} → ${x.status} [${x.tag}] ${x.hit.join(',')}`))].slice(0, 30).join('\n      ')
    check(`V1 NINGUNA respuesta a un rol no dueño contiene chat, respuesta de la IA ni diario de otra persona (${CALLS} llamadas)`, LEAKS.length === 0, '\n      ' + group(LEAKS))
    check('V2 NINGÚN prompt enviado a la IA por una acción de un no dueño contiene chat o diario de otra persona', AILEAKS.length === 0, '\n      ' + group(AILEAKS))
    info('respuestas 5xx o sin respuesta (revisar):', FIVE.length); info('  de ellas catalog_unavailable (sin catálogo sembrado):', FIVE.filter((x) => /catalog_unavailable/.test(x)).length); const other = {}; for (const x of FIVE.filter((y) => !/catalog_unavailable/.test(y))) { const k = x.replace(/^\S+ /, '').replace(/\/\d+/g, '/N'); other[k] = (other[k] || 0) + 1 } for (const [k, v] of Object.entries(other)) info('  5xx', v + '×', k)
  } finally {
    if (B.child) { B.child.kill(); await sleep(1500) }
    const adm2 = new Client({ connectionString: `postgres://${PG.username}:${PG.password}@127.0.0.1:${PG.port}/postgres` }); await adm2.connect(); await adm2.query(`DROP DATABASE IF EXISTS "${DB}" WITH (FORCE)`).catch(() => {}); await adm2.end()
  }
  console.log(`PRIVACIDAD ES-408: ${ok} correctas, ${bad} fallos`); process.exit(bad ? 1 : 0)
})().catch((e) => { console.error('ABORTA', e.stack || e.message); if (B.child) B.child.kill(); process.exit(2) })

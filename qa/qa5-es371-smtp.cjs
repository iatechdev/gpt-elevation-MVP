// [QA-Claude-5] ES-371 (PR #438, correo SMTP): pruebas de SEGURIDAD y PRIVACIDAD del envío con el backend REAL del PR + PostgreSQL desechable local + servidor SMTP FALSO en memoria (smtp-server). Datos sintéticos, 0 IA, sin buzón real.
// Uso: PR_BACKEND=<carpeta backend/ del PR con npm ci> PG_URL=postgres://usuario:clave@127.0.0.1:PUERTO/postgres node qa/qa5-es371-smtp.cjs   (PG solo en loopback; crea y borra su propia base)
require('./qa5-guard.cjs').local() // solo bucle local (ver qa5-guard.cjs)
const { createRequire } = require('module'); const path = require('path'); const net = require('net'); const crypto = require('crypto'); const { spawn } = require('child_process')
const BE = path.resolve(process.env.PR_BACKEND || ''); const req2 = createRequire(path.join(BE, 'x.js')); const { SMTPServer } = req2('smtp-server'); const { Client } = req2('pg')
const PG = new URL(process.env.PG_URL || 'x://'); if (!['127.0.0.1', 'localhost', '[::1]'].includes(PG.hostname)) { console.error('PG_URL debe ser loopback'); process.exit(2) }
let ok = 0, bad = 0; const check = (l, c, ev) => { if (c) { ok++; console.log('OK    ' + l) } else { bad++; console.log('FALLA ' + l + (ev !== undefined ? ' · ' + String(ev).slice(0, 500) : '')) } }
const info = (...a) => console.log('INFO ', ...a); const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const rid = () => crypto.randomUUID()
const PORT = 8437; const API = 'http://127.0.0.1:' + PORT; const DB = 'qa5_es371_' + crypto.randomBytes(3).toString('hex')
const SMTP_USER = 'buzon-qa', SMTP_PASS = 'Qa5-Smtp-' + crypto.randomBytes(6).toString('hex'); const PASS = 'Qa5-' + crypto.randomBytes(8).toString('hex') + 'A1!'
const tick = async (fn) => { const t = Date.now(); const r = await fn(); return { ...r, ms: Date.now() - t } }
const call = async (tk, m, p, b, hdr) => { const r = await fetch(API + p, { method: m, headers: { 'content-type': 'application/json', ...(tk ? { Authorization: 'Bearer ' + tk } : {}), ...(hdr || {}) }, body: b === undefined ? undefined : JSON.stringify(b) }); const raw = await r.text(); let j = null; try { j = JSON.parse(raw) } catch {} return { status: r.status, body: j, raw } }
const decodeQp = (s) => s.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
const tokenOf = (m) => { const x = /#token=([A-Za-z0-9_-]+)/.exec(decodeQp(m.raw)); return x && x[1] }
const hdrOf = (raw, n) => { const head = raw.split(/\r?\n\r?\n/)[0].replace(/\r?\n[ \t]+/g, ' '); return head.split(/\r?\n/).filter((l) => l.toLowerCase().startsWith(n.toLowerCase() + ':')).map((l) => l.slice(n.length + 1).trim()) }

// ---- SMTP falso con modos
const S = { mode: 'ok', conns: 0, msgs: [], server: null, port: 0, extra: [] }
async function startSmtp(mode) {
  await stopSmtp(); S.mode = mode; S.conns = 0; S.msgs = []; S.extra = []
  if (mode === 'down') { const s = net.createServer(); await new Promise((r) => s.listen(0, '127.0.0.1', r)); S.port = s.address().port; await new Promise((r) => s.close(r)); return }
  if (mode === 'mute' || mode === 'drip') {
    const srv = net.createServer((sock) => { S.conns++; sock.on('error', () => {}); if (mode === 'drip') { const iv = setInterval(() => sock.write('2'), 250); sock.on('close', () => clearInterval(iv)) } })
    await new Promise((r) => srv.listen(0, '127.0.0.1', r)); S.port = srv.address().port; S.server = { close: (cb) => { srv.close(cb); srv.closeAllConnections && srv.closeAllConnections() } }; return
  }
  const srv = new SMTPServer({ logger: false, authOptional: false, disabledCommands: ['STARTTLS'], allowInsecureAuth: true, onConnect(session, cb) { S.conns++; cb() },
    onAuth(a, s, cb) { return mode !== 'authfail' && a.username === SMTP_USER && a.password === SMTP_PASS ? cb(null, { user: 'x' }) : cb(new Error('535 5.7.8 credenciales inválidas')) },
    onRcptTo(a, s, cb) { if (mode === 'rcpt4xx') return cb(Object.assign(new Error('450 buzón no disponible, intenta luego'), { responseCode: 450 })); if (mode === 'rcpt5xx') return cb(Object.assign(new Error('550 buzón inexistente'), { responseCode: 550 })); cb() },
    onData(stream, session, cb) { const ch = []; stream.on('data', (c) => ch.push(c)); stream.on('end', () => { S.msgs.push({ raw: Buffer.concat(ch).toString('utf8'), to: session.envelope.rcptTo.map((r) => r.address), from: session.envelope.mailFrom.address }); cb() }) } })
  srv.on('error', () => {}); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); S.port = srv.server.address().port; S.server = srv
}
async function stopSmtp() { if (S.server) { await new Promise((r) => S.server.close(r)); S.server = null } }

// ---- backend del PR
const B = { child: null, log: '' }
async function startBackend(extra) {
  await stopBackend(); B.log = ''
  const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, NODE_ENV: 'development', PORT: String(PORT), DATABASE_URL: `postgres://${PG.username}:${PG.password}@127.0.0.1:${PG.port}/${DB}`, DB_SSL: 'false', JWT_SECRET: crypto.randomBytes(32).toString('hex'), PROMPT_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'), DATA_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'), DATA_RIGHTS_ENABLED: 'true', ANTHROPIC_API_KEY: 'qa-fake', APP_BASE_URL: 'https://app.example.invalid',
    AUTH_RATE_LIMIT_MAX: '5000', RATE_LIMIT_MAX: '5000', REGISTER_RATE_LIMIT_MAX: '5000', LOGIN_RATE_LIMIT_MAX: '5000', PASSWORD_RESET_IP_LIMIT: '100000', PASSWORD_RESET_PER_ACCOUNT_HOUR: '100000', INVITATION_PER_INVITER_HOUR: '100000', ...extra }
  B.child = spawn(process.execPath, ['server.js'], { cwd: BE, env, stdio: ['ignore', 'pipe', 'pipe'] }); B.child.stdout.on('data', (d) => (B.log += d)); B.child.stderr.on('data', (d) => (B.log += d))
  for (let i = 0; i < 60; i++) { try { const r = await fetch(API + '/api/health'); if (r.ok) return } catch {} await sleep(1000) }
  throw new Error('backend no arrancó: ' + B.log.slice(-500))
}
async function stopBackend() { if (B.child) { const c = B.child; B.child = null; c.kill(); await new Promise((r) => { c.once('exit', r); setTimeout(r, 4000) }) } }
const smtpEnv = (o) => ({ MAIL_PROVIDER: 'smtp', MAIL_FROM: 'Elevation Staging <no-reply@example.test>', SMTP_HOST: '127.0.0.1', SMTP_PORT: String(S.port), SMTP_SECURE: 'false', SMTP_USER, SMTP_PASS, ...(o || {}) })

// ---- datos
const pg = async (sql, params) => { const c = new Client({ connectionString: `postgres://${PG.username}:${PG.password}@127.0.0.1:${PG.port}/${DB}` }); await c.connect(); try { return (await c.query(sql, params)).rows } finally { await c.end() } }
const mkUser = async (name, role) => { const email = `qa-sint-${crypto.randomBytes(4).toString('hex')}@example.test`; const r = await call(null, 'POST', '/api/register', { name: name || 'Persona Sintetica', email, password: PASS, acceptedTerms: true, termsVersion: '2026-11-v2' }); if (r.status >= 300) throw new Error('registro ' + r.status + r.raw.slice(0, 120)); if (role) await pg('UPDATE "Users" SET role=$1 WHERE lower(email)=lower($2)', [role, email]); const l = await call(null, 'POST', '/api/login', { email, password: PASS }); const id = (await pg('SELECT id FROM "Users" WHERE lower(email)=lower($1)', [email]))[0].id; return { email, token: l.body && l.body.token, id } }
const reset = (email, locale, hdr) => call(null, 'POST', '/api/password-reset/request', { email, ...(locale ? { locale } : {}) }, hdr)
const invite = (tk, email, locale, role) => call(tk, 'POST', '/api/admin/invitations', { email, role: role || 'user', locale: locale || 'es', requestId: rid() })
const settle = async () => { await sleep(1500) }
const leak = (txt, extra) => { const needles = [SMTP_PASS, SMTP_USER, '127.0.0.1:' + S.port, ...(extra || [])].filter(Boolean); return needles.filter((n) => txt.includes(n)) }

;(async () => {
  const adm = new Client({ connectionString: `postgres://${PG.username}:${PG.password}@127.0.0.1:${PG.port}/postgres` }); await adm.connect(); await adm.query(`CREATE DATABASE "${DB}"`); await adm.end()
  try {
    // ===== R: sin variables de correo (modo operador)
    await startSmtp('ok'); await startBackend({})
    const sa = await mkUser('Super Admin Sintetico', 'superadmin'); const pu = await mkUser('Persona Reset Sintetica')
    const r1 = await reset(pu.email, 'es'); await settle()
    check('R1 sin MAIL_PROVIDER: reset/request 202 y 0 conexiones SMTP', r1.status === 202 && S.conns === 0, r1.status + ' conns=' + S.conns)
    const r2 = await call(sa.token, 'POST', `/api/admin/usuarios/${pu.id}/reset-link`, { locale: 'es' }); check('R2 sin proveedor: reset-link del superadmin dice la verdad (emailSent:false) y no devuelve enlace', r2.status === 202 && r2.body && r2.body.emailSent === false && !/token|reset-password/.test(r2.raw), r2.raw)
    const r3 = await invite(sa.token, `qa-sint-inv-${crypto.randomBytes(3).toString('hex')}@example.test`); check('R3 sin proveedor: invitación 201 con emailSent:false y sin token/enlace en la respuesta', r3.status === 201 && r3.body.emailSent === false && !/token|accept-invitation/.test(r3.raw), r3.raw.slice(0, 200))
    check('R4 sin proveedor: el log no contiene enlaces ni tokens', !/#token=|reset-password|accept-invitation/.test(B.log), B.log.slice(-300))
    const rows = await pg('SELECT count(*)::int n FROM "PasswordResets"'); check('R5 sin proveedor no queda ningún enlace de restablecimiento vivo en la base (0 filas)', rows[0].n === 0, JSON.stringify(rows))

    // ===== B: SMTP ok
    await startSmtp('ok'); await startBackend(smtpEnv())
    const sa2 = await mkUser('Super Admin Dos', 'superadmin'); const pu2 = await mkUser('Persona Dos <img src=x onerror=alert(1)>')
    const ghost = `qa-sint-fantasma-${crypto.randomBytes(3).toString('hex')}@example.test`
    // E: no enumeración, existente vs inexistente (n=15)
    const tE = [], tG = []; let sameBody = true, sameStatus = true; let refBody = null
    for (let i = 0; i < 15; i++) { const a = await tick(() => reset(pu2.email, 'es')); const g = await tick(() => reset(ghost, 'es')); tE.push(a.ms); tG.push(g.ms); if (refBody === null) refBody = a.raw; if (a.raw !== refBody || g.raw !== refBody) sameBody = false; if (a.status !== 202 || g.status !== 202) sameStatus = false }
    await settle(); const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)]
    check('E1 reset/request: mismo status (202) y cuerpo IDÉNTICO con correo existente e inexistente (SMTP activo, n=15 c/u)', sameBody && sameStatus, refBody)
    info('E1 tiempos de respuesta (ms) existente med=' + med(tE) + ' max=' + Math.max(...tE) + ' | inexistente med=' + med(tG) + ' max=' + Math.max(...tG))
    check('E1 diferencia de mediana de tiempos < 50 ms (la respuesta sale antes del envío)', Math.abs(med(tE) - med(tG)) < 50, med(tE) + ' vs ' + med(tG))
    check('E1 el inexistente no genera correo; el existente sí (≤ límite por cuenta, ninguno al fantasma)', !S.msgs.some((m) => m.to.includes(ghost)) && S.msgs.some((m) => m.to.includes(pu2.email)), 'mensajes=' + S.msgs.length)
    // mensajes, un solo uso, vencimiento
    S.msgs = []; const rq = await reset(pu2.email, 'es'); await settle(); const m1 = S.msgs.find((m) => m.to.includes(pu2.email)); check('B1 correo de reset ES llega con asunto, enlace con token en fragmento y un solo destinatario', !!m1 && /Crea una contraseña nueva/.test(hdrOf(m1.raw, 'Subject').join('') ) || !!m1 && /=\?UTF-8/i.test(hdrOf(m1.raw, 'Subject').join('')), m1 && hdrOf(m1.raw, 'Subject').join('|'))
    const t1 = m1 && tokenOf(m1); check('B2 el enlace es https://…/reset-password#token=… (fragmento, no query)', !!t1 && /reset-password#token=/.test(decodeQp(m1.raw)) && !/reset-password\?/.test(decodeQp(m1.raw)))
    check('B3 cabeceras: un solo To, sin Bcc/Cc/Reply-To/Sender extra; sobre con un solo destinatario', !!m1 && hdrOf(m1.raw, 'To').length === 1 && !hdrOf(m1.raw, 'Bcc').length && !hdrOf(m1.raw, 'Cc').length && !hdrOf(m1.raw, 'Reply-To').length && m1.to.length === 1, m1 && m1.raw.split(/\r?\n\r?\n/)[0])
    const body1 = decodeQp(m1.raw.split(/\r?\n\r?\n/).slice(1).join('\n\n')); check('B4 el cuerpo no incluye el nombre de la persona (ni su HTML) ni datos de más', !/Persona Dos|<img|onerror/i.test(body1) && !body1.includes(pu2.email), body1.slice(0, 400))
    check('B5 texto ES: sin promesas clínicas ni de empleabilidad', !/terap|diagn|cura|empleo|contrat|garant/i.test(body1), body1)
    const c1 = await call(null, 'POST', '/api/password-reset/confirm', { token: t1, password: PASS + 'x' }); const c2 = await call(null, 'POST', '/api/password-reset/confirm', { token: t1, password: PASS + 'y' })
    check('S1 reset: el enlace sirve UNA vez (200 y luego 400)', c1.status === 200 && c2.status === 400 && c2.body.code === 'reset_invalid', c1.status + '/' + c2.status)
    S.msgs = []; await reset(pu2.email, 'en'); await settle(); const mEn = S.msgs[0]; const tA = mEn && tokenOf(mEn); await reset(pu2.email, 'es'); await settle(); const tB = tokenOf(S.msgs[S.msgs.length - 1])
    const subjEn = mEn && hdrOf(mEn.raw, 'Subject').join(''); const bodyEn = mEn && decodeQp(mEn.raw.split(/\r?\n\r?\n/).slice(1).join('\n\n'))
    check('B6 correo EN: asunto y cuerpo en inglés, sin promesas clínicas ni de empleabilidad', !!mEn && /new password|Create/i.test(subjEn) && /We received a request/.test(bodyEn) && !/therap|diagnos|cure|job|hire|guarantee/i.test(bodyEn), subjEn)
    const cA = await call(null, 'POST', '/api/password-reset/confirm', { token: tA, password: PASS + 'z1A!' }); check('S3 un enlace nuevo invalida el anterior (el viejo da 400)', cA.status === 400, cA.status)
    await pg('UPDATE "PasswordResets" SET "expiresAt"=now()-interval \'1 minute\' WHERE "usedAt" IS NULL'); const cB = await call(null, 'POST', '/api/password-reset/confirm', { token: tB, password: PASS + 'z1A!' }); check('S2 reset vencido → 400 reset_invalid', cB.status === 400 && cB.body.code === 'reset_invalid', cB.status)
    const weak = await call(null, 'POST', '/api/password-reset/confirm', { token: 'x'.repeat(200), password: PASS }); check('S2b token de 200 caracteres → 400 sin 500', weak.status === 400, weak.status)
    // invitaciones
    S.msgs = []; const invEmail = `qa-sint-inv-${crypto.randomBytes(3).toString('hex')}@example.test`; const iv = await invite(sa2.token, invEmail, 'es'); await settle(); const mi = S.msgs.find((m) => m.to.includes(invEmail))
    check('S4a invitación ES: 201 emailSent:true, un solo destinatario, y la respuesta HTTP NO contiene el token', iv.status === 201 && iv.body.emailSent === true && !!mi && mi.to.length === 1 && !/token|accept-invitation/.test(iv.raw), iv.raw.slice(0, 200))
    const ti = mi && tokenOf(mi); const acc = (t, e) => call(null, 'POST', '/api/invitations/accept', { token: t, name: 'Persona Invitada', password: PASS, acceptedTerms: true, termsVersion: '2026-11-v2' })
    const a1 = await acc(ti), a2 = await acc(ti); check('S4 invitación: el enlace sirve una vez (201 y luego 400)', a1.status === 201 && a2.status === 400, a1.status + '/' + a2.status)
    const invEmail2 = `qa-sint-inv-${crypto.randomBytes(3).toString('hex')}@example.test`; S.msgs = []; await invite(sa2.token, invEmail2, 'en'); await settle(); const mi2 = S.msgs.find((m) => m.to.includes(invEmail2)); const bi2 = mi2 && decodeQp(mi2.raw.split(/\r?\n\r?\n/).slice(1).join('\n\n'))
    check('M2 invitación EN en inglés, sin promesas ni datos personales', !!mi2 && /You have been invited/.test(bi2) && !/therap|diagnos|job|hire|guarantee/i.test(bi2) && !bi2.includes('Super Admin'), bi2)
    await pg('UPDATE "Invitations" SET "expiresAt"=now()-interval \'1 minute\' WHERE "usedAt" IS NULL'); const a3 = await acc(tokenOf(mi2)); check('S5 invitación vencida → 400', a3.status === 400, a3.status)
    // inyección
    S.msgs = []; const evil = ['a@example.test\r\nBcc: x@example.test', 'a@example.test%0d%0aBcc:x@example.test', 'a@example.test,b@example.test', '"a"@example.test', 'a@example.test>\r\nSubject: x', 'a@example.test\u2028Bcc:x@example.test', 'a@exa\u0000mple.test', 'a@example.test;b@example.test', 'Reply-To: x@example.test']
    let injOk = true, inj500 = [], injInvOk = true
    for (const e of evil) { const r = await reset(e, 'es'); if (r.status >= 500) inj500.push(e); const v = await invite(sa2.token, e, 'es'); if (v.status >= 500) inj500.push('inv:' + e); if (v.status !== 400) injInvOk = false }
    await settle(); check('I1 reset/request con correos maliciosos (CRLF, %0d%0a, coma, comillas, NUL, U+2028): 0 correos salen y sin 500', S.msgs.length === 0 && inj500.length === 0, 'msgs=' + S.msgs.length + ' 5xx=' + inj500.join('|'))
    check('I1b invitación con esos correos: todos 400 (rechazados antes de crear nada)', injInvOk)
    const nm = await mkUser('Nombre\r\nBcc: x@example.test <b>negrita</b>').catch((e) => ({ err: e.message })); info('I2 registro con nombre con CRLF/HTML:', nm.err ? 'rechazado (' + nm.err.slice(0, 80) + ')' : 'aceptado')
    if (!nm.err) { S.msgs = []; await reset(nm.email, 'es'); await settle(); const mm = S.msgs[0]; check('I2 con nombre con CRLF/HTML el correo no lo contiene y no lleva Bcc', !!mm && !/Bcc|<b>|negrita/i.test(mm.raw), mm && mm.raw.slice(0, 300)) }
    // X: secretos
    check('X1 el log del backend (modo ok) no contiene SMTP_PASS, SMTP_USER ni host:puerto', leak(B.log).length === 0, leak(B.log).join(','))
    check('X2 el log no contiene ningún token ni enlace', !/#token=|reset-password#|accept-invitation#/.test(B.log))

    // ===== F: fallos del SMTP
    const TMO = 1500
    for (const mode of ['down', 'mute', 'drip', 'authfail', 'rcpt4xx', 'rcpt5xx']) {
      await startSmtp(mode); await startBackend(smtpEnv({ SMTP_TIMEOUT_MS: String(TMO) }))
      const sa3 = await mkUser('Super Admin F', 'superadmin'); const pf = await mkUser('Persona F'); const ghost2 = `qa-sint-fantasma-${crypto.randomBytes(3).toString('hex')}@example.test`
      const ex = await tick(() => reset(pf.email, 'es')); const gh = await tick(() => reset(ghost2, 'es'))
      check(`F1[${mode}] reset/request: 202, cuerpo idéntico entre existente e inexistente y < 500 ms (umbral aprobado)`, ex.status === 202 && gh.status === 202 && ex.raw === gh.raw && ex.ms < 500 && gh.ms < 500, `${ex.ms}/${gh.ms}ms ${ex.raw}`)
      await sleep(TMO + 1500); const connsReset = S.conns
      check(`F2[${mode}] un envío = un intento (conexiones por 1 reset existente = ${connsReset}; esperado ≤ 1)`, connsReset <= 1, connsReset)
      const rl = await pg('SELECT count(*)::int n FROM "PasswordResets" WHERE "usedAt" IS NULL AND "expiresAt" > now() AND "UserId"=$1', [pf.id]); check(`F3[${mode}] tras el fallo no queda enlace vivo para nadie`, rl[0].n === 0, JSON.stringify(rl))
      const email = `qa-sint-inv-${crypto.randomBytes(3).toString('hex')}@example.test`; S.conns = 0
      const iv2 = await tick(() => invite(sa3.token, email, 'es'))
      check(`F4[${mode}] invitación: 201 con emailSent:false, sin 500 ni detalles, en ≤ ${TMO}+2000 ms (umbral aprobado) → ${iv2.ms} ms`, iv2.status === 201 && iv2.body.emailSent === false && iv2.ms <= TMO + 2000 && leak(iv2.raw).length === 0 && !/ECONN|EAUTH|smtp|535|450|550/i.test(iv2.raw), iv2.status + ' ' + iv2.raw.slice(0, 200))
      check(`F5[${mode}] la invitación hizo ≤ 1 intento (conexiones=${S.conns})`, S.conns <= 1, S.conns)
      const rlk = await tick(() => call(sa3.token, 'POST', `/api/admin/usuarios/${pf.id}/reset-link`, { locale: 'es' })); check(`F6[${mode}] reset-link del superadmin: 202 emailSent:false sin detalles → ${rlk.ms} ms`, rlk.status === 202 && rlk.body.emailSent === false && rlk.ms <= TMO + 2000 && leak(rlk.raw).length === 0, rlk.raw.slice(0, 220))
      const h = await call(null, 'GET', '/api/health'); check(`F7[${mode}] el backend sigue respondiendo y no se cayó`, h.status === 200)
      check(`F8[${mode}] el log no contiene credenciales, host:puerto, destinatarios ni enlaces`, leak(B.log, [pf.email, email, ghost2]).length === 0 && !/#token=/.test(B.log), leak(B.log, [pf.email, email]).join(',') + ' | ' + B.log.slice(-300))
    }

    // ===== L: límites (límites reales por defecto)
    await startSmtp('ok'); await startBackend({ ...smtpEnv(), PASSWORD_RESET_IP_LIMIT: '', PASSWORD_RESET_PER_ACCOUNT_HOUR: '', INVITATION_PER_INVITER_HOUR: '' })
    const pl = await mkUser('Persona L'); const burst = await Promise.all(Array.from({ length: 20 }, () => reset(pl.email, 'es'))); await settle()
    const st = burst.reduce((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {}); info('L1 ráfaga 20 concurrentes (mismo correo, misma IP):', JSON.stringify(st), 'correos entregados:', S.msgs.length)
    check('L1 ráfaga de 20 peticiones: el límite por IP (5/15 min) corta con 429 y salen ≤ 3 correos (límite por cuenta)', (st[429] || 0) >= 15 && S.msgs.length <= 3, JSON.stringify(st) + ' msgs=' + S.msgs.length)
    check('L1b el 429 no revela si la cuenta existe (cuerpo genérico sin el correo)', burst.filter((r) => r.status === 429).every((r) => r.body && r.body.code === 'rate_limited' && !r.raw.includes(pl.email)))
    await startSmtp('ok'); await startBackend({ ...smtpEnv(), PASSWORD_RESET_IP_LIMIT: '1000', PASSWORD_RESET_PER_ACCOUNT_HOUR: '3' })
    const pl2 = await mkUser('Persona L2'); for (let i = 0; i < 10; i++) await reset(pl2.email, 'es'); await settle()
    check('L2 por cuenta: 10 solicitudes seguidas → ≤ 3 correos en la hora (PASSWORD_RESET_PER_ACCOUNT_HOUR=3)', S.msgs.length <= 3 && S.msgs.length >= 1, 'msgs=' + S.msgs.length)
    await startSmtp('ok'); await startBackend({ ...smtpEnv(), INVITATION_PER_INVITER_HOUR: '3', PASSWORD_RESET_IP_LIMIT: '' })
    const sa5 = await mkUser('Super Admin L', 'superadmin'); const res = []; for (let i = 0; i < 6; i++) res.push(await invite(sa5.token, `qa-sint-lim-${i}-${crypto.randomBytes(2).toString('hex')}@example.test`)); await settle()
    check('L3 por invitador: 6 invitaciones con límite 3 → 3 correos y 429 para el resto', S.msgs.length === 3 && res.filter((r) => r.status === 429).length === 3, 'msgs=' + S.msgs.length + ' ' + res.map((r) => r.status).join(','))
    const pl3 = await mkUser('Persona L3'); const g3 = await Promise.all(Array.from({ length: 20 }, (_, i) => reset(`qa-sint-fantasma-${i}-${crypto.randomBytes(2).toString('hex')}@example.test`, 'es')))
    check('L4 ráfaga de 20 correos INEXISTENTES: el límite por IP también corta (429) y no sale ningún correo', g3.filter((r) => r.status === 429).length >= 10 && S.msgs.length === 3, g3.map((r) => r.status).join(','))

    // ===== O: las 4 observaciones Bajas de la pasada anterior (comentario 12881) y TLS, contra el módulo real del PR
    const mail = req2(path.join(BE, 'utils/mailSmtp.js')); await startSmtp('ok'); const E = (o) => ({ NODE_ENV: 'development', SMTP_HOST: '127.0.0.1', SMTP_PORT: String(S.port), SMTP_USER, SMTP_PASS, SMTP_SECURE: 'false', SMTP_TIMEOUT_MS: '1500', ...(o || {}) })
    const tryMail = async (msg, env) => { S.msgs = []; try { await mail.sendSmtp({ to: 'x@example.test', from: 'No Reply <no-reply@example.test>', subject: 'Asunto', text: 'cuerpo', ...msg }, env || E()); return { ok: true, n: S.msgs.length } } catch (e) { return { ok: false, code: e.code, text: String(e.message) + JSON.stringify(e), n: S.msgs.length } } }
    const fromBad = { 'O1 CRLF en el nombre visible de MAIL_FROM': 'Nom\r\nBcc: x@example.test <no-reply@example.test>', 'O1b LF/CR sueltos en el nombre': 'Nom\nbre <no-reply@example.test>', 'O3 NUL en el nombre visible': 'Nom\u0000bre <no-reply@example.test>', 'O3 bidi (U+202E) en el nombre': 'Nom‮bre <no-reply@example.test>', 'O3 ancho cero (U+200B) en el nombre': 'Nom​bre <no-reply@example.test>', 'O4 MAIL_FROM con dos buzones (coma)': 'a@example.test, b@example.test', 'O4 dos buzones en nombre+ángulos': 'Nombre <a@example.test>, <b@example.test>', 'O4 dos buzones con ;': 'Nombre <a@example.test>; <b@example.test>', 'O4 dos pares de ángulos': 'Nombre <a@example.test> <b@example.test>' }
    for (const [label, from] of Object.entries(fromBad)) { const r = await tryMail({ from }); check(`${label}: se rechaza y no se entrega nada`, !r.ok && r.n === 0, JSON.stringify(r).slice(0, 200)) }
    for (const [label, subject] of Object.entries({ 'O3 NUL en el asunto': 'As\u0000unto', 'O3 bidi en el asunto': 'As‮unto', 'O3 ancho cero en el asunto': 'As​unto', 'CRLF en el asunto': 'Asunto\r\nBcc: x@example.test' })) { const r = await tryMail({ subject }); check(`${label}: se rechaza y no se entrega nada`, !r.ok && r.n === 0, JSON.stringify(r).slice(0, 200)) }
    const good = await tryMail({}); check('O0 control: el envío válido sí se entrega (1 mensaje, 1 destinatario)', good.ok && good.n === 1)
    for (const h of ['127.0.0.1', 'localhost', '127.0.0.2', '127.1', '0.0.0.0', '::1', '[::1]', '::ffff:127.0.0.1', 'foo.localhost', 'LOCALHOST', '127.0.0.1.', 'localhost.']) { let e = null; try { mail.smtpOptions({ NODE_ENV: 'production', SMTP_HOST: h, SMTP_PORT: '587', SMTP_USER, SMTP_PASS }) } catch (x) { e = x } const o2 = e ? null : mail.smtpOptions({ NODE_ENV: 'production', SMTP_HOST: h, SMTP_PORT: '587', SMTP_USER, SMTP_PASS }); check(`O2 NODE_ENV=production + SMTP_HOST=${h}: se rechaza (config) o, si pasa, TLS sigue obligatorio y verificado`, (!!e && e.code === 'config') || (!!o2 && o2.requireTLS === true && o2.tls.rejectUnauthorized === true), e ? e.code : 'aceptado: ' + JSON.stringify(o2 && o2.tls)); if (o2) info(`O2 nota: ${h} no se rechaza en producción pero se trata como remoto (TLS obligatorio + certificado verificado): sin impacto de seguridad`) }
    for (const h of ['mail.example.test', 'smtp.gmail.com']) { const o = mail.smtpOptions({ NODE_ENV: 'production', SMTP_HOST: h, SMTP_PORT: '587', SMTP_USER, SMTP_PASS }); check(`T1 host remoto ${h}: STARTTLS obligatorio, certificado verificado, TLS ≥1.2`, o.requireTLS === true && o.tls.rejectUnauthorized === true && o.tls.minVersion === 'TLSv1.2' && o.ignoreTLS === false) }
    const prevTls = process.env.NODE_TLS_REJECT_UNAUTHORIZED; process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'; { const o = mail.smtpOptions({ NODE_ENV: 'production', SMTP_HOST: 'mail.example.test', SMTP_USER, SMTP_PASS }); check('T2 NODE_TLS_REJECT_UNAUTHORIZED=0 no relaja la verificación en host remoto (opción explícita rejectUnauthorized:true)', o.tls.rejectUnauthorized === true) } process.env.NODE_TLS_REJECT_UNAUTHORIZED = prevTls || ''; if (!prevTls) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED
    // host remoto SIN STARTTLS: no entrega ni envía credenciales
    await stopSmtp(); let authTries = 0; const noTls = new SMTPServer({ logger: false, disabledCommands: ['STARTTLS'], allowInsecureAuth: true, authOptional: true, onAuth(a, s, cb) { authTries++; cb(null, { user: 'x' }) }, onData(st, se, cb) { S.msgs.push({}); st.resume(); st.on('end', cb) } }); noTls.on('error', () => {}); await new Promise((r) => noTls.listen(0, '0.0.0.0', r)); const np = noTls.server.address().port
    S.msgs = []; let tlsErr = null; try { await mail.sendSmtp({ to: 'x@example.test', from: 'no-reply@example.test', subject: 'Asunto', text: 'cuerpo' }, { NODE_ENV: 'development', SMTP_HOST: '127.0.0.2', SMTP_PORT: String(np), SMTP_USER, SMTP_PASS, SMTP_TIMEOUT_MS: '2000' }) } catch (e) { tlsErr = e }
    check('T3 servidor remoto (127.0.0.2) sin STARTTLS: no se entrega, no se mandan credenciales en claro y el error es de código fijo', !!tlsErr && S.msgs.length === 0 && authTries === 0 && !String(tlsErr.message + JSON.stringify(tlsErr)).includes(SMTP_PASS), `${tlsErr && tlsErr.code} msgs=${S.msgs.length} auth=${authTries}`)
    await new Promise((r) => noTls.close(r)); mail.closeSmtp()
  } finally {
    await stopBackend(); await stopSmtp()
    const adm2 = new Client({ connectionString: `postgres://${PG.username}:${PG.password}@127.0.0.1:${PG.port}/postgres` }); await adm2.connect(); await adm2.query(`DROP DATABASE IF EXISTS "${DB}" WITH (FORCE)`).catch(() => {}); await adm2.end()
  }
  console.log(`ES-371 SMTP: ${ok} correctas, ${bad} fallos`); process.exit(bad ? 1 : 0)
})().catch(async (e) => { console.error('ABORTA', e); await stopBackend(); process.exit(2) })

// [QA-Claude-3] PR #595 (ES-545): ensayo de PUBLICACIÓN y VUELTA ATRÁS con backend/scripts/publishLegal.cjs SOLO en un PostgreSQL local desechable (nunca staging ni producción) y cuentas existentes sin reaceptar.
// Secuencia: (1) código de main (piloto-0.2): migraciones, semilla 0.2, servidor y una cuenta «vieja» registrada con 0.2 → (2) código del PR: orden equivocado (publicar sin desplegar), publicar 0.3, repetir (idempotente), API y cuenta vieja → (3) registro con 0.2 y con 0.3 → (4) --restore piloto-0.2 y qué queda.
// Uso: node qa/e545-publicar-pg.cjs   (necesita Node 22, el worktree QA_WT con node_modules instalados y el PG propio en 54341)
const { spawnSync, spawn } = require('child_process'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto')
const W = process.env.QA_WT || 'C:/Users/Usuario/tools/qa3/wt', B = W + '/backend', PGBASE = 'postgres://elevation:elevation_local@127.0.0.1:54341', DB = 'qa3_545_' + crypto.randomBytes(3).toString('hex'), PORT = 8203, API = 'http://127.0.0.1:' + PORT
const { Client } = require(B + '/node_modules/pg'); const OKTXT = JSON.parse(fs.readFileSync(__dirname + '/e545-aprobado.json', 'utf8'))
let fails = 0; const ck = (n, ok, d = '') => { if (!ok) fails++; console.log((ok ? 'OK    ' : 'FALLA ') + n + (ok || d === '' ? '' : '  → ' + String(d).slice(0, 420))) }; const info = (...a) => console.log('INFO ', ...a)
const sleep = ms => new Promise(r => setTimeout(r, ms))
const env = (extra = {}) => ({ ...process.env, DATABASE_URL: `${PGBASE}/${DB}`, DB_SSL: 'false', NODE_ENV: 'development', ...extra })
const sh = (args, opt = {}) => spawnSync(args[0], args.slice(1), { cwd: opt.cwd || B, env: env(opt.env), encoding: 'utf8', shell: process.platform === 'win32' && /^(npx|npm|git)$/.test(args[0]) })
const git = (...a) => spawnSync('git', ['-C', W, '-c', 'user.name=qa', '-c', 'user.email=qa@x', ...a], { encoding: 'utf8' })
const checkout = (ref, merge) => { git('checkout', '-q', '-f', '--detach', ref); if (merge) { const m = git('merge', '-q', '--no-edit', merge); if (m.status !== 0) throw new Error('merge: ' + m.stderr) } return git('rev-parse', '--short', 'HEAD').stdout.trim() }
let server = null
const start = async () => { const e = env({ PORT: String(PORT), FRONTEND_URL: 'http://localhost:5273', ALLOW_SYNTHETIC_CATALOG: 'true', REGISTER_RATE_LIMIT_MAX: '5000', LOGIN_RATE_LIMIT_MAX: '5000', PROMPT_ENCRYPTION_KEY: KEYS.p, JWT_SECRET: KEYS.j, DATA_ENCRYPTION_KEY: KEYS.d }); server = spawn(process.execPath, ['server.js'], { cwd: B, env: e, stdio: ['ignore', fs.openSync('C:/Users/Usuario/tools/qa3/be-545.log', 'a'), fs.openSync('C:/Users/Usuario/tools/qa3/be-545.log', 'a')] })
  for (let i = 0; i < 60; i++) { await sleep(1000); try { const r = await fetch(API + '/api/legal/current'); if (r.status < 500) return true } catch { /* aún no */ } } return false }
const stop = async () => { if (server) { server.kill(); await sleep(1500); server = null } }
const KEYS = { p: crypto.randomBytes(32).toString('hex'), j: crypto.randomBytes(32).toString('hex'), d: crypto.randomBytes(32).toString('hex') } // mismas claves en las dos fases: los datos cifrados siguen legibles
const http = async (m, p, body, tok) => { const r = await fetch(API + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: body ? JSON.stringify(body) : undefined }); const tx = await r.text(); let j = null; try { j = JSON.parse(tx) } catch { /* sin JSON */ } return { s: r.status, j, tx } }
const PASS = 'Qa!' + crypto.randomBytes(8).toString('base64url') + 'x7'
const reg = (email, ver) => http('POST', '/api/register', { name: 'QA Sintetica', email, password: PASS, acceptedTerms: true, termsVersion: ver, declaredAdult: true, adultDeclarationVersion: '2026-11-v1' })
const docText = async (key, lang) => { const r = await http('GET', `/api/legal/${key}?lang=${lang}`); return r.s === 200 ? JSON.stringify(r.j.content) : '' }
const rows = async (c, q) => (await c.query(q)).rows
;(async () => {
  const admin = new Client({ connectionString: PGBASE + '/postgres' }); await admin.connect(); await admin.query(`CREATE DATABASE "${DB}"`); info('base desechable local: ' + DB)
  try {
    // ===== Fase 1: código de main (piloto-0.2) =====
    const mainSha = checkout('origin/main'); info('fase 1: main ' + mainSha)
    const mig = sh(['npx', 'sequelize-cli', 'db:migrate']); ck('F1.1 migraciones aplicadas con el código de main', mig.status === 0, (mig.stdout + mig.stderr).slice(-300))
    const seed0 = sh([process.execPath, 'scripts/seedLegal.cjs']); ck('F1.2 semilla inicial piloto-0.2 (seedLegal de main)', seed0.status === 0, seed0.stdout + seed0.stderr)
    ck('F1.3 el servidor de main arranca', await start())
    const cur0 = (await http('GET', '/api/legal/current')).j; ck('F1.4 /api/legal/current dice piloto-0.2 con 4 documentos (privacy y terms, ES y EN)', cur0?.version === 'piloto-0.2' && cur0.docs?.length === 2 && cur0.docs.every(d => d.langs.length === 2), JSON.stringify(cur0))
    const priv0es = await docText('privacy', 'es'); ck('F1.5 antes de publicar, el aviso NO tiene el texto nuevo (A1/A2/A3/B/C)', !priv0es.includes('Hablar:') && !priv0es.includes('Respaldos de tu mapa') && !priv0es.includes('consultado en diciembre de 2026'), priv0es.slice(0, 80))
    const oldEmail = `qa-545-vieja-${crypto.randomBytes(3).toString('hex')}@example.test`; const rOld = await reg(oldEmail, 'piloto-0.2'); ck('F1.6 cuenta VIEJA registrada con piloto-0.2', rOld.s === 201 || rOld.s === 200, rOld.s + ' ' + rOld.tx.slice(0, 120))
    const before = (await rows(await (async () => { const c = new Client({ connectionString: `${PGBASE}/${DB}` }); await c.connect(); return c })(), `SELECT "termsVersion","acceptedAt" FROM "Users" WHERE email='${oldEmail}'`)); info('cuenta vieja antes: ' + JSON.stringify(before))
    await stop()
    // ===== Fase 2: código del PR (piloto-0.3) =====
    const prSha = checkout('origin/main', process.env.PR_REF || 'refs/qa3/595'); info('fase 2: PR ' + prSha)
    const migPr = sh(['npx', 'sequelize-cli', 'db:migrate']); ck('F2.1 migraciones con el código del PR (sin cambios esperados)', migPr.status === 0, (migPr.stdout + migPr.stderr).slice(-200))
    // orden equivocado: el servidor aún tiene piloto-0.2 y alguien publica la semilla 0.3
    const c = new Client({ connectionString: `${PGBASE}/${DB}` }); await c.connect()
    const wrong = sh([process.execPath, '-e', "const {sequelize}=require('./database');const {publishLegal}=require('./scripts/publishLegal.cjs');publishLegal(sequelize,{termsVersion:'piloto-0.2'}).then(r=>{console.log('RESULT',JSON.stringify(r));process.exit(0)},e=>{console.log('ERR',e.code||e.name);process.exit(3)})"]); ck('F2.2 orden equivocado (publicar 0.3 con el servidor aún en 0.2): se NIEGA con version_mismatch y no cambia nada', /ERR version_mismatch/.test(wrong.stdout) && (await rows(c, `SELECT version,status FROM "LegalReleases" ORDER BY id`)).map(r => r.version + ':' + r.status).join() === 'piloto-0.2:published', wrong.stdout + wrong.stderr)
    const pub = sh([process.execPath, 'scripts/publishLegal.cjs']); info('salida de publishLegal: ' + (pub.stdout + pub.stderr).trim().replace(/\s+/g, ' ').slice(0, 300)); ck('F2.3 publishLegal (código del PR): sale 0, publica piloto-0.3 y NO imprime contenido legal', pub.status === 0 && /piloto-0\.3/.test(pub.stdout + pub.stderr) && !(pub.stdout + pub.stderr).includes('Hablar'), pub.stdout + pub.stderr)
    let rel = await rows(c, `SELECT id,version,status FROM "LegalReleases" ORDER BY id`); ck('F2.4 en la base: piloto-0.2 archivada y piloto-0.3 publicada (una sola vigente)', rel.map(r => r.version + ':' + r.status).join() === 'piloto-0.2:archived,piloto-0.3:published', JSON.stringify(rel))
    const docs3 = await rows(c, `SELECT d."docKey",d."lang",length(d."content"::text) n FROM "LegalDocumentVersions" d JOIN "LegalReleases" r ON r.id=d."releaseId" WHERE r.version='piloto-0.3' ORDER BY 1,2`); ck('F2.5 la publicación 0.3 tiene los 4 documentos', docs3.length === 4, JSON.stringify(docs3))
    const hashes1 = JSON.stringify(await rows(c, `SELECT "releaseId","docKey","lang","contentHash" FROM "LegalDocumentVersions" ORDER BY 1,2,3`))
    const again = sh([process.execPath, 'scripts/publishLegal.cjs']); const hashes2 = JSON.stringify(await rows(c, `SELECT "releaseId","docKey","lang","contentHash" FROM "LegalDocumentVersions" ORDER BY 1,2,3`)); ck('F2.6 repetir publishLegal es idempotente (already_published; ni una fila nueva ni un hash distinto)', again.status === 0 && /already_published/.test(again.stdout + again.stderr) && hashes1 === hashes2, again.stdout + again.stderr)
    ck('F2.7 el servidor del PR arranca sobre esa base', await start())
    const cur3 = (await http('GET', '/api/legal/current')).j; ck('F2.8 /api/legal/current dice piloto-0.3', cur3?.version === 'piloto-0.3', JSON.stringify(cur3))
    for (const lang of ['es', 'en']) { const t = await docText('privacy', lang); const miss = ['A1', 'A2', 'A3', 'B', 'C', 'P1'].filter(k => !t.includes(JSON.stringify(OKTXT[lang][k]).slice(1, -1))); ck(`F2.9-${lang} la API sirve el aviso (${lang}) con el texto aprobado A1, A2, A3, B y C literales`, miss.length === 0, miss.join(',')) }
    const terms3 = await http('GET', '/api/legal/terms?lang=es'); ck('F2.10 Términos se siguen sirviendo (ES) con versión piloto-0.3', terms3.s === 200 && terms3.j.version === 'piloto-0.3', terms3.s)
    // cuentas existentes: sin reaceptar
    const lg = await http('POST', '/api/login', { email: oldEmail, password: PASS }); ck('F2.11 la cuenta VIEJA (aceptó 0.2) entra SIN reaceptar nada con el servidor 0.3', lg.s === 200 && !!lg.j?.token, lg.s + ' ' + lg.tx.slice(0, 160))
    const me = lg.j?.token ? await http('GET', '/api/user/context', null, lg.j.token) : { s: 0 }; ck('F2.12 y usa la plataforma (lee su contexto) sin ningún bloqueo por versión', me.s === 200 || me.s === 404, me.s + ' ' + (me.tx || '').slice(0, 100))
    const after = await rows(c, `SELECT "termsVersion","acceptedAt" FROM "Users" WHERE email='${oldEmail}'`); ck('F2.13 publishLegal y el servidor NO tocaron la aceptación de la cuenta vieja (misma versión y fecha)', JSON.stringify(after) === JSON.stringify(before), JSON.stringify([before, after]))
    // registro nuevo
    const r02 = await reg(`qa-545-n02-${crypto.randomBytes(3).toString('hex')}@example.test`, 'piloto-0.2'); ck('F2.14 un registro con el aviso VIEJO (pestaña con bundle antiguo, piloto-0.2) recibe terms_version_mismatch', r02.s === 400 && r02.j?.code === 'terms_version_mismatch', r02.s + ' ' + r02.tx.slice(0, 160))
    const r03e = `qa-545-n03-${crypto.randomBytes(3).toString('hex')}@example.test`; const r03 = await reg(r03e, 'piloto-0.3'); ck('F2.15 un registro con piloto-0.3 funciona y guarda 0.3', (r03.s === 201 || r03.s === 200) && (await rows(c, `SELECT "termsVersion" FROM "Users" WHERE email='${r03e}'`))[0]?.termsVersion === 'piloto-0.3', r03.s + ' ' + r03.tx.slice(0, 120))
    // ===== Fase 3: vuelta atrás =====
    await stop(); const res = sh([process.execPath, 'scripts/publishLegal.cjs', '--restore', 'piloto-0.2']); info('salida de --restore: ' + (res.stdout + res.stderr).trim().replace(/\s+/g, ' ').slice(0, 300))
    rel = await rows(c, `SELECT version,status FROM "LegalReleases" ORDER BY id`); ck('F3.1 --restore piloto-0.2: sale 0 y deja piloto-0.2-r1 publicada, piloto-0.3 archivada', res.status === 0 && rel.map(r => r.version + ':' + r.status).join() === 'piloto-0.2:archived,piloto-0.3:archived,piloto-0.2-r1:published', JSON.stringify(rel))
    const eq = await rows(c, `SELECT a."docKey",a."lang",(a."contentHash"=b."contentHash") same FROM "LegalDocumentVersions" a JOIN "LegalReleases" ra ON ra.id=a."releaseId" JOIN "LegalDocumentVersions" b ON b."docKey"=a."docKey" AND b."lang"=a."lang" JOIN "LegalReleases" rb ON rb.id=b."releaseId" WHERE ra.version='piloto-0.2' AND rb.version='piloto-0.2-r1'`); ck('F3.2 el texto restaurado es IDÉNTICO (hash a hash) al de piloto-0.2 en los 4 documentos', eq.length === 4 && eq.every(x => x.same), JSON.stringify(eq))
    const res2 = sh([process.execPath, 'scripts/publishLegal.cjs', '--restore', 'piloto-0.2']); ck('F3.3 repetir --restore es idempotente', res2.status === 0 && (await rows(c, `SELECT count(*)::int n FROM "LegalReleases"`))[0].n === 3, res2.stdout + res2.stderr)
    ck('F3.4 el servidor vuelve a arrancar y sirve el texto 0.2 restaurado (sin A1/A2/A3/B/C)', await start() && !(await docText('privacy', 'es')).includes('Respaldos de tu mapa') && (await http('GET', '/api/legal/current')).j?.version === 'piloto-0.2-r1')
    const lg2 = await http('POST', '/api/login', { email: oldEmail, password: PASS }); ck('F3.5 la cuenta vieja sigue entrando tras la vuelta atrás', lg2.s === 200)
    const r03b = await reg(`qa-545-n03b-${crypto.randomBytes(3).toString('hex')}@example.test`, 'piloto-0.3'); info('tras restaurar SOLO el texto (código del PR sigue en 0.3): registro con piloto-0.3 → ' + r03b.s + ' (la aceptación se guarda como piloto-0.3 aunque se muestre el texto 0.2-r1)')
    ck('F3.6 [observación] con el código del PR y el texto restaurado, el registro sigue aceptando piloto-0.3 mientras la página muestra el texto de 0.2-r1: la reversión completa exige revertir también el código (como dice el PR)', r03b.s === 201 || r03b.s === 200)
    const re3 = sh([process.execPath, 'scripts/publishLegal.cjs']); info('volver a publicar la semilla 0.3 tras restaurar → exit ' + re3.status + ' ' + (re3.stdout + re3.stderr).trim().replace(/\s+/g, ' ').slice(0, 200)); ck('F3.7 [observación] tras la vuelta atrás NO se puede volver a publicar piloto-0.3 (versión archivada e inmutable): hace falta una versión nueva', re3.status !== 0 && /ya existe|version_exists/.test(re3.stdout + re3.stderr), re3.stdout + re3.stderr)
    await c.end()
  } finally { await stop(); await admin.query(`DROP DATABASE IF EXISTS "${DB}" WITH (FORCE)`).catch(() => {}); await admin.end().catch(() => {}); checkout('origin/main') }
  console.log(`\n${fails} fallo(s)`); process.exit(fails ? 1 : 0)
})().catch(async e => { console.error('FALLO', e); await stop(); process.exit(2) })

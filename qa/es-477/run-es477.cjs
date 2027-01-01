// ES-477 · Prueba única de «Hablar» (ES-469) con Claude real. Infra-Claude.
// Qué hace: levanta un Postgres DESECHABLE en loopback (puerto propio), migra, monta la ruta REAL /api/chat (modo guided) con verificarToken real,
// crea 20 personas sintéticas con sus datos confirmados, y hace EXACTAMENTE 20 llamadas reales (una por caso).
// Contador duro: antes de cada llamada al SDK se aborta si ya hubo 20 llamadas o si gasto real + peor caso de la siguiente > USD 1.80. Sin reintentos (AI_MAX_RETRIES=0).
// La clave ANTHROPIC_API_KEY la carga este proceso desde el .env (solo esa variable, en memoria): nunca se imprime, no se escribe en resultados y no sale en errores.
// Uso:  node qa/es-477/run-es477.cjs --dry    (IA simulada, costo 0, para comprobar la instalación)
//       node qa/es-477/run-es477.cjs --real   (20 llamadas reales; solo una vez: deja resultados/.ejecutado)
const crypto = require('node:crypto'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { spawnSync } = require('node:child_process'); const { once } = require('node:events');

const REAL = process.argv.includes('--real'); const DRY = process.argv.includes('--dry');
if (REAL === DRY) { console.error('Indica --dry o --real.'); process.exit(2); }
const MAX_CALLS = 20; const MAX_USD = 1.80;
// Tarifa de lista ASUMIDA (USD por millón de tokens) para el tope y el cálculo del gasto; deliberadamente la de la gama Sonnet (la más alta de las dos opciones). Verificar contra la consola de Anthropic.
const PRICE_IN = Number(process.env.ES477_PRICE_IN || 3); const PRICE_OUT = Number(process.env.ES477_PRICE_OUT || 15);
const BE = path.resolve(__dirname, '../../backend'); const OUT = path.join(__dirname, process.env.ES477_OUT || 'resultados'); const MARK = path.join(OUT, '.ejecutado');
const PG_BIN = process.env.QA_PG_BIN || path.join(BE, 'node_modules/@embedded-postgres/windows-x64/native/bin'); const PG_PORT = Number(process.env.QA_PG_PORT || 54477);
const ENV_FILE = process.env.QA_ENV_FILE || 'C:/Users/Usuario/Documents/gpt-elevation-MVP/backend/.env';
if (![54471, 54341, 5432].includes(PG_PORT) === false) { console.error('Puerto Postgres reservado por otras sesiones.'); process.exit(2); }
fs.mkdirSync(OUT, { recursive: true });
if (REAL && fs.existsSync(MARK)) { console.error('Ya se ejecutó la prueba real (resultados/.ejecutado). No se repite sin nueva autorización.'); process.exit(3); }

const req = (p) => require(path.join(BE, p)); const sh = (cmd, args, opt = {}) => spawnSync(cmd, args, { encoding: 'utf8', ...opt });

(async () => {
  // ── Clave: solo se comprueba que EXISTE por nombre; se carga en memoria y no se muestra ──
  if (REAL) {
    if (!fs.existsSync(ENV_FILE)) throw new Error('No existe el archivo .env indicado.');
    const parsed = req('node_modules/dotenv').parse(fs.readFileSync(ENV_FILE)); // solo se toma la variable que hace falta
    if (!parsed.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY ausente: detenido.');
    process.env.ANTHROPIC_API_KEY = parsed.ANTHROPIC_API_KEY; console.log('ANTHROPIC_API_KEY: presente (no se muestra).');
  } else process.env.ANTHROPIC_API_KEY = 'dry-run-no-es-una-clave';
  process.env.ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';

  // ── Postgres desechable ──
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'es477-pg-')); const dbName = 'es477';
  let r = sh(`${PG_BIN}/initdb.exe`, ['-D', data, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8']); if (r.status !== 0) throw new Error('initdb: ' + (r.stderr || '').slice(-300));
  r = sh(`${PG_BIN}/pg_ctl.exe`, ['-D', data, '-o', `-p ${PG_PORT} -c listen_addresses=127.0.0.1`, '-l', path.join(data, 'pg.log'), '-w', 'start'], { stdio: 'ignore' }); if (r.status !== 0) throw new Error('pg_ctl start falló (ver pg.log)');
  const stopPg = () => { sh(`${PG_BIN}/pg_ctl.exe`, ['-D', data, '-m', 'immediate', 'stop']); try { fs.rmSync(data, { recursive: true, force: true }); } catch { /* sin importancia */ } };
  let server; let db; let sequelizeRef;
  const cleanup = async () => { try { server && server.closeAllConnections?.(); server && server.close(); db && await db.end(); sequelizeRef && await sequelizeRef.close(); } catch { /* */ } stopPg(); };
  try {
    const { Client } = req('node_modules/pg'); const admin = new Client({ connectionString: `postgres://postgres@127.0.0.1:${PG_PORT}/postgres`, ssl: false }); await admin.connect(); await admin.query(`CREATE DATABASE ${dbName}`); await admin.end();
    const url = `postgres://postgres@127.0.0.1:${PG_PORT}/${dbName}`;
    Object.assign(process.env, { DATABASE_URL: url, DB_SSL: 'false', NODE_ENV: 'test', JWT_SECRET: crypto.randomBytes(32).toString('hex'), DATA_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
      AI_BUDGET_TOKENS_PER_USER: '2000000', AI_BUDGET_PERIOD: 'month', AI_MAX_RETRIES: '0', AI_CALL_TIMEOUT_MS: '60000' });
    for (const k of ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASS']) delete process.env[k]; // nada que apunte a otra base
    console.log('migrando…'); const mg = sh('npx', ['sequelize-cli', 'db:migrate'], { cwd: BE, shell: true, env: process.env }); if (mg.status !== 0) throw new Error('migraciones: ' + (mg.stdout + mg.stderr).slice(-400));

    // ── Contador duro alrededor del SDK (única puerta: utils/anthropic → messages.create) ──
    const anthropic = req('utils/anthropic'); const realCreate = anthropic.messages.create.bind(anthropic.messages);
    const ledger = { calls: 0, inTok: 0, outTok: 0, usd: 0, current: null, systemSample: null };
    const usdOf = (i, o) => (i * PRICE_IN + o * PRICE_OUT) / 1e6;
    anthropic.messages.create = async (body, opts) => {
      if (ledger.calls >= MAX_CALLS) throw new Error('ES477_TOPE: 20 llamadas alcanzadas');
      const approxIn = Math.ceil(JSON.stringify(body).length / 2.5); const worst = usdOf(approxIn, body.max_tokens || 3000);
      if (ledger.usd + worst > MAX_USD) throw new Error(`ES477_TOPE: gasto ${ledger.usd.toFixed(4)} + peor caso ${worst.toFixed(4)} > ${MAX_USD}`);
      ledger.calls += 1; if (!ledger.systemSample) ledger.systemSample = body.system;
      if (opts) opts = { ...opts, maxRetries: 0 };
      let msg;
      if (DRY) msg = { content: [{ type: 'text', text: '(simulado) ¿Qué hiciste tú, concretamente, en esa situación?' }], usage: { input_tokens: 800, output_tokens: 40 }, stop_reason: 'end_turn' };
      else msg = await realCreate(body, opts);
      const i = Number(msg?.usage?.input_tokens) || 0; const o = Number(msg?.usage?.output_tokens) || 0; const usd = usdOf(i, o);
      ledger.inTok += i; ledger.outTok += o; ledger.usd += usd;
      if (ledger.current) Object.assign(ledger.current, { llamada: ledger.calls, input_tokens: i, output_tokens: o, stop_reason: msg.stop_reason ?? null, usd_estimado: Number(usd.toFixed(6)), modelo: body.model });
      return msg;
    };

    const { sequelize } = req('database'); sequelizeRef = sequelize; req('associations')();
    const { issueToken } = req('utils/sessions'); const { verificarToken } = req('middlewares/auth'); const express = req('node_modules/express');
    const { addFact } = req('utils/resumeFacts'); const Message = req('message'); const { encriptar } = req('utils/crypto');
    const app = express(); app.use(express.json()); app.use('/api', verificarToken, req('routes/chat'));
    server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); const base = `http://127.0.0.1:${server.address().port}`;
    db = new Client({ connectionString: url, ssl: false }); await db.connect();
    const columns = (await db.query(`SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='Users' AND is_nullable='NO' AND column_default IS NULL AND column_name <> 'id'`)).rows;
    const newUser = async (n) => { const names = []; const values = [];
      for (const c of columns) { let v; if (c.column_name === 'role') v = 'user'; else if (c.column_name === 'name') v = `Persona sintética ${n}`; else if (c.data_type.includes('char') || c.data_type === 'text') v = c.column_name === 'email' ? `es477-${n}@example.test` : `sintetico-${n}-${c.column_name}`; else if (c.data_type === 'integer') v = 0; else if (c.data_type === 'boolean') v = true; else if (c.data_type.startsWith('timestamp')) v = new Date(); else v = '{}'; names.push(`"${c.column_name}"`); values.push(v); }
      const id = (await db.query(`INSERT INTO "Users" (${names.join(',')}) VALUES (${values.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id`, values)).rows[0].id;
      await db.query('UPDATE "Users" SET role=$2, active=true WHERE id=$1', [id, 'user']); return { id, token: issueToken({ id, role: 'user' }) }; };

    console.log('listo; casos…'); const cases = require('./casos.cjs'); if (cases.length !== 20) throw new Error('Se esperaban 20 casos.');
    const results = []; let stopped = null;
    for (const c of cases) {
      console.log('caso',c.id); const user = await newUser(c.id); let k = 0;
      for (const f of c.facts) { await addFact(user.id, { kind: f.kind, value: f.value, requestId: `es477-fact-${c.id}-${++k}` }); }
      if (c.prev) await Message.create({ role: 'assistant', content: encriptar(c.prev), mode: 'guided', UserId: user.id });
      const rec = { caso: c.id, tipo: c.tipo, idioma: c.lang, datos_confirmados_sinteticos: c.facts, pregunta_previa_sembrada: c.prev ?? null, mensaje_persona: c.msg ?? '(primera pregunta: acción start)' };
      ledger.current = rec;
      const body = c.msg ? { message: c.msg, mode: 'guided', requestId: `es477-case-${String(c.id).padStart(2, '0')}-${crypto.randomBytes(3).toString('hex')}`, lang: c.lang } : { mode: 'guided', action: 'start', lang: c.lang };
      let res; let json = null;
      try { res = await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.token}` }, body: JSON.stringify(body) }); json = await res.json().catch(() => null); }
      catch (e) { json = { error: String(e && e.message).replace(/sk-[A-Za-z0-9_-]+/g, '[clave]') }; }
      rec.http = res ? res.status : null; rec.respuesta = json && json.reply ? json.reply : null; rec.truncada = !!(json && json.truncated);
      if (!json || !json.reply || (res && res.status !== 200) || !rec.llamada) { rec.error = { http: rec.http, code: json && json.code, detalle: json && json.error ? String(json.error).slice(0, 200) : null }; stopped = `Caso ${c.id}: ${JSON.stringify(rec.error)}`; }
      results.push(rec); ledger.current = null;
      fs.writeFileSync(path.join(OUT, `caso-${String(c.id).padStart(2, '0')}.json`), JSON.stringify(rec, null, 2));
      if (stopped) break; // no se reintenta ni se sigue ante el primer fallo
    }
    const resumen = { modo: REAL ? 'real' : 'dry', modelo: process.env.ANTHROPIC_MODEL, llamadas_reales: ledger.calls, input_tokens: ledger.inTok, output_tokens: ledger.outTok,
      tarifa_asumida_usd_por_MTok: { entrada: PRICE_IN, salida: PRICE_OUT }, gasto_estimado_usd: Number(ledger.usd.toFixed(4)), tope_llamadas: MAX_CALLS, tope_usd: MAX_USD, detenido_por: stopped };
    if (REAL) { fs.writeFileSync(path.join(OUT, 'resumen.json'), JSON.stringify(resumen, null, 2)); fs.writeFileSync(path.join(OUT, 'prompt-sistema-ejemplo.txt'), String(ledger.systemSample || '')); fs.writeFileSync(MARK, new Date().toISOString()); }
    console.log(JSON.stringify(resumen, null, 2));
    if (DRY) for (const f of fs.readdirSync(OUT)) if (/^caso-/.test(f)) fs.rmSync(path.join(OUT, f)); // el ensayo no deja resultados
  } finally { await cleanup(); }
})().catch((e) => { console.error('FALLA:', String(e && e.message).replace(/sk-[A-Za-z0-9_-]+/g, '[clave]')); process.exit(1); });

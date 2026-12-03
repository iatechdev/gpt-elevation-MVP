// ES-414: TLS REAL contra un PostgreSQL REAL (embebido, local, desechable) con certificados generados para la prueba con openssl. Nada de staging ni de producción; sin datos de personas.
// Se ejecuta el código REAL en procesos aparte: database.js (API y worker), sequelize-cli, migrate-deploy, adopt-existing-schema, check-rls y purgePersonalData.
// Casos: sin DB_SSL_CA = como siempre; CA correcta conecta (cifrado y validado); CA equivocada, nombre distinto, servidor sin TLS o sslmode en la URL no apagan la validación; ningún mensaje trae la URL ni la contraseña.
//   npm run test:db-tls:pg   (necesita `openssl` en el PATH)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { randomBytes, randomUUID } = require('node:crypto');
const { pathToFileURL } = require('node:url');

const backend = path.resolve(__dirname, '../..');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'es414-'));
const password = `Clave-ES414-${randomBytes(12).toString('hex')}`;
const file = (name) => path.join(root, name);
const NL = String.fromCharCode(10);
const ESCAPED_NL = String.fromCharCode(92) + 'n';

function openssl(args) {
  const r = spawnSync(process.env.OPENSSL || 'openssl', args, { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, `openssl ${args[0]}: ${r.error?.message || r.stderr}`);
}
function makeCa(name) {
  openssl(['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${name}.key`, '-out', `${name}.crt`, '-days', '2', '-subj', `/CN=ES414 ${name}`, '-addext', 'keyUsage=critical,keyCertSign,cRLSign']);
  return fs.readFileSync(file(`${name}.crt`), 'utf8');
}
function makeServerCert(name, ca, san) {
  fs.writeFileSync(file(`${name}.ext`), [`subjectAltName=${san}`, 'basicConstraints=CA:FALSE', 'keyUsage=critical,digitalSignature,keyEncipherment', 'extendedKeyUsage=serverAuth', ''].join(NL));
  openssl(['req', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${name}.key`, '-out', `${name}.csr`, '-subj', `/CN=${name}`]);
  openssl(['x509', '-req', '-in', `${name}.csr`, '-CA', `${ca}.crt`, '-CAkey', `${ca}.key`, '-CAcreateserial', '-out', `${name}.crt`, '-days', '2', '-extfile', `${name}.ext`]);
}
const freePort = () => new Promise((resolve) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });

let pg = null;
let port;
// Un servidor por certificado: se vuelve a crear con la configuración TLS que toque (cert = null -> sin TLS).
async function serve(cert) {
  if (pg) { await pg.stop(); pg = null; }
  port = await freePort(); // puerto nuevo en cada servidor: el anterior puede tardar en soltarlo
  const { default: EmbeddedPostgres } = await import(pathToFileURL(require.resolve('embedded-postgres')).href);
  const dir = file(`data-${cert || 'plano'}`);
  const instance = new EmbeddedPostgres({ databaseDir: dir, user: 'es414', password, port, persistent: true, onLog: () => {}, onError: () => {} }); // persistent: en Windows, borrar la carpeta al parar falla con EBUSY y abortaba los casos siguientes; se borra todo al final
  await instance.initialise();
  if (cert) {
    for (const ext of ['crt', 'key']) { fs.copyFileSync(file(`${cert}.${ext}`), path.join(dir, `server.${ext}`)); fs.chmodSync(path.join(dir, `server.${ext}`), 0o600); }
    fs.appendFileSync(path.join(dir, 'postgresql.conf'), [``, 'ssl = on', "ssl_cert_file = 'server.crt'", "ssl_key_file = 'server.key'", ''].join(NL));
  }
  await instance.start().catch((error) => { throw new Error(`el PostgreSQL de prueba (${cert || 'sin TLS'}) no arrancó: ${error?.message || 'sin detalle'}`); });
  pg = instance;
}

const url = (host = 'localhost', query = '') => `postgres://es414:${password}@${host}:${port}/postgres${query}`;
const CLEAN = ['DB_SSL', 'DB_SSL_CA', 'DATABASE_URL', 'DB_HOST', 'DB_USER', 'DB_PASS', 'DB_NAME', 'DB_PORT', 'PGSSLMODE', 'NODE_TLS_REJECT_UNAUTHORIZED'];
function run(args, vars) {
  const env = { ...process.env, NODE_ENV: 'test', DOTENV_CONFIG_QUIET: 'true' };
  for (const name of CLEAN) delete env[name];
  const r = spawnSync(process.execPath, args, { cwd: backend, encoding: 'utf8', timeout: 90000, env: { ...env, ...vars } });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  assert.ok(!out.includes(password), 'ningún mensaje contiene la contraseña');
  assert.ok(!/postgres(ql)?:[/][/][^ '"]*@/.test(out), 'ningún mensaje contiene la URL de conexión');
  return { status: r.status, out };
}
// database.js (API y worker): conecta y dice si ESTA conexión va cifrada.
const probe = [
  "const { sequelize } = require('./database');",
  "sequelize.query('SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()', { type: 'SELECT' })",
  "  .then((r) => { console.log('CONECTADO ssl=' + r[0].ssl); return sequelize.close(); })",
  "  .catch((e) => { console.log('FALLO ' + (e.original?.code || e.parent?.code || e.name) + ' | ' + (e.original?.message || e.message)); process.exitCode = 1; return sequelize.close(); });",
].join(NL);
const viaDatabaseJs = (vars) => run(['-e', probe], vars);
const viaStartupLog = (vars) => run(['-e', "const d = require('./database'); d.connectDB().then(() => d.sequelize.close())"], vars);
const TLS_ERROR = /FALLO (SELF_SIGNED_CERT_IN_CHAIN|UNABLE_TO_VERIFY_LEAF_SIGNATURE|DEPTH_ZERO_SELF_SIGNED_CERT|UNABLE_TO_GET_ISSUER_CERT_LOCALLY|ERR_TLS_CERT_ALTNAME_INVALID|CERT_SIGNATURE_FAILURE)/;
const TLS_TEXT = /self[- ]signed certificate|unable to verify|unable to get (local )?issuer|does not match certificate|certificate signature|SELF_SIGNED|ERR_TLS/i;
const connects = (vars, label) => { const r = viaDatabaseJs(vars); assert.match(r.out, /CONECTADO ssl=true/, `${label}: ${r.out}`); };
const rejects = (vars, label, code = TLS_ERROR) => { const r = viaDatabaseJs(vars); assert.equal(r.status, 1, `${label}: ${r.out}`); assert.match(r.out, code, `${label}: ${r.out}`); assert.doesNotMatch(r.out, /CONECTADO/, label); };

const scripts = {
  'sequelize-cli db:migrate:status': [require.resolve('sequelize-cli/lib/sequelize'), 'db:migrate:status'],
  'migrate-deploy.cjs': ['scripts/migrate-deploy.cjs'],
  'adopt-existing-schema.cjs': ['scripts/adopt-existing-schema.cjs'],
  'check-rls.cjs': ['scripts/check-rls.cjs'],
};

test('ES-414: TLS real contra PostgreSQL real', { timeout: 600000 }, async (t) => {
  const caGood = makeCa('ca-buena');
  const caWrong = makeCa('ca-otra');
  makeServerCert('srv-localhost', 'ca-buena', 'DNS:localhost');
  makeServerCert('srv-otro-nombre', 'ca-buena', 'DNS:otro.es414.test');
  makeServerCert('srv-ip', 'ca-buena', 'IP:127.0.0.1');
  const byParts = (ca) => ({ DB_HOST: 'localhost', DB_PORT: String(port), DB_USER: 'es414', DB_PASS: password, DB_NAME: 'postgres', DB_SSL_CA: ca });
  try {
    await serve('srv-localhost');
    await t.test('sin DB_SSL_CA: como siempre (cifra sin validar): conecta aunque el CA sea desconocido y el nombre no coincida', () => {
      connects({ DATABASE_URL: url() }, 'localhost');
      connects({ DATABASE_URL: url('127.0.0.1') }, 'IP, nombre que no está en el certificado');
      connects({ DATABASE_URL: url(), DB_SSL_CA: '   ' }, 'variable vacía = sin configurar');
    });
    await t.test('CA correcta y nombre correcto: conecta cifrado y validado (PEM, PEM aplanado, varios certificados y DB_HOST)', () => {
      connects({ DATABASE_URL: url(), DB_SSL_CA: caGood }, 'PEM');
      connects({ DATABASE_URL: url(), DB_SSL_CA: caGood.trim().split(NL).join(ESCAPED_NL) }, 'PEM con saltos escritos como texto');
      connects({ DATABASE_URL: url(), DB_SSL_CA: caWrong + NL + caGood }, 'paquete de varios certificados');
      connects(byParts(caGood), 'DB_HOST');
    });
    await t.test('CA equivocada: no conecta; un sslmode en la URL no apaga la validación', () => {
      rejects({ DATABASE_URL: url(), DB_SSL_CA: caWrong }, 'CA equivocada');
      rejects(byParts(caWrong), 'DB_HOST');
      for (const query of ['?sslmode=no-verify', '?sslmode=require&uselibpqcompat=true', '?sslmode=disable', '?ssl=0', '?ssl=false', '?sslmode=prefer', '?application_name=x&sslmode=no-verify']) {
        rejects({ DATABASE_URL: url('localhost', query), DB_SSL_CA: caWrong }, query);
        connects({ DATABASE_URL: url('localhost', query), DB_SSL_CA: caGood }, `${query} con la CA buena sigue cifrado y validado`);
      }
    });
    await t.test('CA correcta pero por un nombre que el certificado no cubre (IP contra un certificado de nombre): no conecta', () => {
      rejects({ DATABASE_URL: url('127.0.0.1'), DB_SSL_CA: caGood }, 'IP contra DNS:localhost', /FALLO ERR_TLS_CERT_ALTNAME_INVALID/);
    });
    await t.test('arranque real (connectDB) con CA equivocada: registra el fallo sin URL ni contraseña', () => {
      const r = viaStartupLog({ DATABASE_URL: url(), DB_SSL_CA: caWrong });
      assert.match(r.out, /Error al conectar/); assert.match(r.out, TLS_TEXT, r.out);
    });
    for (const [name, args] of Object.entries(scripts)) {
      await t.test(`${name}: con la CA buena llega a la base; con la equivocada (y con sslmode=no-verify) no`, () => {
        const good = run(args, { DATABASE_URL: url(), DB_SSL_CA: caGood });
        assert.doesNotMatch(good.out, TLS_TEXT, `${name} con CA buena: ${good.out}`);
        if (name !== 'check-rls.cjs') assert.equal(good.status, 0, `${name} con CA buena: ${good.out}`);
        else assert.match(good.out, /RLS ok|Tablas sin RLS|Privilegios/, good.out);
        for (const query of ['', '?sslmode=no-verify']) {
          const bad = run(args, { DATABASE_URL: url('localhost', query), DB_SSL_CA: caWrong });
          assert.notEqual(bad.status, 0, `${name} con CA equivocada ${query}: ${bad.out}`);
          assert.match(bad.out, TLS_TEXT, `${name} ${query}: ${bad.out}`);
        }
      });
    }
    await t.test('purgePersonalData.js: con la CA equivocada no llega a la base; un CA ilegible lo detiene antes de conectar', () => {
      const secrets = { JWT_SECRET: randomBytes(32).toString('hex'), DATA_ENCRYPTION_KEY: randomBytes(32).toString('hex'), PROMPT_ENCRYPTION_KEY: randomBytes(32).toString('hex'), PROFESSIONAL_ENCRYPTION_KEY: randomBytes(32).toString('hex') };
      const args = ['scripts/purgePersonalData.js', randomUUID(), '--producers-stopped-and-drained'];
      const bad = run(args, { ...secrets, DATABASE_URL: url('localhost', '?sslmode=no-verify'), DB_SSL_CA: caWrong });
      assert.notEqual(bad.status, 0, bad.out);
      const broken = run(args, { ...secrets, DATABASE_URL: url(), DB_SSL_CA: 'no es un certificado' });
      assert.equal(broken.status, 2, broken.out); assert.match(broken.out, /DB_SSL_CA no contiene un certificado/);
    });
    await t.test('configuración rota: CA ilegible, o junto a DB_SSL=false, detiene el arranque sin imprimir el valor', () => {
      const fake = ['-----BEGIN CERTIFICATE-----', 'QUFBQXZhbG9yLXF1ZS1uby1kZWJlLXNhbGly', '-----END CERTIFICATE-----'].join(NL);
      for (const [vars, expected] of [[{ DB_SSL_CA: 'valor-que-no-debe-salir' }, /no contiene un certificado/], [{ DB_SSL_CA: fake }, /no se puede leer/], [{ DB_SSL_CA: caGood, DB_SSL: 'false' }, /se contradicen/]]) {
        const r = viaDatabaseJs({ DATABASE_URL: url(), ...vars });
        assert.notEqual(r.status, 0); assert.match(r.out, expected, r.out); assert.doesNotMatch(r.out, /valor-que-no-debe-salir|QUFBQXZhbG9y|CONECTADO/);
      }
    });
    await serve('srv-otro-nombre');
    await t.test('certificado de la CA buena emitido para OTRO nombre: no conecta; sin CA sigue conectando', () => {
      rejects({ DATABASE_URL: url(), DB_SSL_CA: caGood }, 'otro nombre', /FALLO ERR_TLS_CERT_ALTNAME_INVALID/);
      connects({ DATABASE_URL: url() }, 'sin CA');
    });
    await serve('srv-ip');
    await t.test('certificado emitido para una IP: por esa IP valida (no compara con «localhost»); por nombre no', () => {
      connects({ DATABASE_URL: url('127.0.0.1'), DB_SSL_CA: caGood }, 'IP con IP SAN');
      rejects({ DATABASE_URL: url('localhost'), DB_SSL_CA: caGood }, 'nombre contra IP SAN', /FALLO ERR_TLS_CERT_ALTNAME_INVALID/);
    });
    await serve(null);
    await t.test('servidor SIN TLS: con CA no se baja a texto plano; con DB_SSL=false (local) conecta como siempre', () => {
      rejects({ DATABASE_URL: url('localhost', '?sslmode=disable'), DB_SSL_CA: caGood }, 'sin TLS', /does not support SSL/);
      const local = viaDatabaseJs({ DATABASE_URL: url(), DB_SSL: 'false' });
      assert.match(local.out, /CONECTADO ssl=false/, local.out);
    });
  } finally {
    if (pg) await pg.stop().catch(() => {});
    try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch { /* Windows puede tardar en soltar la carpeta */ }
  }
});

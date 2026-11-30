// [QA-Claude-5] ES-40: verificación PASIVA (parte B): CORS, dirección vieja de Railway, rutas públicas y robots/metadatos. SOLO GET/HEAD/OPTIONS, en serie, con contador; sin cuentas, sin POST, sin IA.
require('./qa5-guard.cjs').readOnly(['app.elevation-ia.com', 'backend-staging-e3a6.up.railway.app']) // solo GET/HEAD/OPTIONS (ver qa5-guard.cjs)
const https = require('https')
const NEW = 'https://app.elevation-ia.com'; const OLD = 'https://backend-staging-e3a6.up.railway.app'; let n = 0
const req = (url, { method = 'GET', headers = {} } = {}) => new Promise((res) => { if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) throw new Error('solo lectura'); n++; const r = https.request(new URL(url), { method, headers: { 'user-agent': 'qa-pasiva/1.0', ...headers }, timeout: 15000 }, (s) => { const ch = []; s.on('data', (c) => ch.push(c)); s.on('end', () => res({ status: s.statusCode, h: s.headers, body: Buffer.concat(ch).toString('utf8') })) }); r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', (e) => res({ error: e.code || e.message, h: {}, body: '' })); r.end() })
const cors = (r) => `status=${r.status} ACAO=${r.h['access-control-allow-origin'] || '-'} ACAC=${r.h['access-control-allow-credentials'] || '-'} methods=${r.h['access-control-allow-methods'] || '-'} allowH=${r.h['access-control-allow-headers'] || '-'}`
;(async () => {
  for (const o of [NEW, OLD, 'https://evil.example.invalid', 'null', 'https://app.elevation-ia.com.evil.example.invalid', 'http://app.elevation-ia.com', 'https://elevation-ia.com']) {
    console.log('CORS-GET', o, cors(await req(NEW + '/api/health', { headers: { origin: o } })))
    console.log('CORS-PRE', o, cors(await req(NEW + '/api/me', { method: 'OPTIONS', headers: { origin: o, 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type' } })))
  }
  // dirección vieja
  for (const p of ['/', '/api/health']) { const r = await req(OLD + p); console.log('OLD', p, r.status, r.h.location || '', 'acao=' + (r.h['access-control-allow-origin'] || '-'), 'xrobots=' + (r.h['x-robots-tag'] || '-'), p === '/' ? (/<title>(.*?)<\/title>/.exec(r.body) || [])[1] : r.body.slice(0, 120)) }
  for (const o of [OLD, NEW]) console.log('OLD-CORS origin', o, cors(await req(OLD + '/api/me', { method: 'OPTIONS', headers: { origin: o, 'access-control-request-method': 'GET', 'access-control-request-headers': 'authorization' } })))
  // rutas públicas de la SPA y rutas protegidas sin token
  for (const p of ['/', '/login', '/register', '/privacy', '/terms', '/privacidad', '/terminos', '/reset-password', '/accept-invitation', '/no-existe-qa']) { const r = await req(NEW + p); console.log('SPA', p, r.status, (r.h['content-type'] || '').split(';')[0], r.body.length) }
  for (const p of ['/api/me/professional-reviews', '/api/admin/usuarios', '/api/evidence']) { const r = await req(NEW + p); console.log('PROT', p, r.status, r.body.slice(0, 160), r.h['set-cookie'] ? 'SET-COOKIE' : '') }
  for (const p of ['/robots.txt', '/sitemap.xml', '/favicon.svg', '/favicon.ico', '/manifest.json', '/.well-known/security.txt', '/.env', '/.git/HEAD']) { const r = await req(NEW + p); console.log('FILE', p, r.status, (r.h['content-type'] || '').split(';')[0], r.body.length, 'esHTMLdeLaSPA=' + /<div id="root">/.test(r.body), /robots|sitemap/.test(p) && !/<html/i.test(r.body) ? JSON.stringify(r.body.slice(0, 200)) : '') }
  console.log('PETICIONES_B', n)
})()

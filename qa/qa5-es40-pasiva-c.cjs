// [QA-Claude-5] ES-40: verificación PASIVA (parte C): secretos en el bundle público, source maps y metadatos. SOLO GET, en serie, tope de peticiones (TOPE). NUNCA imprime el valor de un posible secreto: solo tipo, archivo y longitud.
require('./qa5-guard.cjs').readOnly(['app.elevation-ia.com']) // solo GET/HEAD/OPTIONS (ver qa5-guard.cjs)
const https = require('https')
const NEW = 'https://app.elevation-ia.com'; const TOPE = Number(process.env.TOPE || 80); let n = 0
const req = (url) => new Promise((res) => { if (n >= TOPE) return res(null); n++; const r = https.request(new URL(url), { method: 'GET', headers: { 'user-agent': 'qa-pasiva/1.0' }, timeout: 15000 }, (s) => { const ch = []; s.on('data', (c) => ch.push(c)); s.on('end', () => res({ status: s.statusCode, h: s.headers, body: Buffer.concat(ch).toString('utf8') })) }); r.on('timeout', () => r.destroy(new Error('timeout'))); r.on('error', (e) => res({ status: 0, h: {}, body: '', error: e.code })); r.end() })
const PATTERNS = { 'clave Anthropic': /sk-ant-[A-Za-z0-9_-]{16,}/g, 'clave tipo sk-': /\bsk-[A-Za-z0-9]{24,}/g, 'clave Google/Gemini': /AIza[0-9A-Za-z_-]{30,}/g, 'AWS access key': /AKIA[0-9A-Z]{16}/g, 'token GitHub': /gh[pousr]_[A-Za-z0-9]{30,}/g, 'JWT': /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/g, 'clave privada PEM': /-----BEGIN [A-Z ]*PRIVATE KEY-----/g, 'cadena de conexión con clave': /\b(postgres(ql)?|mysql|mongodb(\+srv)?|redis|smtps?):\/\/[^\s"'`\/:@]+:[^\s"'`@]+@/g, 'nombre de variable secreta': /\b(ANTHROPIC_API_KEY|JWT_SECRET|DATABASE_URL|SMTP_PASS|SUPABASE_SERVICE_ROLE_KEY|DATA_ENCRYPTION_KEY|PROMPT_ENCRYPTION_KEY|DAILY_API_KEY|service_role)\b/g, 'asignación de secreto': /\b(api[_-]?key|client[_-]?secret|password)\s*[:=]\s*["'`][A-Za-z0-9_\-\/+=]{20,}["'`]/gi }
;(async () => {
  const root = await req(NEW + '/'); const queue = []; const seen = new Set(); const add = (p) => { if (!seen.has(p)) { seen.add(p); queue.push(p) } }
  for (const m of root.body.matchAll(/(?:src|href)="\/(assets\/[^"]+\.(?:js|css))"/g)) add(m[1])
  const scan = (name, text) => { for (const [k, re] of Object.entries(PATTERNS)) { const found = [...text.matchAll(re)]; if (found.length) console.log('PATRON', k, name, 'veces=' + found.length, 'longitudes=' + [...new Set(found.map((f) => f[0].length))].join(','), k === 'nombre de variable secreta' ? 'nombres=' + [...new Set(found.map((f) => f[0]))].join(',') : '') } }
  scan('index.html', root.body); const urls = new Set(); const emails = new Set(); let bytes = 0, done = 0, maps = []; let first = null
  while (queue.length && n < TOPE - 3) { const p = queue.shift(); const r = await req(NEW + '/' + p); if (!r || r.status !== 200) { console.log('ASSET', p, r && r.status); continue } done++; bytes += r.body.length; if (!first && p.endsWith('.js')) first = p; scan(p, r.body)
    for (const m of r.body.matchAll(/["'`(](?:\.\/|\/?assets\/)([A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8}\.(?:js|css))["'`)]/g)) add('assets/' + m[1])
    const sm = /sourceMappingURL=([^\s*]+)/.exec(r.body.slice(-300)); if (sm) maps.push(p + ' → ' + sm[1].slice(0, 60))
    for (const m of r.body.matchAll(/https?:\/\/[A-Za-z0-9.-]+(?::\d+)?/g)) urls.add(m[0]); for (const m of r.body.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)) emails.add(m[0]) }
  console.log('BUNDLE descargados=' + done, 'descubiertos=' + seen.size, 'pendientes=' + queue.length, 'KB=' + Math.round(bytes / 1024))
  console.log('SOURCEMAPS referenciados:', maps.length ? maps.join(' | ') : 'ninguno')
  if (first) { const r = await req(NEW + '/' + first + '.map'); console.log('MAP', first + '.map', r && r.status, r && (r.h['content-type'] || '').split(';')[0], 'esMapaReal=' + !!(r && /"mappings"/.test(r.body))) }
  console.log('HOSTS en el bundle:', [...urls].sort().join(' '))
  console.log('CORREOS en el bundle:', [...emails].sort().join(' ') || 'ninguno')
  const pr = await req(NEW + '/privacy'); console.log('PRIVACY', pr && pr.status, pr && pr.h.location)
  const h = root.body; console.log('META', JSON.stringify({ lang: (/<html lang="([^"]+)"/.exec(h) || [])[1], title: (/<title>(.*?)<\/title>/.exec(h) || [])[1], description: /name="description"/.test(h), canonical: /rel="canonical"/.test(h), og: /property="og:/.test(h), robotsMeta: /name="robots"/.test(h), themeColor: /name="theme-color"/.test(h), appleIcon: /apple-touch-icon/.test(h) }))
  console.log('PETICIONES_C', n)
})()

// Bloque I: tiempos ligeros (5 lecturas secuenciales por endpoint, sin carga) + estáticos
const L = require('./lib.cjs'); ;(async () => { const C = L.creds(); const A = (await L.api('POST', '/api/login', { body: { email: C.a.email, password: C.a.password } })).json.token
  const med = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)]
  for (const [n, u, t] of [['health', '/api/health'], ['landing HTML', '/'], ['camino', '/api/user/camino', A], ['talk', '/api/user/talk', A], ['skill-map', '/api/skill-map', A], ['delivery ES', '/api/user/delivery?lang=es', A], ['resume-facts', '/api/user/resume-facts', A]]) { const ms = []; for (let i = 0; i < 5; i++) ms.push((await L.api('GET', u, { token: t })).ms); console.log(`${n}: mediana ${med(ms)} ms  máx ${Math.max(...ms)} ms`) }
  const t0 = Date.now(); const r = await L.api('POST', '/api/login', { body: { email: C.a.email, password: C.a.password } }); console.log('login:', r.ms, 'ms')
  const js = await fetch(L.BASE + '/assets/index-CmdyOnz4.js', { headers: { 'Accept-Encoding': 'br' } }); console.log('index.js br:', (await js.arrayBuffer()).byteLength, 'B; cache-control:', js.headers.get('cache-control')) })()

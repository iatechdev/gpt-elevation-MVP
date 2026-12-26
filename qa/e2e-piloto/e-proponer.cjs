const L = require('./lib.cjs'); ;(async () => { const C = L.creds(); const r = await L.api('POST', '/api/login', { body: { email: C.a.email, password: C.a.password } }); const tk = r.json.token
  const g = await L.api('PUT', '/api/consents/insights_chat', { token: tk, body: { status: 'granted' } }); console.log('consent', g.status, JSON.stringify(g.json).slice(0, 200))
  const p = await L.api('POST', '/api/skill-map/backing/proposals', { token: tk, body: { locale: 'es' } }); console.log('proponer', p.status, p.ms, 'ms', JSON.stringify(p.json).slice(0, 3500)) })()

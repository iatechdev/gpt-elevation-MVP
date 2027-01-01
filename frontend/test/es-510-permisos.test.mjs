// ES-510: «Tus permisos» — ruta, menú, enlaces, textos (una sola fuente) y contrato de los clientes de permisos.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const reply = (status, body) => async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

test('ruta /app/permisos: existe en App.tsx, está en el marco migrado y se precarga', async () => {
  assert.match(read('../src/App.tsx'), /path="\/app\/permisos"/)
  const { isMigratedPersonPath } = await import('../src/shell/personLayoutState.ts')
  assert.equal(isMigratedPersonPath('/app/permisos'), true)
  assert.match(read('../src/routePrefetch.ts'), /'\/app\/permisos'/)
})

test('AI_PERMISSIONS_ROUTE apunta a /app/permisos y «Armar tu mapa» dice «Tus permisos»', async () => {
  const { AI_PERMISSIONS_ROUTE } = await import('../src/camino/caminoApi.ts')
  assert.equal(AI_PERMISSIONS_ROUTE, '/app/permisos')
  const { armarCopy } = await import('../src/skill-map/armar/armarCopy.ts')
  assert.equal(armarCopy.es.where, 'Tus permisos'); assert.equal(armarCopy.en.where, 'Your permissions')
})

test('menú Cuenta: «Tus permisos» va entre «Mis datos» y «Tu opinión»', async () => {
  const { PERSON_MENU } = await import('../src/shell/nav.ts')
  const order = PERSON_MENU.map(item => item.to)
  assert.ok(order.indexOf('/app/data') + 1 === order.indexOf('/app/permisos') && order.indexOf('/app/permisos') + 1 === order.indexOf('/app/feedback'))
  const { dataCopy } = await import('../src/space/dataCopy.ts')
  assert.ok(dataCopy.es.permisosLink && dataCopy.en.permisosLink)
  assert.match(read('../src/space/DataPage.tsx'), /to="\/app\/permisos"/)
})

test('textos: la descripción de «Hablar» sale de armarCopy (una sola fuente) y existen ES y EN completos', async () => {
  const { permisosCopy } = await import('../src/permisos/permisosCopy.ts')
  const { armarCopy } = await import('../src/skill-map/armar/armarCopy.ts')
  const { bridgeCopy } = await import('../src/bridge/copy.ts')
  for (const lang of ['es', 'en']) {
    const c = permisosCopy(lang)
    assert.equal(c.talkRead, armarCopy[lang].consentRead)
    assert.ok(c.talkNotRead.startsWith(armarCopy[lang].points[0]))
    assert.equal(c.on, bridgeCopy[lang].src_on); assert.equal(c.off, bridgeCopy[lang].src_off)
    for (const [key, value] of Object.entries(c)) assert.ok(typeof value === 'string' && value.length > 0, `${lang}.${key}`)
  }
  const es = permisosCopy('es'); const en = permisosCopy('en')
  assert.equal(es.title, 'Tus permisos'); assert.equal(en.title, 'Your permissions')
  assert.equal(es.lead, 'Tú decides qué puede leer la IA. Puedes cambiar cada permiso cuando quieras.')
  assert.equal(es.withdraw, 'Retirar permiso'); assert.equal(en.withdraw, 'Withdraw permission')
  assert.ok(es.talkRead.includes('20') && en.talkRead.includes('20'))
})

test('clientes: GET /api/consents y PUT /api/consents/insights_chat con {status}, sin id de persona en la ruta ni el cuerpo', async () => {
  const { readPermissions, setPermission, SourcesError } = await import('../src/bridge/insightsApi.ts')
  const calls = []
  const fetcher = async (url, init) => { calls.push({ url, init }); return new Response(JSON.stringify({ consents: [{ purpose: 'insights_chat', status: 'granted' }, { purpose: 'resume_ai_reading', status: 'granted' }] }), { status: 200 }) }
  const perms = await readPermissions({ baseUrl: 'http://x', token: 't', fetcher })
  assert.equal(perms.chat, true)
  await setPermission({ baseUrl: 'http://x', token: 't', fetcher }, 'chat', false)
  assert.equal(calls[0].url, 'http://x/api/consents'); assert.equal(calls[1].url, 'http://x/api/consents/insights_chat')
  assert.equal(calls[1].init.method, 'PUT'); assert.deepEqual(JSON.parse(calls[1].init.body), { status: 'revoked' })
  await assert.rejects(() => setPermission({ baseUrl: '', token: 't', fetcher: reply(503, {}) }, 'chat', true), (e) => e instanceof SourcesError && e.kind === 'unavailable')
  await assert.rejects(() => setPermission({ baseUrl: '', token: 't', fetcher: async () => { throw new TypeError('x') } }, 'chat', true), (e) => e.kind === 'network')
})

test('la pantalla no inventa lo que hace el servidor al retirar «Hablar» y no manda ids', async () => {
  const page = read('../src/permisos/PermisosPage.tsx')
  const { permisosCopy } = await import('../src/permisos/permisosCopy.ts')
  for (const lang of ['es', 'en']) { const c = permisosCopy(lang); assert.doesNotMatch([c.talkRead, c.talkNotRead, c.talkGranted].join(' '), /mapa|map\b|borr|delet|elimin|remov/i); assert.doesNotMatch([c.talkWithdrawn, c.talkUnsure].join(' '), /borr|delet|elimin|remov/i) } // no afirma nada sobre un mapa ya armado ni sobre borrados de «Hablar». ES-557: al retirar sí dice que deja de usarse para mapa y dirección y que el chat sigue enviando mensajes
  assert.match(permisosCopy('es').talkWithdrawn, /se envían a la IA/); assert.match(permisosCopy('en').talkWithdrawn, /sent to the AI/); assert.doesNotMatch([permisosCopy('es').talkWithdrawn, permisosCopy('en').talkWithdrawn].join(' '), /ya no lee|no longer reads/)
  assert.doesNotMatch(page, /userId|UserId|\/api\/users?\//)
  assert.match(page, /visibilitychange/)
  assert.match(page, /role|Notice/)
})

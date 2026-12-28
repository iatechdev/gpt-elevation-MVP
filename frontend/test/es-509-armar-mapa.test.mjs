// ES-509: «Armar tu mapa» — cliente, decisión de qué hacer al abrir, enlaces y textos.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const reply = (status, body) => async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

test('proposeBackings: solo manda el idioma, con el token, y cuenta las propuestas', async () => {
  const { proposeBackings } = await import('../src/skill-map/armar/armarApi.ts')
  let seen
  const fetcher = async (url, init) => { seen = { url, init }; return new Response(JSON.stringify({ proposals: [{}, {}], discarded: 0 }), { status: 200 }) }
  assert.equal(await proposeBackings({ baseUrl: 'http://x/', token: 'tok', locale: 'en', fetcher }), 2)
  assert.equal(seen.url, 'http://x/api/skill-map/backing/proposals')
  assert.deepEqual(JSON.parse(seen.init.body), { locale: 'en' })
  assert.equal(seen.init.headers.Authorization, 'Bearer tok')
  assert.equal(await proposeBackings({ baseUrl: '', token: 'tok', locale: 'es', fetcher: reply(200, { proposals: [] }) }), 0)
})

test('proposeBackings: cada fallo del servidor tiene su causa', async () => {
  const { proposeBackings, failureOf } = await import('../src/skill-map/armar/armarApi.ts')
  const kind = async (fetcher) => proposeBackings({ baseUrl: '', token: 'tok', locale: 'es', fetcher }).then(() => 'ok', (e) => e.kind)
  assert.equal(await kind(reply(403, { code: 'source_consent_required' })), 'consent')
  assert.equal(await kind(reply(429, {})), 'budget')
  assert.equal(await kind(reply(422, { code: 'no_talk_answers' })), 'no_talk')
  assert.equal(await kind(reply(401, {})), 'expired')
  assert.equal(await kind(reply(503, {})), 'unavailable')
  assert.equal(await kind(reply(502, { code: 'invalid_model_output' })), 'invalid_output')
  assert.equal(await kind(reply(502, {})), 'provider')
  assert.equal(await kind(reply(500, {})), 'uncertain') // 5xx: el servidor no deja nada a medias
  assert.equal(await kind(reply(200, { nada: 1 })), 'error')
  assert.equal(await kind(async () => { throw new TypeError('red') }), 'network') // sin respuesta
  assert.equal(await proposeBackings({ baseUrl: '', token: '', locale: 'es' }).catch((e) => e.kind), 'expired')
  assert.equal(failureOf(400, ''), 'error')
})

test('nextStep: borrador vigente → confirmar sin gastar IA; con nivel → mapa; sin permiso → pedirlo; si no → proponer', async () => {
  const { nextStep } = await import('../src/skill-map/armar/armarApi.ts')
  assert.equal(nextStep({ draftCount: 2, hasLevel: false, consent: false }), 'confirm')
  assert.equal(nextStep({ draftCount: 0, hasLevel: true, consent: true }), 'map')
  assert.equal(nextStep({ draftCount: 0, hasLevel: false, consent: false }), 'consent')
  assert.equal(nextStep({ draftCount: 0, hasLevel: false, consent: true }), 'propose')
})

test('rutas y enlaces: «Ir al mapa» y el paso 3 sin respaldos pendientes llevan a /armar; con pendientes, a confirmar', async () => {
  const { MAP_BUILD_ROUTE, MAP_CONFIRM_ROUTE } = await import('../src/camino/caminoApi.ts')
  assert.equal(MAP_BUILD_ROUTE, '/app/skill-map/armar'); assert.equal(MAP_CONFIRM_ROUTE, '/app/skill-map/confirmar')
  assert.match(read('../src/App.tsx'), /path="\/app\/skill-map\/armar" element=\{<BuildMapPage \/>\}/)
  assert.match(read('../src/camino/talk/TalkPage.tsx'), /to=\{MAP_BUILD_ROUTE\}>\{p\.review\}/)
  assert.match(read('../src/camino/CaminoPage.tsx'), /pending > 0 \? <CaminoButton to=\{MAP_CONFIRM_ROUTE\}>[^\n]*<CaminoButton to=\{MAP_BUILD_ROUTE\}>\{c\.continue\}/)
})

test('la pantalla: un solo permiso (insights_chat), «Ahora no» sin llamar a la IA, sin textos fijos ni id de persona', () => {
  const page = read('../src/skill-map/armar/ArmarPage.tsx'); const api = read('../src/skill-map/armar/armarApi.ts'); const consent = read('../src/skill-map/armar/armarConsent.ts')
  assert.match(consent, /setPermission\(opts, 'chat', true\)/)
  assert.match(page, /variant="quiet" onClick=\{\(\) => setView\('later'\)\}[^\n]*\{c\.notNow\}/) // «Ahora no» no llama a nada
  assert.match(page, /if \(busy\.current\) return/) // un reintento rápido no gasta presupuesto dos veces
  assert.doesNotMatch(api, /userId|UserId|personId/)
  assert.doesNotMatch(page, /<(p|h1|h2|strong|span|button)[^>]*>\s*[A-ZÁÉÍÓÚa-z¿«][^<{]{6,}</) // ES-154: ningún texto escrito en el JSX
})

test('textos: ES y EN completos, sin provisionales, y «hasta N mensajes» coincide con lo que lee el servidor', async () => {
  const { armarCopy, READ_LIMIT } = await import('../src/skill-map/armar/armarCopy.ts')
  const flat = (o) => Object.entries(o).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x, i) => [`${k}.${i}`, x]) : [[k, v]]))
  assert.deepEqual(flat(armarCopy.es).map(([k]) => k), flat(armarCopy.en).map(([k]) => k))
  for (const lang of ['es', 'en']) for (const [key, value] of flat(armarCopy[lang])) assert.ok(typeof value === 'string' && value.trim().length > 0, `${lang}.${key}`)
  assert.doesNotMatch(read('../src/skill-map/armar/armarCopy.ts'), /PROVISIONAL/)
  assert.equal(armarCopy.es.points.length, 5); assert.ok(armarCopy.es.points[4].includes('{where}') && armarCopy.en.points[4].includes('{where}'))
  assert.match(armarCopy.es.consentRead, new RegExp(String(READ_LIMIT))); assert.match(armarCopy.en.consentRead, new RegExp(String(READ_LIMIT)))
  assert.equal(Number(/const MAX_ANSWERS = (\d+);/.exec(read('../../backend/utils/backing.js'))[1]), READ_LIMIT) // lo que se promete = lo que se lee
  assert.equal(READ_LIMIT, 20) // decisión del PO
  assert.match(read('../src/skill-map/armar/ArmarPage.tsx'), /to=\{AI_PERMISSIONS_ROUTE\}/) // ruta única de «dónde retirar»
  assert.doesNotMatch(Object.values(armarCopy.es).flat().join(' '), /diagn[óo]stic|terap[ée]utic|garantiz|empleabilidad/i)
})

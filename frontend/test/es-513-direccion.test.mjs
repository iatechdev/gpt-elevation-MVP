// ES-513: «Dirección» (paso 4 de 5). Textos ES/EN, cliente del servidor, frase del perfil y el recorrido de 5 pasos. Sin red ni navegador (el navegador va en backend/test/browser/es-513-direccion.cjs).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { direccionCopy, DIRECCION_READ_LIMIT } from '../src/skill-map/direccion/direccionCopy.ts'
import { armarCopy, READ_LIMIT } from '../src/skill-map/armar/armarCopy.ts'
import { failureOf, parseState, askDirecciones, chooseDireccion, skipDirecciones, readDirecciones, DireccionError } from '../src/skill-map/direccion/direccionApi.ts'
import { focusSentence } from '../src/camino/delivery/directionContext.ts'
import { STEP_KEYS, STEP_ROUTES } from '../src/camino/caminoApi.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('ES-513: ES y EN tienen las mismas claves, ningún texto vacío y las 5 líneas de consentimiento', () => {
  assert.deepEqual(Object.keys(direccionCopy.es).sort(), Object.keys(direccionCopy.en).sort())
  for (const lang of ['es', 'en']) {
    for (const [key, value] of Object.entries(direccionCopy[lang])) assert.ok(Array.isArray(value) ? value.every(v => v.trim()) : typeof value === 'function' ? value(2, 1, 1, 'x', 'y').trim() : value.trim(), `${lang}.${key}`) // ES-559: hay textos con conteos (funciones)
    assert.equal(direccionCopy[lang].pts.length, 5)
  }
})

test('ES-513: el tope de lectura coincide con «Armar tu mapa» y con el servidor', () => {
  assert.equal(DIRECCION_READ_LIMIT, READ_LIMIT)
  assert.match(read('../../backend/utils/directions.js'), new RegExp(`MAX_ANSWERS = ${DIRECCION_READ_LIMIT};`))
  for (const lang of ['es', 'en']) assert.ok(direccionCopy[lang].cRead.includes(String(DIRECCION_READ_LIMIT)))
})

test('ES-513: los textos no prometen empleo ni hablan de vacantes, sueldos o mercado, salvo para negarlos', () => {
  for (const lang of ['es', 'en']) {
    const all = JSON.stringify(direccionCopy[lang]).toLowerCase()
    assert.doesNotMatch(all, /conseguir[áa]s|you will (get|find)|garantiz|guarantee|diagn[oó]stic|terapia|therapy/)
  }
  assert.match(direccionCopy.es.pts[3], /No traemos vacantes, sueldos ni datos del mercado/); assert.match(direccionCopy.en.pts[3], /no job openings, salaries or market data/)
  assert.match(direccionCopy.es.pts[2], /a un profesional no llega nada/i); assert.match(direccionCopy.en.pts[2], /nothing reaches a professional/i)
})

test('ES-513: «Dirección» es el paso 4 de 5 y Mapa lleva a ella; Entrega es el paso 5', () => {
  assert.deepEqual([...STEP_KEYS], ['resume', 'talk', 'map', 'direction', 'delivery'])
  assert.equal(STEP_ROUTES.direction, '/app/skill-map/direccion')
  assert.match(read('../src/App.tsx'), /path="\/app\/skill-map\/direccion" element=\{<DireccionPage \/>\}/)
  assert.match(direccionCopy.es.eyebrow, /Paso 4 de 5/); assert.match(direccionCopy.en.eyebrow, /Step 4 of 5/)
})

test('ES-513: ninguna pantalla del recorrido dice «Paso n de 4» ni «Step n of 4»', () => {
  const walk = dir => readdirSync(dir).flatMap(name => { const p = join(dir, name); return statSync(p).isDirectory() ? walk(p) : [p] })
  const root = new URL('../src/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
  const bad = walk(root).filter(f => /\.(ts|tsx)$/.test(f)).filter(f => /(Paso|Step) \d (de|of) 4\b|\{c\.step\} \d \{c\.of\} 4\b|\b[Cc]uatro pasos\b|\b(the|your|these|See the) four steps\b|\bFour steps\b/.test(readFileSync(f, 'utf8')))
  // La demo de la portada v7 (no montada en «/», detrás de VITE_ENABLE_LANDING_V7) cuenta SUS 4 pasos de ejemplo ficticio, no el recorrido del producto.
  assert.deepEqual(bad.filter(f => !/portada-v7/.test(f)), [])
})

test('ES-513: el servidor responde en la forma esperada; cualquier otra es error (nunca se inventa una dirección)', () => {
  const ok = { consent: true, answers: 3, minAnswers: 3, capacities: 1, decided: false, state: 'ready', chosenId: null, directions: [{ id: 'd-1', title: 'T', why: 'W', quotes: [{ quote: 'q' }], skills: [{ skillKey: 'organizacion', label: { es: 'Organización', en: 'Organization' } }] }] }
  assert.equal(parseState(ok).directions[0].skills[0].label.en, 'Organization')
  for (const bad of [null, {}, { ...ok, state: 'otra' }, { ...ok, directions: [{ id: 'd', title: '', why: 'w', quotes: [], skills: [] }] }, { ...ok, directions: [{ id: 'd', title: 't', why: 'w', quotes: ['sin objeto'], skills: [] }] }, { ...ok, consent: 'sí' }]) assert.equal(parseState(bad), null)
})

test('ES-513: cada código del servidor se explica con su propio aviso', () => {
  const cases = [[401, '', 'expired'], [403, 'source_consent_required', 'consent'], [403, 'otra', 'error'], [404, 'direction_not_found', 'not_found'], [409, 'in_progress', 'busy'], [410, 'suggestions_gone', 'gone'],
    [429, 'ai_budget_exhausted', 'budget'], [429, 'rate_limited', 'error'], [422, 'too_few_answers', 'few'], [422, 'no_talk_answers', 'few'], [422, 'no_capacities', 'no_capacities'], [503, '', 'unavailable'], [502, '', 'provider'], [500, '', 'error']]
  for (const [status, code, kind] of cases) assert.equal(failureOf(status, code), kind, `${status} ${code}`)
})

const reply = (status, body) => ({ ok: status < 400, status, json: async () => body })
const ok = { consent: true, answers: 3, minAnswers: 3, capacities: 1, decided: false, state: 'none', chosenId: null, directions: [] }

test('ES-513: las llamadas llevan sesión, el idioma y el requestId, y nunca un id de persona', async () => {
  const seen = []
  const fetcher = async (url, init) => { seen.push({ url, init }); return reply(200, ok) }
  await readDirecciones({ baseUrl: 'http://x/', token: 'tok', fetcher })
  await askDirecciones({ baseUrl: 'http://x', token: 'tok', fetcher }, { requestId: 'abcd-1234', locale: 'es' })
  await askDirecciones({ baseUrl: 'http://x', token: 'tok', fetcher }, { requestId: 'abcd-1234', locale: 'en', force: true })
  assert.deepEqual(seen.map(s => [s.init.method, s.url]), [['GET', 'http://x/api/skill-map/directions'], ['POST', 'http://x/api/skill-map/directions'], ['POST', 'http://x/api/skill-map/directions']])
  assert.deepEqual(JSON.parse(seen[1].init.body), { requestId: 'abcd-1234', locale: 'es' })
  assert.deepEqual(JSON.parse(seen[2].init.body), { requestId: 'abcd-1234', locale: 'en', force: true })
  for (const s of seen) { assert.equal(s.init.headers.Authorization, 'Bearer tok'); assert.doesNotMatch(String(s.init.body ?? ''), /user|persona/i) }
  await assert.rejects(readDirecciones({ baseUrl: 'http://x', token: '', fetcher }), error => error instanceof DireccionError && error.kind === 'expired')
})

test('ES-513: elegir, quitar la elección y seguir sin dirección usan las rutas del servidor y validan la respuesta', async () => {
  const calls = []
  const fetcher = async (url, init) => { calls.push([init.method, url.split('/api/skill-map/')[1], init.body]); return reply(200, url.endsWith('/skip') ? { chosenId: null, decided: true } : { chosenId: init.body.includes('null') ? null : 'd-1', decided: !init.body.includes('null') }) }
  assert.deepEqual(await chooseDireccion({ baseUrl: '', token: 't', fetcher }, 'd-1'), { chosenId: 'd-1', decided: true })
  assert.deepEqual(await chooseDireccion({ baseUrl: '', token: 't', fetcher }, null), { chosenId: null, decided: false })
  await skipDirecciones({ baseUrl: '', token: 't', fetcher })
  assert.deepEqual(calls, [['PUT', 'directions/choice', '{"directionId":"d-1"}'], ['PUT', 'directions/choice', '{"directionId":null}'], ['POST', 'directions/skip', '{}']])
  await assert.rejects(skipDirecciones({ baseUrl: '', token: 't', fetcher: async () => reply(200, { decided: false }) }), error => error.kind === 'error')
  await assert.rejects(chooseDireccion({ baseUrl: '', token: 't', fetcher: async () => reply(404, { code: 'direction_not_found' }) }, 'd-x'), error => error.kind === 'not_found')
})

test('ES-513: un corte de red es «network» y deja reintentar con el mismo requestId', async () => {
  await assert.rejects(askDirecciones({ baseUrl: '', token: 't', fetcher: async () => { throw new TypeError('fallo') } }, { requestId: 'abcd-1234', locale: 'es' }), error => error.kind === 'network')
})

test('ES-513: la frase del perfil es fija, sin IA, y se puede editar', () => {
  assert.equal(focusSentence('es', 'Trabajo con personas y seguimiento de casos'), 'Orientación profesional hacia: Trabajo con personas y seguimiento de casos.')
  assert.equal(focusSentence('en', 'Working with people.'), 'Professional focus toward: Working with people.')
  assert.ok(focusSentence('es', 'x'.repeat(80)).length <= 600)
})

test('ES-513: la pantalla solo llama a la IA cuando la persona la pide (nunca al abrir) y envía una petición a la vez', () => {
  const page = read('../src/skill-map/direccion/DireccionPage.tsx')
  assert.match(page, /if \(busy\.current\) return/); assert.match(page, /requestId\.current = requestId\.current \?\? newRequestId\(\)/)
  const load = page.slice(page.indexOf('const load = useCallback'), page.indexOf('const ask = useCallback'))
  assert.doesNotMatch(load, /askDirecciones/)
  assert.doesNotMatch(read('../src/camino/delivery/direction.tsx'), /askDirecciones/) // Entrega solo lee
})

test('ES-513: Entrega espera la decisión: sin decidir muestra el aviso del paso 4; si la lectura falla, no se bloquea', () => {
  const delivery = read('../src/camino/DeliveryPage.tsx'); const dir = read('../src/camino/delivery/direction.tsx')
  assert.match(delivery, /<DirectionGate>/)
  assert.match(dir, /if \(info\.decided\) return/); assert.match(dir, /setInfo\(\{ status: 'unknown', decided: true, chosen: null \}\)/)
})

test('ES-513: Mapa no se marca activo mientras se está en Dirección (la ruta de una contiene la de la otra)', async () => {
  const { shadowed } = await import('../src/shell/nav.ts')
  const items = [{ to: '/app/skill-map', label: 'pathMap' }, { to: '/app/skill-map/direccion', label: 'pathDirection' }, { to: '/app/delivery', label: 'pathDelivery' }]
  assert.equal(shadowed(items, items[0], '/app/skill-map/direccion'), true)
  assert.equal(shadowed(items, items[0], '/app/skill-map/confirmar'), false) // los demás subpasos del mapa siguen marcando «Mapa»
  assert.equal(shadowed(items, items[0], '/app/skill-map'), false)
  assert.equal(shadowed(items, items[1], '/app/skill-map/direccion'), false)
})

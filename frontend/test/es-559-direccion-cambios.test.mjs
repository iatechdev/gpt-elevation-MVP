// ES-559: «Dirección» dice qué cambió, distingue elegida de confirmada y guarda «No me representa». Sin navegador ni red.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const base = { consent: true, answers: 4, minAnswers: 3, capacities: 1, decided: true, state: 'for_review', chosenId: 'd-aaaaaaaaaaaa' }
const direction = (over = {}) => ({ id: 'd-aaaaaaaaaaaa', title: 'T', why: 'W', quotes: [{ quote: 'q' }], skills: [], ...over })

test('el cliente lee estados, fechas y qué cambió; un estado desconocido es borrador y un detalle mal formado es null', async () => {
  const { parseState } = await import('../src/skill-map/direccion/direccionApi.ts')
  const ok = parseState({ ...base, directions: [direction({ status: 'needs_review', confirmedAt: null, discardedAt: null }), direction({ id: 'd-bbbbbbbbbbbb', status: 'discarded', discardedAt: '2027-01-02T10:00:00.000Z' })],
    changes: { answers: { added: 2, edited: 1, removed: 0 }, capacities: { added: [{ skillKey: 'organizacion', label: { es: 'Organización', en: 'Organization' } }], removed: [] }, links: { talk: true, map: true } } })
  assert.equal(ok.directions[0].status, 'needs_review'); assert.equal(ok.directions[1].status, 'discarded'); assert.equal(ok.directions[1].discardedAt, '2027-01-02T10:00:00.000Z')
  assert.deepEqual(ok.changes.answers, { added: 2, edited: 1, removed: 0 }); assert.equal(ok.changes.capacities.added[0].label.en, 'Organization'); assert.deepEqual(ok.changes.links, { talk: true, map: true })
  const odd = parseState({ ...base, directions: [direction({ status: 'otro' })], changes: { answers: 1 } })
  assert.equal(odd.directions[0].status, 'draft'); assert.equal(odd.changes, null)
  assert.equal(parseState({ ...base, directions: [] }).changes, null, 'filas antiguas: sin detalle')
})

test('descartar y recuperar hablan con /discard, sin IA, y validan la respuesta', async () => {
  const { discardDireccion } = await import('../src/skill-map/direccion/direccionApi.ts')
  const calls = []
  const fetcher = async (url, init) => { calls.push([url, init.method, JSON.parse(init.body)]); return new Response(JSON.stringify({ directionId: 'd-aaaaaaaaaaaa', discarded: JSON.parse(init.body).discarded, discardedAt: JSON.parse(init.body).discarded ? '2027-01-02T10:00:00.000Z' : null }), { status: 200 }) }
  assert.equal(await discardDireccion({ baseUrl: 'http://x', token: 't', fetcher }, 'd-aaaaaaaaaaaa', true), '2027-01-02T10:00:00.000Z')
  assert.equal(await discardDireccion({ baseUrl: 'http://x', token: 't', fetcher }, 'd-aaaaaaaaaaaa', false), null)
  assert.deepEqual(calls.map(([u, m, b]) => [u, m, b.discarded]), [['http://x/api/skill-map/directions/discard', 'PUT', true], ['http://x/api/skill-map/directions/discard', 'PUT', false]])
  const wrong = async () => new Response(JSON.stringify({ discarded: true }), { status: 200 })
  await assert.rejects(discardDireccion({ baseUrl: 'http://x', token: 't', fetcher: wrong }, 'd-aaaaaaaaaaaa', false))
})

test('textos aprobados ES/EN: «Requiere revisión» / «Needs review», la nota elegida vs confirmada y los avisos de qué cambió', async () => {
  const { direccionCopy } = await import('../src/skill-map/direccion/direccionCopy.ts')
  assert.equal(direccionCopy.es.stReview, 'Requiere revisión'); assert.equal(direccionCopy.en.stReview, 'Needs review')
  assert.equal(direccionCopy.es.diffNote, 'Elegida: es la que usará tu hoja. Confirmada: la revisaste después de que cambiaran tus datos.')
  assert.equal(direccionCopy.en.diffNote, 'Picked: the one your résumé will use. Confirmed: you reviewed it after your data changed.')
  assert.equal(direccionCopy.es.chgAns(2, 1, 1), 'Hablar: 2 respuestas nuevas, 1 cambiada, 1 ya no entra entre las últimas 20')
  assert.equal(direccionCopy.en.chgAns(1, 2, 0), 'Talk: 1 new answer, 2 changed')
  assert.equal(direccionCopy.es.chgMap('Comunicación', 'Organización'), 'Mapa: se agregó Comunicación; se quitó Organización')
  assert.equal(direccionCopy.en.chgMap('', 'Organization'), 'Map: removed Organization')
  assert.equal(direccionCopy.es.stConfirmed.replace('{date}', '2 ene 2027'), 'Confirmada el 2 ene 2027'); assert.equal(direccionCopy.en.discT.replace('{n}', '2'), 'Discarded (2)')
})

test('la pantalla: el estado va en texto, «No me representa» se guarda (ya no es un useState local), enlaces a Hablar y al Mapa, descartadas en <details> y confirmar sin IA', () => {
  const page = read('../src/skill-map/direccion/DireccionPage.tsx'); const css = read('../src/skill-map/direccion/direccion.css')
  assert.doesNotMatch(page, /dismissed/, 'el descarte ya no vive solo en la pantalla')
  assert.match(page, /discardDireccion\(opts\(\), item\.id, discarded\)/); assert.match(page, /onDismiss=\{\(\) => void setDiscard\(item, true\)\}/)
  assert.match(page, /statusText = item\.status === 'confirmed'[^\n]*c\.stReview/); assert.match(page, /to=\{STEP_ROUTES\.talk\}>\{c\.goTalk\}/); assert.match(page, /to=\{STEP_ROUTES\.map\}>\{c\.goMap\}/)
  assert.match(page, /<details className="cm-card dr-disc">/); assert.match(page, /chosen\.status === 'chosen' && <CaminoButton[^\n]*confirmChosen/)
  assert.match(page, /\{chosen && <p className="cm-muted">\{c\.diffNote\}<\/p>\}/)
  assert.match(css, /\.dr-disc > summary:focus-visible/); assert.doesNotMatch(css, /#[0-9a-fA-F]{3,6}\b/, 'solo tokens del diseño')
})

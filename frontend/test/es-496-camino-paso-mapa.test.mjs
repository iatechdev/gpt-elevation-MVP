// ES-496: paso 3 de «Mi camino» (pestaña C de la maqueta de ES-470). Textos y botones por estado; sin cifras inventadas.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { heading, stepBody } from '../src/camino/caminoView.ts'
import { MAP_CONFIRM_ROUTE, STEP_ROUTES } from '../src/camino/caminoApi.ts'
import { caminoCopy } from '../src/camino/copy.ts'

const KEYS = ['resume', 'talk', 'map', 'delivery']
const make = (states, reasons = [], next) => ({ steps: KEYS.map((key, i) => ({ key, state: states[i], reason: reasons[i] ?? null })), next })
const mapNow = make(['done', 'done', 'now', 'pending'], [null, null, null, 'waits_for_map'], 'map')
const mapDone = make(['done', 'done', 'done', 'now'], [], 'delivery')
const page = readFileSync(new URL('../src/camino/CaminoPage.tsx', import.meta.url), 'utf8')

test('ES-496: paso 3 en curso → «Seguimos con tu mapa» y texto de confirmar', () => {
  for (const lang of ['es', 'en']) {
    const c = caminoCopy[lang]; const h = heading(c, mapNow)
    assert.equal(h.title, c.ongoingMapTitle); assert.equal(h.em, c.ongoingMapEm); assert.ok(h.title.includes(h.em)); assert.equal(h.lede, c.ledeMap)
    assert.equal(stepBody(c, mapNow.steps[2]), c.aboutMap)
  }
})

test('ES-496: paso 3 hecho → «Último paso: Entrega» y paso 4 en curso', () => {
  for (const lang of ['es', 'en']) {
    const c = caminoCopy[lang]; const h = heading(c, mapDone)
    assert.equal(h.title, c.lastStepTitle); assert.ok(h.title.includes(h.em)); assert.equal(h.lede, c.ledeDelivery)
    assert.equal(stepBody(c, mapDone.steps[2]), c.doneMap)
  }
})

test('ES-496: ES y EN con las mismas claves, sin porcentajes ni promesas', () => {
  assert.deepEqual(Object.keys(caminoCopy.es).sort(), Object.keys(caminoCopy.en).sort())
  for (const lang of ['es', 'en']) for (const k of ['ledeMap', 'ledeDelivery', 'aboutMap', 'doneMap', 'ongoingMapTitle', 'lastStepTitle']) {
    assert.ok(caminoCopy[lang][k].length > 0); assert.doesNotMatch(caminoCopy[lang][k], /%|\d/, k)
  }
})

test('ES-496: botones del paso 3 y rutas', () => {
  assert.equal(MAP_CONFIRM_ROUTE, '/app/skill-map/confirmar'); assert.equal(STEP_ROUTES.map, '/app/skill-map')
  assert.match(page, /step\.key === 'map'\s*\?\s*\(pending !== null && pending > 0 \? <CaminoButton to=\{MAP_CONFIRM_ROUTE\}>\{c\.confirmBackings\}<\/CaminoButton> : <CaminoButton to=\{MAP_BUILD_ROUTE\}>\{c\.continue\}/) // ES-509
  assert.match(page, /step\.key === 'map' && step\.state === 'done' \? <CaminoButton variant="quiet" to=\{STEP_ROUTES\.map\}>\{c\.backToMap\}/)
})

// ES-467: «Mi camino» e indicador. Lectura de la respuesta del servidor, textos por estado y rutas donde se dibuja.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseCamino, STEP_ROUTES } from '../src/camino/caminoApi.ts'
import { heading, stepBody, trackerSteps, variantOf } from '../src/camino/caminoView.ts'
import { showCaminoTracker } from '../src/camino/caminoPaths.ts'
import { caminoCopy } from '../src/camino/copy.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const KEYS = ['resume', 'talk', 'map', 'direction', 'delivery']
const make = (states, reasons = [], next) => ({ steps: KEYS.map((key, i) => ({ key, state: states[i], reason: reasons[i] ?? null })), next: next === undefined ? KEYS[states.indexOf('now')] ?? null : next })
const first = make(['now', 'pending', 'pending', 'pending', 'pending'], [null, 'waits_for_resume', 'waits_for_talk', 'waits_for_map', 'waits_for_direction'])
const ongoing = make(['done', 'now', 'pending', 'pending', 'pending'], [null, null, 'waits_for_talk', 'waits_for_map', 'waits_for_direction'])
const blocked = make(['now', 'blocked', 'pending', 'pending', 'pending'], ['nothing_confirmed', 'nothing_confirmed', 'waits_for_talk', 'waits_for_map', 'waits_for_direction'])
const finished = make(['done', 'done', 'done', 'done', 'done'], [], null)

test('ES-467: una respuesta válida se lee tal cual', () => {
  for (const camino of [first, ongoing, blocked, finished]) assert.deepEqual(parseCamino(camino), camino)
})

test('ES-467: una respuesta con otra forma es error; nunca se inventa un paso', () => {
  for (const bad of [null, {}, { steps: [] }, { ...first, next: 'otro' }, { ...first, steps: first.steps.slice(1) }, make(['raro', 'pending', 'pending', 'pending', 'pending'], [], 'resume'), make(['now', 'pending', 'pending', 'pending', 'pending'], ['inventado'])]) assert.equal(parseCamino(bad), null)
})

test('ES-467: los seis estados de la maqueta salen del estado del servidor (cargando y error los pone la lectura)', () => {
  assert.deepEqual([first, ongoing, blocked, finished].map(variantOf), ['first', 'ongoing', 'blocked', 'finished'])
  assert.deepEqual(trackerSteps(caminoCopy.es, blocked).map(s => s.state), ['now', 'locked', 'next', 'next', 'next'])
  assert.deepEqual(trackerSteps(caminoCopy.en, ongoing).map(s => s.label), ['Résumé', 'Talk', 'Map', 'Direction', 'Delivery'])
})

test('ES-467: todo paso que no está listo ni en curso dice su motivo, en ES y EN', () => {
  for (const c of [caminoCopy.es, caminoCopy.en]) {
    assert.deepEqual(first.steps.slice(1).map(s => stepBody(c, s)), [c.waitsResume, c.waitsTalk, c.waitsMap, c.waitsDirection])
    assert.equal(stepBody(c, blocked.steps[1]), c.blockedNothing)
    assert.equal(stepBody(c, blocked.steps[0]), c.nowNothing)
    assert.equal(stepBody(c, ongoing.steps[0]), c.doneResume)
    assert.equal(heading(c, ongoing).lede, c.ledeTalk)
    assert.equal(heading(c, finished).title, c.finishedTitle)
  }
})

test('ES-467: la respuesta de privacidad es la aprobada y menciona la IA, en ES y EN', () => {
  assert.equal(caminoCopy.es.whoSeesBody, 'Tu hoja de vida y tus conversaciones son privadas. Una IA te ayuda a procesarlas y tú decides qué compartes.')
  assert.equal(caminoCopy.en.whoSeesBody, 'Your resume and your conversations are private. AI helps you process them, and you decide what you share.')
})

test('ES-467: el error dice qué no pasó', () => {
  assert.match(caminoCopy.es.errorBody, /no cambió nada/); assert.match(caminoCopy.en.errorBody, /did not change anything/)
})

test('ES-467: el indicador sale en las cuatro pantallas del camino, solo para la persona', () => {
  for (const path of [...Object.values(STEP_ROUTES), '/app/context/resumes/update']) assert.equal(showCaminoTracker(path, 'user'), true, path)
  for (const path of ['/app/camino', '/app/diary', '/app/dashboard', '/app/chatx', '/app/data']) assert.equal(showCaminoTracker(path, 'user'), false, path)
  for (const role of ['superadmin', 'therapist', 'admin', 'board', null]) assert.equal(showCaminoTracker('/app/chat', role), false, String(role))
})

test('ES-467: /app/camino existe, está migrada y cada destino de «Continuar» es una ruta real', () => {
  const app = read('../src/App.tsx')
  assert.match(app, /path="\/app\/camino" element=\{<CaminoPage \/>\}/)
  assert.match(read('../src/shell/personLayoutState.ts'), /'\/app\/camino'/)
  for (const to of Object.values(STEP_ROUTES)) assert.ok(app.includes(`path="${to}"`), to)
})

test('ES-467: el camino en el navegador solo lee (un GET) y no guarda nada', () => {
  const api = read('../src/camino/caminoApi.ts')
  assert.doesNotMatch(api, /method:|setItem|POST|PUT|DELETE/)
})

// ES-558: «Por revisar» es un estado propio del camino; la pantalla se pone al día sola; un 409 de Entrega vuelve a mostrar el bloqueo.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stepBody, trackerSteps, UI_STATE } from '../src/camino/caminoView.ts'
import { parseCamino } from '../src/camino/caminoApi.ts'
import { caminoCopy } from '../src/camino/copy.ts'
import { shouldRefresh, REFRESH_MIN_MS } from '../src/camino/useRefreshOnFocus.ts'
import { isDirectionReviewError } from '../src/camino/delivery/directionContext.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const KEYS = ['resume', 'talk', 'map', 'direction', 'delivery']
const camino = (over = {}) => ({ next: 'direction', steps: KEYS.map((key, i) => ({ key, state: i < 3 ? 'done' : 'pending', reason: null, ...(over[key] ?? {}) })) })
const REVIEW = { state: 'review', reason: 'for_review' }

test('parseCamino acepta el estado «review» y sigue rechazando uno desconocido', () => {
  assert.ok(parseCamino(camino({ direction: REVIEW, delivery: REVIEW })))
  assert.equal(parseCamino(camino({ direction: { state: 'stale', reason: null } })), null)
})

test('«review» se dibuja como «Por revisar» / «To review» en ES y EN, distinto de «en curso» y de «listo»', () => {
  for (const lang of ['es', 'en']) {
    const c = caminoCopy[lang]; const steps = trackerSteps(c, parseCamino(camino({ direction: REVIEW, delivery: REVIEW })))
    assert.equal(UI_STATE.review, 'review')
    assert.deepEqual(steps.slice(3).map(s => s.state), ['review', 'review'])
    assert.notEqual(c.stepReview, c.stepNow); assert.notEqual(c.stepReview, c.stepDone)
  }
  assert.equal(caminoCopy.es.stepReview, 'Por revisar'); assert.equal(caminoCopy.en.stepReview, 'To review')
})

test('el texto del paso por revisar explica el motivo (Dirección y Entrega distintos) en ES y EN', () => {
  for (const lang of ['es', 'en']) {
    const c = caminoCopy[lang]; const cam = parseCamino(camino({ direction: REVIEW, delivery: REVIEW }))
    const [dir, del] = [cam.steps[3], cam.steps[4]].map(step => stepBody(c, step))
    assert.ok(dir.length > 20 && del.length > 20); assert.notEqual(dir, del)
  }
})

test('la señal no depende solo del color: marca «!», texto «Por revisar» y borde propio', () => {
  const comp = read('../src/camino/components.tsx'); const css = read('../src/camino/camino.css')
  assert.match(comp, /state === 'review' \? '!'/); assert.match(comp, /c\.stepReview/)
  assert.match(css, /\.cm-chip--rev/); assert.match(css, /\.cm-step--review/); assert.match(css, /is-review/)
})

test('un error o una carga de la lectura nunca se dibuja como etapas completadas', () => {
  const tracker = read('../src/camino/CaminoTracker.tsx'); const page = read('../src/camino/CaminoPage.tsx')
  assert.match(tracker, /read\.status === 'ready' && <>/); assert.match(page, /read\.status === 'ready' \? <Ready/)
})

test('relectura al recuperar el foco: como mucho una cada 5 s y sin pasar por «cargando»', () => {
  assert.equal(REFRESH_MIN_MS, 5000)
  assert.equal(shouldRefresh(1000, 1000 + 4999), false); assert.equal(shouldRefresh(1000, 1000 + 5000), true)
  const hook = read('../src/camino/useRefreshOnFocus.ts'); assert.match(hook, /visibilitychange/); assert.match(hook, /'focus'/)
  const uc = read('../src/camino/useCamino.ts'); assert.match(uc, /useRefreshOnFocus\(silent\)/); assert.doesNotMatch(uc.split('const silent')[1].split('useRefreshOnFocus')[0], /setRead\(\{ status: 'loading'/)
  assert.match(read('../src/camino/delivery/direction.tsx'), /useRefreshOnFocus\(refresh\)/)
})

test('un 409 direction_for_review de Entrega (lectura, traducción o descarga) relee la dirección; otros errores no', () => {
  assert.equal(isDirectionReviewError({ status: 409, code: 'direction_for_review' }), true)
  assert.equal(isDirectionReviewError({ status: 409, code: 'source_changed' }), false)
  assert.equal(isDirectionReviewError({ status: 503, code: 'direction_for_review' }), false)
  assert.equal(isDirectionReviewError(null), false)
  const store = read('../src/camino/delivery/deliveryStore.tsx')
  assert.equal((store.match(/isDirectionReviewError\(/g) ?? []).length, 3)
})

test('Mi camino: el paso por revisar lleva a Dirección, también desde Entrega', () => {
  const page = read('../src/camino/CaminoPage.tsx')
  assert.match(page, /step\.state === 'review' \? c\.reviewDirectionBtn/); assert.match(page, /step\.key === 'delivery' && step\.state === 'review'/)
})

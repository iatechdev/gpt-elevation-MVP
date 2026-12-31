// ES-556: tras guardar el contexto, «Siguiente paso» revisa lo que entendimos antes de abrir el mapa y nunca deja en un callejón
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { nextStepAfterSave, PATH_ROUTE } from '../src/context/nextStep.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const camino = (resume, next) => ({ steps: ['resume', 'talk', 'map', 'direction', 'delivery'].map((key, i) => ({ key, state: i === 0 ? resume[0] : 'pending', reason: i === 0 ? resume[1] : null })), next })
const REVIEW = '/app/context/resumes/review'

test('con datos de la hoja por revisar el botón principal lleva a «Lo que entendimos», aunque el camino diga mapa', () => {
  assert.deepEqual(nextStepAfterSave([{ status: 'suggested' }, { status: 'confirmed' }], camino(['done', null], 'map')), { kind: 'review', to: REVIEW })
  assert.equal(nextStepAfterSave([{ status: 'confirmed', needsReview: true }], null).to, REVIEW)
})
test('hoja subida y nada confirmado: revisión (también si no se pudieron leer los datos)', () => {
  assert.equal(nextStepAfterSave([{ status: 'suggested' }], camino(['now', 'nothing_confirmed'], 'resume')).to, REVIEW)
  assert.equal(nextStepAfterSave(null, camino(['now', 'nothing_confirmed'], 'resume')).to, REVIEW)
})
test('datos escritos a mano o ya confirmados: el paso que de verdad sigue, nunca la revisión vacía', () => {
  assert.deepEqual(nextStepAfterSave([{ status: 'confirmed' }, { status: 'corrected' }], camino(['done', null], 'map')), { kind: 'map', to: '/app/skill-map' })
  assert.deepEqual(nextStepAfterSave([], camino(['done', null], 'talk')), { kind: 'path', to: PATH_ROUTE })
  assert.deepEqual(nextStepAfterSave([{ status: 'confirmed' }], camino(['done', null], null)), { kind: 'path', to: PATH_ROUTE })
})
test('si falla la lectura de los datos, aunque el camino diga mapa NO se ofrece el mapa', () => {
  assert.deepEqual(nextStepAfterSave(null, camino(['done', null], 'map')), { kind: 'path', to: PATH_ROUTE })
})
test('sin poder leer nada: «Mi camino», no el mapa', () => {
  assert.deepEqual(nextStepAfterSave(null, null), { kind: 'path', to: PATH_ROUTE })
  assert.deepEqual(nextStepAfterSave([], null), { kind: 'path', to: PATH_ROUTE })
})
test('la pantalla usa la decisión y los textos ES/EN existen', async () => {
  const form = read('../src/context/ParticipantContextForm.tsx')
  assert.match(form, /nextStepAfterSave\(/); assert.doesNotMatch(form, /leave\('\/app\/skill-map'\)/, 'el mapa ya no es un destino fijo')
  const { contextEs, contextEn } = await import('../src/context/contextCopy.ts')
  for (const key of ['context_next_review', 'context_next_review_text', 'context_next_path', 'context_next_path_text']) assert.ok(contextEs[key] && contextEn[key] && contextEs[key] !== contextEn[key], key)
  assert.equal(contextEs.context_next_review, 'Revisar lo que entendimos'); assert.equal(contextEn.context_next_review, 'Review what we understood')
  assert.equal(contextEs.context_next_review_text, 'Con tu contexto guardado, revisa lo que entendimos antes de seguir.')
  assert.equal(contextEn.context_next_review_text, 'With your context saved, review what we understood before going on.')
})

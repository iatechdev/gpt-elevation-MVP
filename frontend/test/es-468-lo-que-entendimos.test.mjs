// ES-468: lógica y textos de «Lo que entendimos». Sin navegador ni red.
import test from 'node:test'
import assert from 'node:assert/strict'
import { alreadyApplied, changesOf, correctedValue, counts, detailText, parseFacts, shownFact } from '../src/camino/understood/understoodLogic.ts'
import { understoodCopy } from '../src/camino/understood/understoodCopy.ts'

const fact = (over = {}) => ({ id: 1, kind: 'achievement', origin: 'resume', status: 'suggested', value: { text: 'Llevé el archivo' }, original: null, version: 1, ...over })

test('solo confirmado y corregido pasan; lo quitado no cuenta en ningún lado', () => {
  const facts = [fact(), fact({ id: 2, status: 'confirmed' }), fact({ id: 3, status: 'corrected', original: { text: 'antes' } }), fact({ id: 4 })]
  assert.deepEqual(counts(facts, {}), { passing: 2, toReview: 2 })
  assert.deepEqual(counts(facts, { 1: { action: 'confirm' }, 2: { action: 'remove' }, 4: { action: 'correct', value: { text: 'mío' } } }), { passing: 3, toReview: 0 })
})

test('lo decidido se ve encima de lo guardado, con lo que decía la hoja', () => {
  assert.deepEqual(shownFact(fact(), { action: 'correct', value: { text: 'Organicé el archivo' } }), { status: 'corrected', value: { text: 'Organicé el archivo' }, before: { text: 'Llevé el archivo' } })
  assert.equal(shownFact(fact(), { action: 'correct', value: { text: 'Llevé el archivo' } }).status, 'confirmed')
  assert.equal(shownFact(fact(), { action: 'remove' }).status, 'removed')
  assert.equal(shownFact(fact({ origin: 'person', status: 'confirmed' }), { action: 'correct', value: { text: 'otro' } }).before, null)
})

test('corregir cambia solo el campo principal y no acepta texto vacío', () => {
  const job = fact({ kind: 'experience', value: { role: 'Auxiliar', organization: 'Norte', startYear: 2021, endYear: null, isCurrent: true } })
  assert.deepEqual(correctedValue(job, '  Coordinación  '), { role: 'Coordinación', organization: 'Norte', startYear: 2021, endYear: null, isCurrent: true })
  assert.equal(correctedValue(job, '   '), null)
  assert.equal(detailText('experience', job.value, 'hoy'), 'Norte · 2021–hoy')
  assert.equal(detailText('education', { kind: 'education', title: 'x', institution: null, year: 2016 }, 'hoy'), '2016')
  assert.equal(detailText('skill', { name: 'SQL', support: 'línea completa de la hoja' }, 'hoy'), '')
})

test('solo se envían los datos decididos, cada uno con su versión', () => {
  assert.deepEqual(changesOf([fact(), fact({ id: 2, version: 4 }), fact({ id: 3 })], { 2: { action: 'remove' }, 3: { action: 'correct', value: { text: 'x' } } }),
    [{ id: 2, expectedVersion: 4, action: 'remove' }, { id: 3, expectedVersion: 1, action: 'correct', value: { text: 'x' } }])
})

test('respuesta perdida: solo se da por guardado si TODOS los cambios están en el servidor', () => {
  const changes = [{ id: 1, expectedVersion: 1, action: 'confirm' }, { id: 2, expectedVersion: 1, action: 'remove' }]
  assert.equal(alreadyApplied([fact({ status: 'confirmed', version: 2 })], changes), true)
  assert.equal(alreadyApplied([fact({ status: 'confirmed', version: 2 }), fact({ id: 2 })], changes), false)
  assert.equal(alreadyApplied([fact()], changes), false)
})

test('una respuesta con otra forma es un error, no una lista vacía', () => {
  assert.equal(parseFacts(null), null)
  assert.equal(parseFacts({ facts: [{ id: 1 }] }), null)
  assert.equal(parseFacts({ facts: [fact({ kind: 'otro' })] }), null)
  assert.equal(parseFacts({ facts: [fact({ value: {} })] }), null)
  assert.deepEqual(parseFacts({ facts: [] }), [])
  assert.equal(parseFacts({ facts: [fact()] }).length, 1)
})

test('textos ES y EN con las mismas claves, sin vacíos, y sin ofrecer «escribir en vez de subir» (no existe)', () => {
  const flat = (value, prefix = '') => Object.entries(value).flatMap(([key, item]) => typeof item === 'string' ? [[prefix + key, item]] : flat(item, `${prefix}${key}.`))
  const es = flat(understoodCopy.es); const en = flat(understoodCopy.en)
  assert.deepEqual(en.map(([key]) => key), es.map(([key]) => key))
  for (const [key, text] of [...es, ...en]) assert.ok(text.trim(), key)
  assert.doesNotMatch(JSON.stringify(understoodCopy), /Escribirlo|contarnos escribiendo|Type it|tell us by typing/i)
})

// ES-543 · etiqueta de origen por línea y aviso de revisión antes de descargar (reglas puras, sin IA ni red).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { originOf, reviewFacts } from '../src/camino/delivery/origins.ts'
import { v2Copy } from '../src/camino/delivery/deliveryV2Copy.ts'

const entry = (dates, sources) => ({ kind: 'entry', title: 'Auxiliar', detail: 'X', dates, emphasis: true, sources })
const doc = (sections, omitted = 0) => ({ lang: 'es', header: { name: 'Ana', headline: null }, sections, counts: { confirmed: 1 }, omitted })
const contact = (email = '', phone = '') => ({ city: '', email, phone, link: '' })

test('origen: hoja de origen, confirmado por la persona y resumen editable', () => {
  assert.equal(originOf('experience', entry('2022', [{ factId: 1, origin: 'resume' }])), 'resume')
  assert.equal(originOf('skill', { kind: 'inline', text: 'Excel', sources: [{ factId: 2, origin: 'person' }] }), 'you') // lo agregó ella
  assert.equal(originOf('achievement', { kind: 'story', title: 'T', lines: [], sources: [{ evidenceId: 7, version: 1, origin: 'talk' }] }), 'you')
  assert.equal(originOf('skill', { kind: 'inline', text: 'Comunicación', sources: [{ skillKey: 'comunicacion', origin: 'map' }] }), 'you')
  assert.equal(originOf('contribution', { kind: 'card', title: 'A', text: 'B', sources: [{ skillKey: 'a', origin: 'map' }, { evidenceId: 1, version: 1, origin: 'map' }] }), 'you')
  const profile = { kind: 'inline', text: 'Frase', generated: true, sources: [{ factId: 1, origin: 'resume' }] }
  assert.equal(originOf('profile', profile), 'summary')
  assert.equal(originOf('profile', profile, true), 'you') // si la editó, es texto suyo
  assert.equal(originOf('experience', entry('', [])), 'you') // sin origen conocido no se presenta como de la hoja
  assert.equal(originOf('skill', { kind: 'inline', text: 'X', sources: [{ factId: 1, origin: 'resume' }, { skillKey: 'k', origin: 'map' }] }), 'you') // mezcla: no todo es de la hoja
})

test('aviso: cuenta lo que hay, no infiere fechas ni bloquea; sin avisos no afirma que esté completa', () => {
  const full = doc([{ key: 'experience', heading: 'E', blocks: [entry('2022 – Actual', [{ factId: 1, origin: 'resume' }])] }, { key: 'education', heading: 'F', blocks: [entry('2016', [{ factId: 2, origin: 'resume' }])] }])
  const ok = reviewFacts({ doc: full, contact: contact('a@b.co'), selection: null, pages: 2, target: 'es', profileOn: true, contribOn: true })
  assert.deepEqual([ok.clean, ok.undated, ok.missing, ok.leftOut], [true, 0, [], 0])
  const bad = reviewFacts({ doc: doc([{ key: 'experience', heading: 'E', blocks: [entry('', [{ factId: 1, origin: 'resume' }]), entry('  ', [{ factId: 3, origin: 'resume' }]), entry('2020', [{ factId: 4, origin: 'resume' }])] }], 3),
    contact: contact(), selection: { facts: [], keywords: [], storiesOmitted: 0, stories: [{ key: 'e1', title: 'a', origin: 'talk', excluded: true }, { key: 'e2', title: 'b', origin: 'talk', excluded: false }] }, pages: 3, target: 'both', profileOn: false, contribOn: false })
  assert.deepEqual([bad.clean, bad.undated, bad.omitted, bad.leftOut, bad.target], [false, 2, 3, 1, 'both'])
  assert.deepEqual(bad.missing, ['contact', 'education', 'pages', 'profileOff', 'contribOff'])
  assert.equal(reviewFacts({ doc: full, contact: contact('', '300'), selection: null, target: 'en', profileOn: true, contribOn: true }).missing.includes('contact'), false) // basta uno de los dos
  assert.equal(reviewFacts({ doc: full, contact: contact(), selection: null, pages: null, target: 'es', profileOn: true, contribOn: true }).missing.includes('pages'), false) // páginas no calculadas: no se avisa
})

test('textos ES y EN completos: mismas claves y ninguna vacía', () => {
  const keys = ['tagResume', 'tagYou', 'tagSummary', 'showOrigins', 'originsNote', 'rvTitle', 'rvLede', 'rvLangH', 'rvDatesH', 'rvContentH', 'rvLang', 'rvOmitted', 'rvUndated', 'rvOrder', 'rvMissing', 'rvLeft', 'rvNone']
  for (const k of keys) { assert.ok(k in v2Copy.es && k in v2Copy.en, k); assert.notEqual(v2Copy.es[k], v2Copy.en[k], k) }
  assert.deepEqual(Object.keys(v2Copy.es.rvMissing).sort(), Object.keys(v2Copy.en.rvMissing).sort())
  assert.deepEqual(Object.keys(v2Copy.es.rvLang), ['es', 'en', 'both'])
  assert.equal(v2Copy.es.rvUndated(1), '1 experiencia sin fechas.'); assert.equal(v2Copy.en.rvLeft(2), '2 achievements left out.')
  assert.equal(/(?:respald)/i.test(JSON.stringify(v2Copy.es)), false)
})

// ES-493: Entrega v2 (pantalla). Lectura enriquecida solo detrás de `enriched`, propuesta de traducción, estados por código de error y desactualización. Sin red ni IA.
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseDelivery } from '../src/camino/delivery/deliveryApi.ts'
import { parseProposal, failureOf, fingerprint, reviewedItems, maxChars } from '../src/camino/delivery/deliveryTranslation.ts'

const counts = { confirmed: 1, pending: 0, needsReview: 0 }
const fact = [{ factId: 1, origin: 'resume' }]
const v1 = { state: 'ready', lang: 'es', counts, document: { omitted: 0, header: { name: 'Ana', headline: { text: 'Auxiliar', sources: fact } }, sections: [
  { key: 'experience', heading: 'Experiencia', blocks: [{ kind: 'entry', title: 'Auxiliar', detail: 'X', dates: '2022', emphasis: true, sources: fact }] }] } }
const v2 = structuredClone(v1)
v2.document.counts = { confirmed: 1, achievements: 1, achievementsOmitted: 0, skills: 1, contributions: 1 }
v2.document.sections.unshift({ key: 'profile', heading: 'Perfil profesional', blocks: [{ kind: 'inline', text: 'Auxiliar', generated: true, sources: [...fact, { skillKey: 'organizacion', origin: 'map' }] }] })
v2.document.sections.push(
  { key: 'achievement', heading: 'Logros', blocks: [{ kind: 'story', title: 'Armé un calendario', lines: ['Todos lo usaron'], sources: [{ evidenceId: 7, version: 1, origin: 'talk' }] }] },
  { key: 'skill', heading: 'Competencias', blocks: [{ kind: 'inline', heading: 'Gestión', text: 'Organización', sources: [{ skillKey: 'organizacion', origin: 'map' }] }] },
  { key: 'contribution', heading: 'Qué puedo aportar', blocks: [{ kind: 'card', title: 'Organización', text: 'Armé un calendario', sources: [{ skillKey: 'organizacion', origin: 'map' }, { evidenceId: 7, version: 1, origin: 'talk' }] }] })

test('ES-493: la lectura de ES-471 no cambia', () => {
  const d = parseDelivery(v1, 'es')
  assert.equal(d.state, 'ready'); assert.deepEqual(d.document.counts, { confirmed: 1 })
})

test('ES-493: los orígenes y bloques nuevos solo se aceptan con enriched', () => {
  assert.throws(() => parseDelivery(v2, 'es'), { status: 502 })
  const d = parseDelivery(v2, 'es', { enriched: true })
  assert.equal(d.document.sections.map(s => s.key).join(), 'profile,experience,achievement,skill,contribution')
  assert.deepEqual(d.document.counts, { confirmed: 1, achievements: 1, achievementsOmitted: 0, skills: 1, contributions: 1 })
  // v1 también se lee con enriched (sin las secciones nuevas)
  assert.equal(parseDelivery(v1, 'es', { enriched: true }).state, 'ready')
})

test('ES-493: una forma rara es error aunque venga con enriched; nunca se inventa contenido', () => {
  const bad = (edit) => { const c = structuredClone(v2); edit(c); return c }
  for (const c of [
    bad(c => { c.document.sections[2].blocks[0].lines = [3] }),
    bad(c => { c.document.sections[2].blocks[0].sources = [{ evidenceId: 7, origin: 'talk' }] }),
    bad(c => { c.document.sections[2].blocks[0].sources = [{ evidenceId: 7, version: 1, origin: 'chat' }] }),
    bad(c => { c.document.sections[3].blocks[0].sources = [{ skillKey: '', origin: 'map' }] }),
    bad(c => { c.document.sections[3].blocks[0].heading = 5 }),
    bad(c => { c.document.counts.skills = -1 }),
    bad(c => { c.document.sections[4].blocks[0].kind = 'otra' }),
    bad(c => { c.document.sections[2].blocks[0].sources = [] }),
  ]) assert.throws(() => parseDelivery(c, 'es', { enriched: true }), { status: 502 })
})

const proposal = { sourceHash: 'abc', sourceLang: 'es', targetLang: 'en', items: [{ id: 'a', original: 'Armé', translation: 'I built' }, { id: 'b', original: 'Hice', translation: 'I did' }] }
test('ES-493: la propuesta de traducción se lee estricta', () => {
  assert.deepEqual(parseProposal(proposal, 'es', 'en').items.length, 2)
  for (const bad of [null, {}, { ...proposal, items: [] }, { ...proposal, sourceHash: '' }, { ...proposal, targetLang: 'es' },
    { ...proposal, items: [proposal.items[0], proposal.items[0]] }, { ...proposal, items: [{ id: 'a', original: 'x', translation: ' ' }] }, { ...proposal, items: [{ id: 'a', original: 'x' }] },
    { ...proposal, items: Array.from({ length: 121 }, (_, i) => ({ id: `i${i}`, original: 'x', translation: 'y' })) }]) assert.throws(() => parseProposal(bad, 'es', 'en'), { status: 502 })
})

test('ES-493: cada código del servidor cae en el estado de la maqueta que le toca', () => {
  const cases = [[429, 'ai_budget_exhausted', 'limit'], [503, 'ai_budget_not_configured', 'unavailable'], [429, 'rate_limited', 'rate'], [429, '', 'rate'],
    [422, 'translation_too_long', 'tooLong'], [422, 'nothing_to_translate', 'nothing'], [409, 'source_changed', 'stale'], [409, 'nothing_confirmed', 'empty'],
    [502, 'provider_unavailable', 'failed'], [502, 'invalid_model_output', 'failed'], [503, 'delivery_unavailable', 'failed'], [0, '', 'failed'], [418, 'otro', 'failed']]
  for (const [status, code, want] of cases) assert.equal(failureOf(status, code), want, `${status} ${code}`)
})

test('ES-493: la huella cambia si cambia lo que entra, no el orden', () => {
  const base = { enriched: true, excluded: ['f1', 'e2'], sourceLang: 'es', targetLang: 'en' }
  assert.equal(fingerprint(base), fingerprint({ ...base, excluded: ['e2', 'f1'] }))
  for (const other of [{ excluded: ['f1'] }, { enriched: false }, { targetLang: 'es' }]) assert.notEqual(fingerprint(base), fingerprint({ ...base, ...other }))
})

test('ES-493: lo revisado manda sobre la propuesta; vacío deja el original; el tope es el del servidor', () => {
  assert.deepEqual(reviewedItems(proposal, { a: '  I made  ', b: '' }), [{ id: 'a', text: 'I made' }, { id: 'b', text: '' }])
  assert.deepEqual(reviewedItems(proposal, {}), [{ id: 'a', text: 'I built' }, { id: 'b', text: 'I did' }])
  assert.equal(maxChars('x'.repeat(10)), 65); assert.equal(maxChars('x'.repeat(2000)), 1000)
})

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
v2.selection = { facts: [{ key: 'f1', section: 'experience', label: 'Auxiliar', excluded: false }], stories: [{ key: 'e7', title: 'Armé un calendario', origin: 'talk', excluded: false }], keywords: [], storiesOmitted: 0 }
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
  assert.equal(parseDelivery({ ...v1, selection: v2.selection }, 'es', { enriched: true }).state, 'ready')
  assert.throws(() => parseDelivery(v1, 'es', { enriched: true }), { status: 502 }) // enriched siempre trae selection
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

import { applyTexts, textsOf, profileSentence } from '../src/camino/delivery/deliveryTranslation.ts'
import { parseSelection, pdfBody } from '../src/camino/delivery/deliveryApi.ts'
test('ES-493: el texto traducido llega a títulos, líneas, titular, tarjetas y perfil generado; empresa y años no', () => {
  const doc = parseDelivery(v2, 'es', { enriched: true }).document; doc.lang = 'en'
  doc.header.headline = { text: 'Auxiliar', sources: [{ factId: 1, origin: 'resume' }] }
  doc.sections[0].blocks[0].parts = { role: 'Auxiliar', organization: 'X', years: '2022', skills: [] }
  const out = applyTexts(doc, new Map([['f1t', 'Assistant'], ['e7t', 'I built a calendar'], ['e7l0', 'Everyone used it'], ['c7_0a1b2c3d', 'I built a calendar']])) // ES-537: el texto de la tarjeta se traduce por su cuenta (c{evidencia}_{huella})
  const find = k => out.sections.find(s => s.key === k).blocks[0]
  assert.equal(find('experience').title, 'Assistant'); assert.equal(find('experience').detail, 'X'); assert.equal(find('experience').dates, '2022')
  assert.equal(out.header.headline.text, 'Assistant')
  assert.equal(find('achievement').title, 'I built a calendar'); assert.deepEqual(find('achievement').lines, ['Everyone used it'])
  assert.equal(find('contribution').text, 'I built a calendar')
  assert.equal(find('profile').text, 'Assistant with experience at X (2022).')
  assert.equal(doc.sections[1].blocks[0].title, 'Auxiliar') // el original no se toca
  assert.equal(profileSentence('es', { role: 'A', organization: '', years: '', skills: ['B', 'C'] }), 'A. Capacidades: B, C.')
  assert.equal(textsOf(proposal, { a: 'I made', b: '' }).size, 1)
})
test('ES-493: la selección de ES-494 se lee estricta y el cuerpo del PDF solo suma lo de la v2 cuando es enriquecido', () => {
  const sel = { facts: [{ key: 'f1', section: 'experience', label: 'Auxiliar', excluded: false }], stories: [{ key: 'e7', title: 'Calendario', origin: 'talk', excluded: true }],
    keywords: [{ key: 'korganizacion', label: 'Organización', territory: { id: 't', label: 'Gestión' }, backers: [{ key: 'e7', title: 'Calendario', origin: 'talk' }], backerCount: 1, level: 3, excluded: true, withoutBacking: true }], storiesOmitted: 0 }
  assert.equal(parseSelection(sel).keywords[0].withoutBacking, true)
  for (const bad of [null, { ...sel, facts: [{ ...sel.facts[0], key: 'x1' }] }, { ...sel, stories: [{ ...sel.stories[0], key: 'f7' }] }, { ...sel, keywords: [{ ...sel.keywords[0], level: 9 }] },
    { ...sel, keywords: [{ ...sel.keywords[0], key: 'k' }] }, { ...sel, facts: [sel.facts[0], sel.facts[0]] }, { ...sel, storiesOmitted: -1 }]) assert.throws(() => parseSelection(bad), { status: 502 })
  assert.deepEqual(pdfBody('es', { city: '', email: '', phone: '', link: '' }), { lang: 'es', contact: {} })
  const b = pdfBody('en', { city: 'Bogotá', email: '', phone: '', link: '' }, { enriched: true, exclude: ['f2', 'e1'], profile: { include: false }, contributions: { include: true } })
  assert.deepEqual([b.enriched, b.exclude, b.profile, b.contributions, b.contact], [true, ['e1', 'f2'], { include: false }, { include: true }, { city: 'Bogotá' }])
})

// ES-498 (pulido tras QA de ES-493)
import { readFileSync } from 'node:fs'
import { v2Copy } from '../src/camino/delivery/deliveryV2Copy.ts'
const src = (f) => readFileSync(new URL('../src/camino/delivery/' + f, import.meta.url), 'utf8')
test('ES-498 (QA2-543-02): Competencias y Vista previa tienen su propio título de error, en ES y EN', () => {
  for (const lang of ['es', 'en']) { assert.ok(v2Copy[lang].errKw && v2Copy[lang].errPv); assert.notEqual(v2Copy[lang].errKw, v2Copy[lang].errorTitle); assert.notEqual(v2Copy[lang].errPv, v2Copy[lang].errKw) }
  assert.match(src('parts/shared.tsx'), /title === 'kw' \? l\.errKw : title === 'pv' \? l\.errPv : l\.errorTitle/)
})
test('ES-498 (QA2-543-03): el éxito de la descarga se limpia al cambiar qué entra, el perfil o las tarjetas', () => {
  assert.match(src('deliveryStore.tsx'), /setDownload\(d => \(d\.status === 'done' \? \{ status: 'idle' \} : d\)\)\n?.*\[exclude, profileOn, contribOn, profileText\]|\[exclude, profileOn, contribOn, profileText\]\)/)
})
test('ES-498 (QA2-543-04): con la traducción pendiente, revisarla es lo principal y traducir otra vez pasa a discreto', () => {
  const page = src('parts/DownloadPage.tsx')
  assert.match(page, /variant=\{s\.trState === 'pending' \? 'quiet' : 'primary'\}/)
  assert.match(page, /s\.outLang === 'en' && s\.trState === 'pending' \? 'secondary' : 'primary'/)
  assert.match(page, /trState === 'pending' && <CaminoButton to=\{`\$\{BASE\}\/traduccion`\}>\{l\.reviewIt\}/)
})

// «Los dos» idiomas (2 PDF): dos llamadas independientes a resume.pdf, una por idioma
test('Los dos: cada PDF se pide con su idioma y solo el inglés lleva la traducción revisada', () => {
  const store = src('deliveryStore.tsx'); const page = src('parts/DownloadPage.tsx')
  assert.match(store, /if \(lang === 'en' && tr\.proposal\) out\.translation/)
  assert.match(store, /downloadResume\(lang, contact, extrasFor\(lang\)\)/)
  assert.match(store, /canDownloadLang = useCallback\(\(lang: DeliveryLang\) => entryConfirmed && \(lang === 'es' \|\| trState === 'approved'\)/) // ES-553: además exige confirmar lo que entra
  assert.match(page, /void s\.run\('es'\)/); assert.match(page, /void s\.run\('en'\)/)
  assert.match(page, /disabled=\{!s\.canDownloadLang\('en'\) \|\| busy\}/)
})
test('Los dos: textos ES/EN completos y un fallo no sugiere que el otro archivo se deshizo', () => {
  for (const lang of ['es', 'en']) { const c = v2Copy[lang]; for (const k of ['onlyBoth', 'fileBoth', 'dlEs', 'dlEn', 'dlEsAgain', 'dlEnAgain', 'fileDoneBody', 'fileFailBody', 'bothNote']) assert.ok(c[k], k); assert.match(c.fileDone('x.pdf'), /x\.pdf/); assert.match(c.fileFail('x.pdf'), /x\.pdf/) }
  assert.match(v2Copy.es.fileFailBody, /sigue descargado/); assert.match(v2Copy.en.fileFailBody, /stays downloaded/)
})

// ES-470: «Ver respaldos» y «Confirmar respaldos». Forma de la respuesta del servidor, frases de cada nivel, textos ES/EN completos y que las pantallas no calculen ni llamen a la IA.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseBackings, parseDraft } from '../src/skill-map/backings/backingsApi.ts'
import { backingsCopy, fill } from '../src/skill-map/backings/backingsCopy.ts'
import { confirmLabel, dateText, ledeFor, levelText, proposalName, showLeadership, showNeedLevel4, skillName } from '../src/skill-map/backings/backingsView.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const item = (id, extra = {}) => ({ evidenceId: id, version: 1, source: 'conversation', date: '2026-11-14T10:00:00.000Z', sentence: 'Escribía a proveedores.', quote: 'Escribía cada semana.', saysWhatYouDid: true, experienceId: id, ...extra })
const view = (backings, extra = {}) => ({ skillKey: 'comunicacion', level: 3, ceiling: { max: 3, distinct: backings.length }, leadsDeclared: false, backings, ...extra })

test('ES-470: parseBackings acepta la forma del servidor y rechaza lo que no encaja', () => {
  const ok = parseBackings(view([item(1), item(2, { quote: null, date: null, source: 'direct' })]))
  assert.equal(ok.backings.length, 2); assert.equal(ok.level, 3); assert.equal(ok.backings[1].quote, null)
  assert.equal(parseBackings(view([], { level: null })).level, null)
  assert.equal(parseBackings(view([], { level: 7 })).level, null, 'un nivel fuera de 1 a 4 nunca se dibuja')
  for (const broken of [null, [], { skillKey: 'x' }, view([item(1, { source: 'otro' })]), view([item(1, { sentence: 5 })]), view([item(1, { evidenceId: 'a' })]), { ...view([]), leadsDeclared: 'sí' }, { ...view([]), ceiling: {} }]) {
    assert.throws(() => parseBackings(broken), /Space request failed/)
  }
})

test('ES-470: parseDraft lee el borrador y no inventa etiquetas', () => {
  const draft = parseDraft({ proposals: [{ skillKey: 'comunicacion', label: { es: 'Comunicación', en: 'Communication' }, sentence: 'Frase', quote: null }], expiresAt: '2026-12-26T00:00:00.000Z' })
  assert.equal(draft.proposals.length, 1); assert.equal(draft.proposals[0].quote, null)
  assert.deepEqual(parseDraft({ proposals: [], expiresAt: null }), { proposals: [], expiresAt: null })
  assert.deepEqual(parseDraft({ proposals: [{ skillKey: 'a', label: 'texto', sentence: 's', quote: null }], expiresAt: null }).proposals[0].label, {})
  for (const broken of [null, {}, { proposals: [{ skillKey: 'a' }], expiresAt: null }, { proposals: [], expiresAt: 5 }]) assert.throws(() => parseDraft(broken), /Space request failed/)
})

test('ES-470: la frase de cada nivel sale del techo que calculó el servidor (no se recalcula en la pantalla)', () => {
  for (const lang of ['es', 'en']) {
    const c = backingsCopy[lang]
    assert.equal(ledeFor(c, view([item(1)], { ceiling: { max: 1, distinct: 1 } })), c.ledeL1)
    assert.equal(ledeFor(c, view([item(1)], { ceiling: { max: 2, distinct: 1 } })), c.ledeL2)
    assert.equal(ledeFor(c, view([item(1), item(2)], { ceiling: { max: 3, distinct: 2 } })), fill(c.ledeL3, { n: 2 }))
    assert.equal(ledeFor(c, view([item(1), item(2), item(3)], { ceiling: { max: 3, distinct: 3 } })), fill(c.ledeL3NeedsLead, { n: 3 }))
    assert.equal(ledeFor(c, view([item(1), item(2), item(3)], { ceiling: { max: 4, distinct: 3 }, leadsDeclared: true, level: 4 })), fill(c.ledeL4, { n: 3 }))
    assert.doesNotMatch(c.ledeL4, /certific[ao]s? (tu|que)|garantiz|empleab/i)
  }
})

test('ES-470: la declaración de liderazgo solo se ofrece con 3 respaldos distintos o si ya está dicha; «sin evidencia» nunca es un 0', () => {
  assert.equal(showLeadership(view([item(1), item(2)], { ceiling: { max: 3, distinct: 2 } })), false)
  assert.equal(showNeedLevel4(view([item(1), item(2)], { ceiling: { max: 3, distinct: 2 } })), true)
  assert.equal(showLeadership(view([item(1), item(2), item(3)], { ceiling: { max: 3, distinct: 3 } })), true)
  assert.equal(showLeadership(view([item(1)], { leadsDeclared: true })), true)
  assert.equal(showNeedLevel4(view([], { level: null })), false)
  for (const lang of ['es', 'en']) { const c = backingsCopy[lang]; assert.equal(levelText(c, null), c.noEvidence); assert.doesNotMatch(levelText(c, null), /\b0\b/); assert.equal(levelText(c, 2), fill(c.levelOf, { n: 2 })) }
})

test('ES-470: textos ES y EN con las mismas claves, sin huecos y sin lenguaje clínico ni promesas', () => {
  assert.deepEqual(Object.keys(backingsCopy.es).sort(), Object.keys(backingsCopy.en).sort())
  for (const lang of ['es', 'en']) for (const [key, value] of Object.entries(backingsCopy[lang])) {
    assert.ok(typeof value === 'string' && value.trim().length > 0, `${lang}.${key}`)
    assert.doesNotMatch(value, /diagn[oó]stic|terap[ií]a cl|prescrib|te garantiz|garantiza|guarantee|diagnos/i, `${lang}.${key}`)
    assert.deepEqual([...value.matchAll(/\{(\w+)\}/g)].map(m => m[1]).filter(name => !['n', 'name', 'level', 'date', 'total'].includes(name)), [], `${lang}.${key}: marcador desconocido`)
  }
  assert.equal(confirmLabel(backingsCopy.es, 1), 'Confirmar 1 ejemplo de tu trabajo'); assert.equal(confirmLabel(backingsCopy.en, 3), 'Confirm 3 examples of your work')
})

test('ES-470: nombres y fechas en el idioma activo; sin etiqueta no se inventa una', () => {
  assert.equal(skillName({ es: 'Comunicación', en: 'Communication' }, 'en'), 'Communication')
  assert.equal(skillName({ es: 'Comunicación' }, 'en'), 'Comunicación')
  assert.equal(skillName(undefined, 'es'), '')
  const catalog = new Map([['a', { es: 'Alfa', en: 'Alpha' }]])
  assert.equal(proposalName({ skillKey: 'a', label: {}, sentence: '', quote: null }, catalog, 'en'), 'Alpha')
  assert.equal(proposalName({ skillKey: 'zzz', label: {}, sentence: '', quote: null }, catalog, 'es'), '')
  assert.match(dateText('2026-11-14T12:00:00.000Z', 'es'), /2026/); assert.equal(dateText(null, 'es'), ''); assert.equal(dateText('no es fecha', 'en'), '')
})

test('ES-470: las pantallas solo usan rutas sin IA, no calculan niveles y están registradas', () => {
  const api = read('../src/skill-map/backings/backingsApi.ts')
  const pages = read('../src/skill-map/backings/BackingsPage.tsx') + read('../src/skill-map/backings/ConfirmPage.tsx')
  assert.doesNotMatch(api, /backing\/proposals|\/build|proposals\/confirm|\/self['"`]/, 'ninguna ruta que llame a la IA ni escriba una autoevaluación')
  assert.match(api, /backing\/draft/); assert.match(api, /fromDraft: true/); assert.doesNotMatch(api.split('confirmDraft')[1] ?? '', /recalculate/, 'el servidor recalcula al confirmar; la pantalla no encadena nada')
  assert.doesNotMatch(pages, /ceilingFrom|Math\.(min|max)\(.*level|dangerouslySetInnerHTML|innerHTML/, 'el nivel lo calcula el servidor; nada de HTML crudo')
  const app = read('../src/App.tsx')
  assert.match(app, /path="\/app\/skill-map\/respaldos\/:skillKey"/); assert.match(app, /path="\/app\/skill-map\/confirmar"/)
  assert.match(read('../src/skill-map/backings/backingsView.ts'), /MAP_ROUTE = '\/app\/skill-map'/)
})

test('ES-470: «Corregir» usa PATCH con un requestId por frase y no llama a la IA', () => {
  const api = read('../src/skill-map/backings/backingsApi.ts')
  const page = read('../src/skill-map/backings/BackingsPage.tsx')
  assert.match(api, /method: 'PATCH'/); assert.match(api, /sentence, requestId/)
  assert.match(page, /attempt\.current\.text !== sentence/, 'otro texto = otro requestId (el servidor repite la respuesta del mismo)')
  assert.match(page, /disabled=\{empty\}/, 'no se guarda una frase vacía')
  assert.doesNotMatch(api, /backing\/proposals|\/build/)
})

test('ES-470: el CSS usa solo los tokens del camino (sin colores propios)', () => {
  const css = read('../src/skill-map/backings/backings.css')
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-fA-F]{3,8}\b|rgba?\(/, 'sin colores literales')
  for (const token of ['--v7-ind', '--v7-line', '--v7-card', '--elv-control']) assert.ok(css.includes(token), token)
})

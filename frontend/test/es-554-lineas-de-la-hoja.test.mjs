// ES-554: las líneas de cada experiencia y el resumen de la hoja, en «Lo que entendimos» y en la Entrega. Sin navegador ni red.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { correctedValue, counts, isLine, maxOf, parseFacts, shownFact } from '../src/camino/understood/understoodLogic.ts'
import { understoodCopy } from '../src/camino/understood/understoodCopy.ts'
import { parseDelivery } from '../src/camino/delivery/deliveryApi.ts'
import { applyTexts } from '../src/camino/delivery/deliveryTranslation.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const fact = (over = {}) => ({ id: 1, kind: 'achievement', origin: 'resume', status: 'suggested', value: { text: 'Lideré un equipo de 5 personas', experienceId: 10 }, original: null, version: 1, ...over })

test('una línea ligada se reconoce, va dentro de su experiencia y tiene tope de 300; el resumen se lee como dato', () => {
  assert.equal(isLine(fact()), true); assert.equal(isLine(fact({ value: { text: 'Logro suelto' } })), false)
  assert.equal(maxOf(fact()), 300); assert.equal(maxOf(fact({ value: { text: 'suelto' } })), 500)
  assert.deepEqual(correctedValue(fact(), '  Lideré a 5  '), { text: 'Lideré a 5', experienceId: 10 }, 'corregir conserva el vínculo')
  const facts = parseFacts({ facts: [fact(), { ...fact({ id: 2, kind: 'summary', value: { text: 'Resumen de la hoja' } }) }] })
  assert.equal(facts?.length, 2); assert.equal(facts?.[1].kind, 'summary')
  assert.deepEqual(counts(facts, { 1: { action: 'confirm' } }), { passing: 1, toReview: 1 })
  assert.equal(shownFact(fact(), { action: 'remove' }).status, 'removed')
})

test('los textos nuevos existen en ES y EN con el mismo contenido de claves', () => {
  for (const k of ['linesTitle', 'linesNote', 'confirmLines', 'noLinesYet', 'noLinesAction']) { assert.ok(understoodCopy.es[k].length > 5, k); assert.ok(understoodCopy.en[k].length > 5, k) }
  assert.ok(understoodCopy.es.kinds.summary && understoodCopy.en.kinds.summary && understoodCopy.es.kinds.line && understoodCopy.en.kinds.line)
  assert.match(understoodCopy.es.linesNote, /solo salen en la tuya cuando las confirmas/); assert.match(understoodCopy.en.linesNote, /only appear in yours once you confirm them/)
})

test('la pantalla anida las líneas bajo su experiencia, con «Confirmar todas», nada suelto y sin tokens nuevos', () => {
  const page = read('../src/camino/understood/UnderstoodPage.tsx'); const css = read('../src/camino/understood/understood.css')
  assert.match(page, /const topLevel = facts\.filter\(fact => !isLine\(fact\)\)/, 'las líneas no se listan sueltas')
  assert.match(page, /linesOf\(fact\.id\)/); assert.match(page, /l\.confirmLines/); assert.match(page, /aria-label=\{`\$\{l\.linesTitle\}: /)
  assert.match(page, /<Link to=\{UPLOAD_PATH\}>/, 'la re-subida usa la ruta que ya existe')
  assert.match(css, /\.cm-lines \{[^}]*border-left: 2px solid var\(--v7-line\)/); assert.doesNotMatch(css.slice(css.indexOf('ES-554')), /#[0-9a-f]{3,6}\b/i, 'solo tokens v7')
})

const SRC = { factId: 3, origin: 'resume' }
const doc = (blocks) => ({ lang: 'es', header: { name: 'Ana', headline: null }, sections: [{ key: 'experience', heading: 'Experiencia profesional', blocks }], counts: { confirmed: 2 }, omitted: 0 })
const entry = { kind: 'entry', title: 'Support Lead', detail: 'Acme', dates: '2020–2023', emphasis: true, lines: [{ text: 'Lideré un equipo de 5 personas', sources: [{ factId: 4, origin: 'resume' }] }], sources: [{ factId: 3, origin: 'resume' }, { factId: 4, origin: 'resume' }] }

test('la Entrega acepta líneas bajo la experiencia (con y sin respaldo del Mapa) y rechaza una forma rota', () => {
  const body = (blocks) => ({ state: 'ready', lang: 'es', document: doc(blocks), counts: { confirmed: 2, pending: 0, needsReview: 0 }, selection: { facts: [], stories: [], keywords: [], storiesOmitted: 0 } })
  assert.equal(parseDelivery(body([entry]), 'es').document.sections[0].blocks[0].lines.length, 1)
  assert.equal(parseDelivery(body([entry]), 'es', { enriched: true }).document.sections[0].blocks[0].lines[0].text, 'Lideré un equipo de 5 personas')
  assert.throws(() => parseDelivery(body([{ ...entry, lines: [{ text: 5, sources: [SRC] }] }]), 'es'))
  assert.throws(() => parseDelivery(body([{ ...entry, lines: [{ text: 'x', sources: [] }] }]), 'es'))
})

test('traducción: las líneas y el resumen se aplican por el id de su dato; lo que no viene queda en su idioma', () => {
  const profile = { key: 'profile', heading: 'Perfil profesional', blocks: [{ kind: 'inline', text: 'Analista de soporte.', fromSummary: true, sources: [{ factId: 8, origin: 'resume' }, { factId: 3, origin: 'resume' }] }] }
  const d = { ...doc([entry]), sections: [profile, ...doc([entry]).sections] }
  const out = applyTexts(d, new Map([['f4t', 'Led a team of 5 people'], ['f8t', 'Support analyst.']]))
  assert.equal(out.sections[1].blocks[0].lines[0].text, 'Led a team of 5 people'); assert.equal(out.sections[0].blocks[0].text, 'Support analyst.')
  assert.equal(d.sections[1].blocks[0].lines[0].text, 'Lideré un equipo de 5 personas', 'el original no se toca')
  assert.equal(applyTexts(d, new Map()).sections[1].blocks[0].lines[0].text, 'Lideré un equipo de 5 personas')
})

test('la vista previa pinta las líneas bajo el cargo', () => {
  const shared = read('../src/camino/delivery/parts/shared.tsx')
  assert.match(shared, /b\.lines && b\.lines\.length > 0 && <ul>\{b\.lines\.map/)
})

test('QA2-554-A1: el enlace «Subir mi hoja otra vez» dentro del párrafo va subrayado (regla común, no solo color)', () => {
  const css = read('../src/camino/camino.css')
  assert.match(css, /\.cm-page p a:not\(\.cm-btn\) \{ text-decoration: underline;/)
  assert.match(read('../src/camino/understood/UnderstoodPage.tsx'), /<p className="cm-item__origin cm-lines__note">[^\n]*<Link to=\{UPLOAD_PATH\}>/)
})

test('ES-555: la vista previa aplica la traducción de competencias e idiomas por tramos y respeta lo que la persona editó', () => {
  const src = read('../src/camino/delivery/deliveryTranslation.ts')
  assert.match(src, /section\.key === 'skill' \|\| section\.key === 'language'/)
  assert.match(src, /listChunks\(block\.text\)\.map\(\(chunk, k\) => texts\.get\(`\$\{id\}L\$\{k\}`\) \?\? chunk\)\.join\(' · '\)/)
  assert.match(src, /> 600/)
})

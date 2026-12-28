// ES-544 · «Competencias clave»: cargo que busca la persona y términos del cargo que ella marca. Forma de la respuesta, contratos de la pantalla y textos ES/EN (sin navegador, sin red, sin IA).
// La prueba real con PostgreSQL + HTTP vive en backend/test/integration/es-544-postgres.cjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseDelivery } from '../src/camino/delivery/deliveryApi.ts'
import { v2Copy } from '../src/camino/delivery/deliveryV2Copy.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const fact = [{ factId: 1, origin: 'resume' }]
const counts = { confirmed: 1, pending: 0, needsReview: 0 }
const base = () => ({ state: 'ready', lang: 'es', counts, selection: { facts: [], stories: [], keywords: [], storiesOmitted: 0 }, document: { omitted: 0, counts: { confirmed: 1 }, header: { name: 'Ana', headline: { text: 'Auxiliar', sources: fact } }, sections: [
  { key: 'skill', heading: 'Competencias clave', blocks: [{ kind: 'inline', heading: 'Términos del cargo', text: 'Análisis de datos · Power BI', sources: [{ term: 'catalog:o:c', origin: 'catalog' }, { term: 'own:1', origin: 'person' }] }] }] } })

test('ES-544: el objetivo y los términos con origen se aceptan solo con enriched', () => {
  const v = base(); v.document.header.objective = { label: 'Objetivo profesional', text: 'Analista de datos' }
  const d = parseDelivery(v, 'es', { enriched: true })
  assert.deepEqual(d.document.header.objective, { label: 'Objetivo profesional', text: 'Analista de datos' })
  assert.equal(d.document.sections[0].blocks[0].sources.length, 2)
  assert.throws(() => parseDelivery(v, 'es'), 'sin enriched el contrato de ES-471 no cambia')
  assert.equal(parseDelivery(base(), 'es', { enriched: true }).document.header.objective, undefined)
})

test('ES-544: formas raras del objetivo o del origen del término son error (nunca se inventa)', () => {
  for (const objective of [null, 'x', { label: 5, text: 'a' }, { label: 'a' }]) { const v = base(); v.document.header.objective = objective; assert.throws(() => parseDelivery(v, 'es', { enriched: true }), JSON.stringify(objective)) }
  for (const source of [{ term: '', origin: 'catalog' }, { term: 'x', origin: 'talk' }, { term: 5, origin: 'person' }, { origin: 'person' }]) {
    const v = base(); v.document.sections[0].blocks[0].sources = [source]; assert.throws(() => parseDelivery(v, 'es', { enriched: true }), JSON.stringify(source))
  }
})

test('ES-544: la pantalla guarda con la selección, valida longitudes y no promete pasar filtros', () => {
  const store = read('../src/camino/delivery/deliveryStore.tsx')
  assert.match(store, /saveSelection\(sent, shown, undefined, keepalive, withTerms \? sentTerms : undefined\)/)
  assert.match(store, /if \(termsDirty\.current\) throw new SpaceError\(0, 'save_failed'\)/) // no se descarga con términos sin guardar
  assert.match(store, /selLoad, termsVersion\]\)/) // la vista previa se relee cuando lo guardado cambió
  const ui = read('../src/camino/delivery/parts/RoleTerms.tsx')
  assert.match(ui, /MAX_ROLE = 80/); assert.match(ui, /MAX_TERM = 60/); assert.match(ui, /MAX_OWN = 10/)
  assert.match(ui, /<fieldset/); assert.match(ui, /<legend/); assert.match(ui, /aria-describedby/); assert.match(ui, /role="alert"/)
  assert.match(ui, /type="radio"/); assert.match(ui, /<select/)
  assert.match(ui, /checked=\{picked\.has\(c\.id\)\}/) // los del catálogo se ofrecen SIN marcar: solo están marcados los que la persona guardó
  assert.doesNotMatch(ui, /useEffect\(\(\) => \{[^}]*setTerms/) // nada se marca por su cuenta
  const api = read('../src/camino/delivery/deliveryApi.ts')
  assert.match(api, /terms && \(terms\.role \|\| terms\.items\.length > 0\) \? terms : null/)
})

test('ES-544: textos ES/EN completos, con el mismo juego de claves y la nota de filtros', () => {
  const keys = Object.keys(v2Copy.es).filter(k => /^(role|terms)/.test(k))
  assert.ok(keys.length >= 20)
  assert.deepEqual(Object.keys(v2Copy.en).filter(k => /^(role|terms)/.test(k)).sort(), keys.sort())
  for (const lang of ['es', 'en']) for (const k of keys) { const v = v2Copy[lang][k]; assert.ok(typeof v === 'function' ? String(v(3 === 3 ? 'x' : 0)).length > 0 : v.trim().length > 0, `${lang}.${k}`) }
  assert.equal(v2Copy.es.roleView('Analista de datos'), 'Objetivo profesional: Analista de datos')
  assert.equal(v2Copy.en.roleView('Data analyst'), 'Professional objective: Data analyst')
  assert.match(v2Copy.es.termsNote, /varían por empresa/); assert.match(v2Copy.en.termsNote, /vary by company/)
  for (const lang of ['es', 'en']) assert.doesNotMatch(JSON.stringify([v2Copy[lang].termsNote, v2Copy[lang].termsHint]), /garantiz|guarantee|asegura|ensure|pasar|pass/i)
})

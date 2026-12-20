// ES-497: cableado de «Tu mapa» al servidor de respaldos (contrato ES-470, comentario 13322). Se ejecuta el TS de producción.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const read = f => readFileSync(new URL(f, import.meta.url), 'utf8')
const moduleUrl = (file, replace = []) => {
  let source = read(file)
  for (const [a, b] of replace) source = source.replace(a, b)
  const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText
  return 'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
}
const api = await import(moduleUrl('../src/skill-map/screen/mapServerApi.ts'))
const model = await import(moduleUrl('../src/skill-map/model.ts'))
const copyUrl = moduleUrl('../src/skill-map/screen/mapCopy.ts')
const { mapCopy } = await import(copyUrl)
const radarUrl = moduleUrl('../src/skill-map/radar.ts', [["from './model'", `from '${moduleUrl('../src/skill-map/model.ts')}'`]])
const view = await import(moduleUrl('../src/skill-map/screen/mapView.ts', [["from '../radar'", `from '${radarUrl}'`], ["from './mapCopy'", `from '${copyUrl}'`]]))

const track = (level, n) => ({ level, state: 'initial', stale: false, catalogOutdated: false, confidence: 'low', confidenceReason: { es: 'x' }, evidenceCount: n, authoring: 'person', rationale: null, needsReview: false })
const skill = (key, self, extra = {}) => ({ skillKey: key, type: 'transversal', labels: { es: key }, rubric: { levels: { 1: { es: 'a' }, 2: { es: 'b' }, 3: { es: 'c' }, 4: { es: 'd' } }, source: 's', verifiedAt: '2026-01-01T00:00:00Z' }, self, review: null, state: 'initial', ...extra })

test('ES-497 el borrador: la cuenta es proposals.length; otra forma = null (no se inventa)', () => {
  assert.equal(api.parseDraftCount({ proposals: [{}, {}], expiresAt: '2026-12-26T00:00:00Z' }), 2)
  assert.equal(api.parseDraftCount({ proposals: [], expiresAt: null }), 0)
  for (const bad of [null, {}, { proposals: 'x' }, []]) assert.equal(api.parseDraftCount(bad), null)
})

test('ES-497 «falta declarar»: 3 o más experiencias distintas y sin declaración (no se infiere)', () => {
  const info = (distinct, leadsDeclared) => api.parseBackings({ skillKey: 'k', level: 3, ceiling: { max: 3, distinct }, leadsDeclared, backings: [] })
  assert.deepEqual(info(3, false), { distinct: 3, leadsDeclared: false })
  assert.equal(api.needsLeadFrom(info(3, false)), true)
  assert.equal(api.needsLeadFrom(info(3, true)), false)
  assert.equal(api.needsLeadFrom(info(2, false)), false)
  for (const bad of [null, {}, { ceiling: { distinct: -1 }, leadsDeclared: false }, { ceiling: { distinct: 2 }, leadsDeclared: 'sí' }]) assert.equal(api.parseBackings(bad), null)
})

test('ES-497 el mapa acepta los campos nuevos y rechaza los inválidos; sin ellos sigue válido', () => {
  const base = [skill('a', track(3, 3), { backingCount: 3, levelCeiling: 3, leadsDeclared: false })]
  assert.doesNotThrow(() => model.parseSkillMap({ catalogVersion: 1, skills: base }))
  assert.doesNotThrow(() => model.parseSkillMap({ catalogVersion: 1, skills: [skill('a', null)] }))
  for (const extra of [{ backingCount: -1 }, { backingCount: 1.5 }, { levelCeiling: 5 }, { leadsDeclared: 'x' }])
    assert.throws(() => model.parseSkillMap({ catalogVersion: 1, skills: [skill("a", null, extra)] }), Error, JSON.stringify(extra))
})

test('ES-497 filas: los respaldos salen de backingCount; «falta declarar» solo en nivel 3', () => {
  const map = { catalogVersion: 1, skills: [skill('a', track(3, 1), { backingCount: 3 }), skill('b', track(2, 1), { backingCount: 1 }), skill('c', null, { backingCount: 0 })] }
  const rows = view.mapRows(map, 'es', { perSkill: { a: { needsLead: true, distinct: 3 }, b: { needsLead: true } } })
  assert.deepEqual(rows.map(r => r.backings), [3, 1, 0])
  assert.deepEqual(rows.map(r => r.needsLead), [true, false, false])
  assert.match(view.levelMeaning(mapCopy.es, rows[0]), /3 respaldos distintos/)
  assert.doesNotMatch(view.levelMeaning(mapCopy.es, rows[1]), /distintos, que alcanzan/)
})

test('ES-497 la pantalla pide el borrador sin IA y los respaldos solo al elegir (estructura)', () => {
  const screen = read('../src/skill-map/screen/MapScreen.tsx')
  assert.match(screen, /readDraftCount\(/); assert.match(screen, /loadBackings=\{loadBackings\}/)
  assert.match(screen, /chosen\.self\?\.level === 3 && chosen\.leadsDeclared === false && \(chosen\.backingCount \?\? 0\) >= 3/)
  assert.doesNotMatch(read('../src/skill-map/screen/mapServerApi.ts'), /method: '(POST|PUT|PATCH|DELETE)'/) // solo lectura
})

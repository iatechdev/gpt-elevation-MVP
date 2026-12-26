// ES-532 (HU-09): «Agregar nueva experiencia». Validación del formulario (igual que el servidor), textos ES/EN y contratos de la pantalla. Sin navegador ni red.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { EMPTY_EXPERIENCE, organizationTooLong, validateNewExperience } from '../src/camino/understood/understoodLogic.ts'
import { understoodCopy } from '../src/camino/understood/understoodCopy.ts'
import { caminoCopy } from '../src/camino/copy.ts'

const ok = (patch) => validateNewExperience({ ...EMPTY_EXPERIENCE, role: 'Coordinación de logística', ...patch }, 2026)

test('el cargo es obligatorio y se recorta; solo con cargo hay valor', () => {
  assert.deepEqual(validateNewExperience(EMPTY_EXPERIENCE, 2026).errors, ['role'])
  assert.deepEqual(validateNewExperience({ ...EMPTY_EXPERIENCE, role: '   ' }, 2026).errors, ['role'])
  assert.deepEqual(validateNewExperience({ ...EMPTY_EXPERIENCE, role: 'x'.repeat(121) }, 2026).errors, ['role'])
  assert.deepEqual(ok({ role: '  Líder   de proyecto ' }).value, { role: 'Líder de proyecto', organization: null, startYear: null, endYear: null, isCurrent: false })
})

test('años: enteros de 4 cifras entre 1950 y el año actual, inicio no posterior al fin', () => {
  assert.deepEqual(ok({ startYear: '2018', endYear: '2020' }).value, { role: 'Coordinación de logística', organization: null, startYear: 2018, endYear: 2020, isCurrent: false })
  for (const bad of [{ startYear: '1949' }, { startYear: '2027' }, { startYear: '20x1' }, { endYear: '99' }, { startYear: '2022', endYear: '2019' }, { startYear: '2020.5' }]) {
    assert.deepEqual(ok(bad).errors, ['years'], JSON.stringify(bad))
  }
  assert.equal(ok({ startYear: '1950', endYear: '2026' }).errors.length, 0)
})

test('«trabajo aquí actualmente» ignora el año de fin; el año de fin escrito antes no estorba', () => {
  assert.deepEqual(ok({ startYear: '2021', endYear: '2019', isCurrent: true }).value, { role: 'Coordinación de logística', organization: null, startYear: 2021, endYear: null, isCurrent: true })
})

test('la organización es opcional, se limpia y no pasa de 120', () => {
  assert.equal(ok({ organization: '  Transportes   Andina ' }).value.organization, 'Transportes Andina')
  assert.equal(ok({ organization: '   ' }).value.organization, null)
  assert.equal(organizationTooLong({ ...EMPTY_EXPERIENCE, organization: 'o'.repeat(121) }), true)
  assert.equal(organizationTooLong({ ...EMPTY_EXPERIENCE, organization: 'o'.repeat(120) }), false)
})

test('textos nuevos completos en ES y EN, el ejemplo de cargo no lleva género y el aviso no promete niveles', () => {
  const keys = Object.keys(understoodCopy.es).filter((key) => /^(add|err(Role|Years|Org|Contact|Duplicate|Limit|Add)|adding)/.test(key))
  assert.ok(keys.length >= 18)
  for (const key of keys) { assert.ok(understoodCopy.es[key], `es.${key}`); assert.ok(understoodCopy.en[key], `en.${key}`) }
  assert.equal(understoodCopy.es.addRolePh, 'Ej.: Coordinación de logística')
  assert.match(understoodCopy.es.addedLive, /\{role\}/); assert.match(understoodCopy.en.addedLive, /\{role\}/)
  assert.match(understoodCopy.es.addedLive, /reflejará cuando la cuentes y confirmes/)
  assert.match(understoodCopy.en.addedLive, /will reflect it once you tell it and confirm/)
  assert.match(understoodCopy.es.errYears, /\{year\}/); assert.match(understoodCopy.en.errYears, /\{year\}/)
  assert.equal(caminoCopy.es.addExperience, 'Agregar una experiencia nueva'); assert.equal(caminoCopy.en.addExperience, 'Add a new experience')
})

test('contratos: el formulario usa el endpoint existente con requestId, la pantalla suma sin recargar y el camino enlaza con ?agregar=experiencia', () => {
  const api = fs.readFileSync(new URL('../src/camino/understood/understoodApi.ts', import.meta.url), 'utf8')
  assert.match(api, /'\/api\/user\/resume-facts', \{ method: 'POST', body: JSON\.stringify\(\{ requestId, kind: 'experience', value \}\)/)
  const form = fs.readFileSync(new URL('../src/camino/understood/NewExperienceForm.tsx', import.meta.url), 'utf8')
  assert.match(form, /key === 'Escape'/); assert.match(form, /aria-busy=\{busy\}/); assert.match(form, /role="alert"/)
  const page = fs.readFileSync(new URL('../src/camino/understood/UnderstoodPage.tsx', import.meta.url), 'utf8')
  assert.match(page, /params\.get\('agregar'\) === 'experiencia'/)
  assert.match(page, /facts: \[\.\.\.current\.facts, fact\]/)
  assert.match(page, /to="\/app\/talk"/)
  const camino = fs.readFileSync(new URL('../src/camino/CaminoPage.tsx', import.meta.url), 'utf8')
  assert.match(camino, /\$\{REVIEW_ROUTE\}\?agregar=experiencia/)
})

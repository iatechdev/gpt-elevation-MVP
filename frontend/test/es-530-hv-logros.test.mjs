// ES-530 (HU-08): hoja de vida con 1–2 páginas por defecto (6 logros más recientes), avisos de lo incluido y de páginas, y «Editar» la frase antes de confirmar.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { defaultAchievementExclusions } from '../src/camino/delivery/deliveryDefaults.ts'
import { backingsCopy } from '../src/skill-map/backings/backingsCopy.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('por defecto quedan fuera todos los logros salvo los 6 más recientes (id mayor)', () => {
  const keys = ['e3', 'e12', 'e1', 'e7', 'e2', 'e9', 'e20', 'e5']
  assert.deepEqual(defaultAchievementExclusions(keys).sort(), ['e1', 'e2'])
  assert.deepEqual(defaultAchievementExclusions(['e1', 'e2', 'e3']), []) // hasta 6 no se excluye nada
  assert.deepEqual(defaultAchievementExclusions(keys, 2).sort(), ['e1', 'e2', 'e3', 'e5', 'e7', 'e9']) // los dos más recientes: e20 y e12
})

test('el valor por defecto se decide una sola vez y no pisa lo que la persona ya eligió', () => {
  const store = read('../src/camino/delivery/deliveryStore.tsx')
  assert.match(store, /const touched = useRef\(false\)/)
  assert.match(store, /touched\.current = true; dirty\.current = true; setExclude/) // cualquier elección de la persona lo marca
  assert.match(store, /if \(defaultsDone\.current \|\| read\.status !== 'ready'/)
  assert.match(store, /defaultsDone\.current = true\n\s+if \(touched\.current\) return/)
})

test('avisos de la vista previa: «Incluimos x de n logros» y páginas > 2, en ES y EN', async () => {
  const { v2Copy: deliveryV2Copy } = await import('../src/camino/delivery/deliveryV2Copy.ts')
  assert.equal(deliveryV2Copy.es.achievementsIncluded(6, 9), 'Incluimos 6 de 9 logros. Puedes agregar los demás en la lista.')
  assert.equal(deliveryV2Copy.en.achievementsIncluded(6, 9), 'We included 6 of 9 achievements. You can add the rest in the list.')
  assert.match(deliveryV2Copy.es.pagesNotice(3), /3 páginas.*1 o 2/); assert.match(deliveryV2Copy.en.pagesNotice(3), /3 pages.*1 or 2/)
  const page = read('../src/camino/delivery/parts/PreviewPage.tsx')
  assert.match(page, /d\.pages > 2/); assert.match(page, /stories\.some\(x => x\.excluded\)/)
  assert.match(read('../src/camino/delivery/deliveryApi.ts'), /rawPages > 0 \? rawPages : null/)
})

test('Confirmar: «Editar» la frase antes de confirmar manda `edits` solo de lo aceptado; textos ES/EN sin «respaldo»', () => {
  for (const lang of ['es', 'en']) {
    const c = backingsCopy[lang]
    for (const key of ['editDraft', 'editDraftOf', 'editLabel', 'editHint', 'editEmpty', 'editSave']) assert.ok(c[key] && c[key].length > 2, `${lang}.${key}`)
    assert.ok(!/respaldo|backing/i.test(`${c.editDraft} ${c.editLabel} ${c.editHint} ${c.editEmpty}`))
  }
  const api = read('../src/skill-map/backings/backingsApi.ts')
  assert.match(api, /accept\.filter\(key => typeof edits\[key\] === 'string'\)/)
  const page = read('../src/skill-map/backings/ConfirmPage.tsx')
  assert.match(page, /confirmDraft\(readToken\(\), selected, requestId\.current, edits\)/)
})

test('QA B1: los logros fuera se avisan una sola vez («Incluimos x de n»); «Dejaste n cosas fuera» ya no los cuenta', () => {
  const page = read('../src/camino/delivery/parts/PreviewPage.tsx')
  assert.match(page, /const left = d\.selection \? d\.selection\.facts\.filter\(x => x\.excluded\)\.length \+ d\.selection\.keywords/)
  assert.ok(!/stories\.filter\(x => x\.excluded\)\.length \+/.test(page))
})

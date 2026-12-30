// ES-553: «X de Y elementos entran» y confirmación antes de descargar (puro + forma del código)
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { entering, entryKey } from '../src/camino/delivery/origins.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const doc = (sources) => ({ lang: 'es', header: { name: 'Ana', headline: null }, sections: [{ key: 'experience', heading: 'Experiencia', blocks: sources.map((s) => ({ kind: 'bullet', text: 'x', sources: s })) }], counts: { confirmed: 1 }, omitted: 0 })
const sel = { facts: [{ key: 'f1' }, { key: 'f2' }], stories: [{ key: 'e5' }, { key: 'e6' }], keywords: [{ key: 'kcomunicacion' }], storiesOmitted: 0 }

test('X cuenta lo que lleva el documento sin repetir y Y el total elegible', () => {
  const d = doc([[{ factId: 1, origin: 'resume' }], [{ evidenceId: 5, version: 1, origin: 'talk' }, { factId: 1, origin: 'resume' }], [{ skillKey: 'comunicacion', origin: 'map' }], [{ term: 'gerente', origin: 'catalog' }]])
  assert.deepEqual(entering(d, sel), { x: 3, y: 5 })
})
test('nunca «X de Y» con X > Y y sin selección no hay conteo', () => {
  assert.deepEqual(entering(doc([[{ factId: 9, origin: 'resume' }]]), sel), { x: 1, y: 6 })
  assert.equal(entering(doc([]), null), null)
  assert.deepEqual(entering(doc([]), sel), { x: 0, y: 5 })
})
test('la huella cambia con la selección, el perfil, los bloques, el idioma y el contenido; no con el orden de las claves', () => {
  const base = { doc: doc([[{ factId: 1, origin: 'resume' }]]), exclude: ['e5', 'f2'], profileOn: true, contribOn: true, profileText: null, lang: 'es' }
  const k = entryKey(base)
  assert.equal(entryKey({ ...base, exclude: ['f2', 'e5'] }), k)
  for (const change of [{ exclude: ['e5'] }, { profileOn: false }, { contribOn: false }, { profileText: 'otro' }, { lang: 'en' }, { doc: doc([[{ factId: 2, origin: 'resume' }]]) }]) assert.notEqual(entryKey({ ...base, ...change }), k, JSON.stringify(Object.keys(change)))
})
test('ningún camino descarga sin confirmar: el store lo exige y los botones lo reflejan', () => {
  const store = read('../src/camino/delivery/deliveryStore.tsx'); const page = read('../src/camino/delivery/parts/DownloadPage.tsx'); const shared = read('../src/camino/delivery/parts/shared.tsx')
  assert.match(store, /canDownloadLang = useCallback\(\(lang: DeliveryLang\) => entryConfirmed && /)
  assert.match(store, /if \(lock\.current \|\| !canDownloadLang\(lang\)\) return/, 'run() también lo comprueba')
  assert.equal((page.match(/s\.run\(/g) || []).length, 3); assert.match(page, /canDownloadLang\('es'\)/); assert.match(page, /l\.needConfirm/)
  assert.match(shared, /l\.rvConfirm/); assert.match(shared, /\$\{BASE\}\/entra/)
})
test('textos ES y EN', async () => {
  const { v2Copy } = await import('../src/camino/delivery/deliveryV2Copy.ts')
  for (const key of ['rvInH', 'rvChange', 'rvConfirm', 'rvChanged', 'needConfirm']) assert.ok(v2Copy.es[key] && v2Copy.en[key] && v2Copy.es[key] !== v2Copy.en[key], key)
  assert.match(v2Copy.es.rvIn(3, 5), /3 de 5 elementos entran/); assert.match(v2Copy.en.rvIn(1, 5), /1 of 5 items is included/); assert.match(v2Copy.es.rvIn(1, 5), /1 de 5 elementos entra\./)
})

// ES-534 · «Entrega»: la selección de la hoja se conserva entre recargas y sesiones. Contratos de código del almacén y textos ES/EN (la prueba real con PostgreSQL vive en backend/test/integration/es-534-postgres.cjs).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('el almacén lee la selección guardada ANTES de leer la vista previa y de guardar', () => {
  const store = read('../src/camino/delivery/deliveryStore.tsx')
  assert.match(store, /readSelection\(controller\.signal\)/)
  assert.match(store, /if \(selLoad === 'loading'\) return/) // la vista previa espera a la selección guardada
  assert.match(store, /if \(selLoadRef\.current !== 'ready' \|\| !dirty\.current\) return Promise\.resolve\(\)/) // sin lectura exitosa no se guarda nada
  assert.match(store, /if \(selLoad !== 'failed'\) return/) // el valor por defecto del cliente solo si la lectura falló; con selección guardada manda el servidor
})

test('si la lectura falla no se escribe encima de lo guardado; el reintento relee', () => {
  const store = read('../src/camino/delivery/deliveryStore.tsx')
  assert.match(store, /\(\) => \{ if \(!controller\.signal\.aborted\) \{ setSelLoad\('failed'\); setSaveState\('error'\) \} \}/)
  assert.match(store, /else \{ setSelLoad\('loading'\); setSelAttempt\(n => n \+ 1\) \}/)
  assert.match(store, /if \(!dirty\.current\) setExclude\(saved\.exclude\)/)
})

test('el último cambio no se pierde al salir: debounce de 600 ms, keepalive al desmontar y en pagehide', () => {
  const store = read('../src/camino/delivery/deliveryStore.tsx')
  assert.match(store, /setTimeout\(\(\) => \{ void doSave\(\) \}, 600\)/)
  assert.match(store, /window\.addEventListener\('pagehide', flush\)/)
  assert.match(store, /return \(\) => \{ window\.removeEventListener\('pagehide', flush\); flush\(\) \}/)
  assert.match(store, /void doSave\(true\)/)
  const api = read('../src/camino/delivery/deliveryApi.ts')
  assert.match(api, /method: 'PUT', keepalive/)
  assert.match(api, /body: JSON\.stringify\(\{ exclude: \[\.\.\.exclude\]\.sort\(\), seen: \[\.\.\.seen\]\.sort\(\), \.\.\.\(terms === undefined \? \{\} : \{ terms: /) // claves de selección; `terms` (ES-544) solo si cambió, sin ids de persona
})

test('QA2-534-M1: al guardar manda los logros que la pantalla mostró (de la vista previa leída), no «todos los de hoy»', () => {
  const store = read('../src/camino/delivery/deliveryStore.tsx')
  assert.match(store, /seenRef\.current = read\.delivery\.selection\.stories\.map\(x => x\.key\)/)
  assert.match(store, /saveSelection\(sent, shown, undefined, keepalive, withTerms \? sentTerms : undefined\)/)
})

test('la respuesta del servidor se valida: claves con la forma esperada o 502', () => {
  const api = read('../src/camino/delivery/deliveryApi.ts')
  assert.match(api, /KEY\.test\(k\)\)\) throw new SpaceError\(502\)/)
})

test('textos del indicador, aprobados, en ES y EN; ya no dicen que vale solo para esta descarga', async () => {
  const { v2Copy } = await import('../src/camino/delivery/deliveryV2Copy.ts')
  assert.deepEqual([v2Copy.es.saving, v2Copy.es.saved, v2Copy.es.saveFailed, v2Copy.es.saveRetry], ['Guardando…', 'Guardado', 'No pudimos guardar tu selección.', 'Reintentar'])
  assert.deepEqual([v2Copy.en.saving, v2Copy.en.saved, v2Copy.en.saveFailed, v2Copy.en.saveRetry], ['Saving…', 'Saved', 'We couldn’t save your selection.', 'Retry'])
  assert.doesNotMatch(v2Copy.es.countHint, /esta descarga/); assert.doesNotMatch(v2Copy.en.countHint, /this download only/)
})

test('el indicador va en la línea del conteo (aria-live polite), con «Reintentar» solo ante un error', () => {
  const part = read('../src/camino/delivery/parts/WhatGoesIn.tsx')
  assert.match(part, /className="dl-count" role="status" aria-live="polite"/)
  assert.match(part, /s\.saveState === 'error' && <CaminoButton variant="quiet" onClick=\{s\.retrySave\}>\{l\.saveRetry\}/)
})

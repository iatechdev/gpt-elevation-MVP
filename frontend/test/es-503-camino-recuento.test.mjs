// ES-503: «Tienes N respaldos por confirmar» en el paso 3 de «Mi camino». Solo lectura, sin IA; si el GET falla no hay aviso.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { caminoCopy } from '../src/camino/copy.ts'
import { parseDraftCount, readDraftCount } from '../src/skill-map/screen/mapServerApi.ts'

const page = readFileSync(new URL('../src/camino/CaminoPage.tsx', import.meta.url), 'utf8')
const hook = readFileSync(new URL('../src/camino/useDraftCount.ts', import.meta.url), 'utf8')

test('ES-503: textos ES/EN con singular y plural, sin cifra fija', () => {
  for (const lang of ['es', 'en']) { const c = caminoCopy[lang]; assert.ok(c.pendingBackings1); assert.match(c.pendingBackingsN, /\{n\}/) }
  assert.equal(caminoCopy.es.pendingBackings1, 'Tienes 1 ejemplo de tu trabajo por confirmar')
  assert.equal(caminoCopy.en.pendingBackingsN.replace('{n}', '3'), 'You have 3 examples of your work to confirm')
})

test('ES-503: el aviso solo sale en el paso 3 en curso y con más de 0; se pide solo entonces', () => {
  assert.match(page, /useDraftCount\(camino\.next === 'map'/)
  assert.match(page, /step\.key === 'map' && step\.key === camino\.next && pending !== null && pending > 0/)
  assert.match(hook, /if \(!enabled\) return/)
})

test('ES-503: un fallo del GET no inventa aviso (forma inválida, 500, red)', async () => {
  assert.equal(parseDraftCount({ proposals: [] }), 0)
  assert.equal(parseDraftCount({}), null)
  const f = (status, body) => async () => new Response(body, { status, headers: { 'content-type': 'application/json' } })
  const opts = fetcher => ({ baseUrl: '', token: 't', fetcher })
  assert.equal(await readDraftCount(opts(f(500, '{}'))), null)
  assert.equal(await readDraftCount(opts(f(200, '<html>'))), null)
  await assert.rejects(readDraftCount(opts(async () => { throw new Error('red') })))
  assert.match(hook, /, \(\) => \{ if \(!controller\.signal\.aborted\) setCount\(null\) \}\)/)
  assert.equal(await readDraftCount(opts(f(200, '{"proposals":[{},{}]}'))), 2)
})

// ES-457 (QA-E2E-A1/A2): el chat envía el país de la persona (mismo origen que «Hoy»); sin país no se supone ninguno.
// Unitarias de las piezas puras del hook usePersonalChat (resolutor de país, makeIntent, envío pendiente) + estructura del hook.
// El comportamiento en pantalla (CO, DK ES/EN, SE, sin país) lo mide scripts/es457-check.cjs; el servidor, test/integration/es-457-postgres.cjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createCountryResolver } from '../src/space/chatCountry.ts'
import { makeIntent } from '../src/space/api.ts'
import { clearPending, loadPending, savePending } from '../src/space/pending.ts'
import { countryFor, loadContactEntries } from '../src/checkin/contactEntries.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const snap = residenceCountry => ({ context: { residenceCountry } })
const memory = () => { const data = new Map(); return { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k), data } }

test('ES-457: el resolutor toma el país de residencia del punto de partida, en mayúsculas, y lo pide una sola vez', async () => {
  let calls = 0
  const resolver = createCountryResolver(async () => { calls++; return snap('dk') })
  assert.deepEqual(await Promise.all([resolver.resolve('t'), resolver.resolve('t')]), ['DK', 'DK']) // dos envíos a la vez: una sola consulta
  assert.equal(await resolver.resolve('t'), 'DK'); assert.equal(calls, 1)
})

test('ES-457: sin país (vacío, inválido, sin contexto) el resultado es null; nunca Colombia', async () => {
  for (const snapshot of [snap(null), snap(''), snap('COL'), snap('1'), { context: null }, {}, null]) {
    assert.equal(await createCountryResolver(async () => snapshot).resolve('t'), null, JSON.stringify(snapshot))
  }
})

test('ES-457: si la consulta falla o tarda no hay país, y el fallo NO se recuerda (el siguiente envío reintenta)', async () => {
  let calls = 0
  const resolver = createCountryResolver(async () => { calls++; if (calls === 1) throw new Error('red'); return snap('CO') })
  assert.equal(await resolver.resolve('t'), null)
  assert.equal(await resolver.resolve('t'), 'CO'); assert.equal(calls, 2)
  const slow = createCountryResolver((_token, signal) => new Promise((_ok, fail) => signal.addEventListener('abort', () => fail(new Error('abortada')))), 20)
  assert.equal(await slow.resolve('t'), null) // se corta a los 20 ms y el envío sigue sin país
})

test('ES-457: makeIntent añade el país válido (dos letras, en mayúsculas) y no añade nada sin país', () => {
  assert.equal(makeIntent('hola', 'es', [], 'req-12345678', undefined, 'dk').country, 'DK')
  for (const bad of [null, undefined, '', 'COL', '1', 'C', '<b>']) assert.ok(!('country' in makeIntent('hola', 'es', [], 'req-12345678', undefined, bad)), String(bad))
  assert.deepEqual(JSON.parse(JSON.stringify(makeIntent('hola', 'en', [], 'req-12345678', undefined, 'CO'))), { message: 'hola', lang: 'en', requestId: 'req-12345678', country: 'CO' })
})

test('ES-457: el envío sin confirmar conserva su país al recargar (mismo cuerpo al reintentar)', () => {
  const store = memory(); const intent = makeIntent('hola', 'es', [], 'req-12345678', undefined, 'CO')
  savePending('tok', intent, store)
  assert.deepEqual(loadPending('tok', store), intent)
  clearPending(store)
  savePending('tok', makeIntent('hola', 'es', [], 'req-12345678'), store)
  assert.ok(!('country' in loadPending('tok', store)))
})

test('ES-457: «Hoy» ya no supone Colombia: sin país no se consulta ninguna lista', async () => {
  assert.equal(countryFor(undefined), null)
  let asked = false
  assert.deepEqual(await loadContactEntries(null, undefined, async () => { asked = true; throw new Error('no debe pedirse') }), [])
  assert.equal(asked, false)
  assert.ok(!/DEFAULT_COUNTRY/.test(read('../src/checkin/contactEntries.ts') + read('../src/pages/CheckinPage.tsx')))
})

test('ES-457: el hook pide el país al abrir, lo envía en cada mensaje y en «Continuar», y no escribe ningún número de ayuda', () => {
  const src = read('../src/space/usePersonalChat.ts')
  assert.match(src, /createCountryResolver/)
  assert.match(src, /makeIntent\(input, lang, selected\.map\(e => e\.id\), undefined, mode, personCountry\)/)
  assert.match(src, /makeIntent\(c\.continueMessage, lang, \[\], undefined, mode, await country\.current\.resolve\(token\)\)/)
  assert.ok(!/\b106\b|70 ?201 ?201|\b112\b/.test(src + read('../src/space/chatCountry.ts')))
})

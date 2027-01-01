// ES-469: paso 2 «Hablar». Lógica pura y contratos del cliente; el servidor se prueba en backend/test/integration/es-469-postgres.cjs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeIntent } from '../src/space/api.ts'
import { clearPending, loadPending, savePending } from '../src/space/pending.ts'
import { STEP_ROUTES } from '../src/camino/caminoApi.ts'
import { talkCopy } from '../src/camino/talk/talkCopy.ts'

const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: k => void m.delete(k) } }
const TOKEN = 'token-sintetico'

test('el paso 2 del camino lleva a la conversación guiada', () => {
  assert.equal(STEP_ROUTES.talk, '/app/talk')
})

test('el envío sin confirmar de Hablar y el del chat de siempre no se mezclan', () => {
  const store = memory()
  savePending(TOKEN, makeIntent('respuesta guiada', 'es', [], 'req-guiada-1', 'guided'), store)
  assert.equal(loadPending(TOKEN, store), null)
  assert.equal(loadPending(TOKEN, store, true)?.message, 'respuesta guiada')
  savePending(TOKEN, makeIntent('mensaje libre', 'es', [], 'req-libre-01'), store)
  assert.equal(loadPending(TOKEN, store)?.message, 'mensaje libre')
  clearPending(store, false)
  assert.equal(loadPending(TOKEN, store), null)
  assert.equal(loadPending(TOKEN, store, true)?.mode, 'guided')
})

test('cerrar sesión borra los dos envíos sin confirmar', () => {
  const store = memory()
  savePending(TOKEN, makeIntent('respuesta guiada', 'es', [], 'req-guiada-1', 'guided'), store)
  savePending(TOKEN, makeIntent('mensaje libre', 'es', [], 'req-libre-01'), store)
  clearPending(store)
  assert.equal(loadPending(TOKEN, store), null); assert.equal(loadPending(TOKEN, store, true), null)
})

test('textos ES y EN completos, con el aviso de riesgo y lo que no se usa', () => {
  assert.deepEqual(Object.keys(talkCopy.en), Object.keys(talkCopy.es))
  for (const lang of ['es', 'en']) for (const value of Object.values(talkCopy[lang])) assert.ok(value.trim())
  assert.match(talkCopy.es.risk, /no es un servicio de urgencias/)
  assert.match(talkCopy.es.usesNote, /No usamos tu diario/)
  assert.match(talkCopy.es.usesNote, /lo que escribes en esta conversaci/); assert.match(talkCopy.en.usesNote, /what you write in this conversation/) // ES-557: no sugiere que los mensajes no se envían
})

test('«Ir al mapa» solo se dibuja cuando el servidor dice ready, y la pantalla no ofrece diario', () => {
  const page = readFileSync(new URL('../src/camino/talk/TalkPage.tsx', import.meta.url), 'utf8')
  assert.match(page, /\{ready && !keepExploring && !busy && !chat\.intent && <StateMessage kind="saved"[^\n]*MAP_BUILD_ROUTE/) // ES-509: «Ir al mapa» lleva a «Armar tu mapa»; ES-540: ahora «Revisar mis ejemplos», con «Seguir explorando» al lado
  assert.equal((page.match(/MAP_BUILD_ROUTE/g) ?? []).length, 2)
  assert.doesNotMatch(page, /loadPicker|contextEntryIds/)
})

test('un dato para revisión se muestra por revisar y no cuenta hasta que la persona decide', async () => {
  const { parseFacts, shownFact, counts, changesOf } = await import('../src/camino/understood/understoodLogic.ts')
  const [fact] = parseFacts({ facts: [{ id: 1, kind: 'skill', origin: 'resume', status: 'confirmed', value: { name: 'SQL' }, original: null, version: 2, needsReview: true }] })
  assert.equal(shownFact(fact, undefined).status, 'suggested')
  assert.deepEqual(counts([fact], {}), { passing: 0, toReview: 1 })
  assert.deepEqual(counts([fact], { 1: { action: 'confirm' } }), { passing: 1, toReview: 0 })
  assert.deepEqual(changesOf([fact], { 1: { action: 'confirm' } }), [{ id: 1, expectedVersion: 2, action: 'confirm' }])
})

// ES-526: contador «n de 12» y tope. La pantalla solo muestra lo que dice el servidor; sin esos datos (servidor anterior) no hay contador.
test('ES-526: talkApi lee answers/maxAnswers como enteros no negativos y los tolera ausentes (servidor anterior: sin contador)', () => {
  const api = readFileSync(new URL('../src/camino/talk/talkApi.ts', import.meta.url), 'utf8') // talkApi importa módulos sin extensión: se comprueba el contrato en el código
  assert.match(api, /answers: number \| null; maxAnswers: number \| null/)
  assert.match(api, /Number\.isSafeInteger\(n\) && \(n as number\) >= 0 \? \(n as number\) : null/)
})
test('ES-526: textos del contador y del tope ES/EN, con los mismos marcadores', () => {
  for (const lang of ['es', 'en']) {
    const l = talkCopy[lang]
    assert.match(l.counter, /\{n\}.*\{max\}/); assert.ok(l.limitReached.length > 20)
  }
  const page = readFileSync(new URL('../src/camino/talk/TalkPage.tsx', import.meta.url), 'utf8')
  assert.match(page, /atLimit/); assert.match(page, /l\.counter\.replace\('\{n\}'/)
})

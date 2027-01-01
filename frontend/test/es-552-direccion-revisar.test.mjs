// ES-552: la dirección elegida «por revisar» no se ve completada y Entrega queda bloqueada (con salida sin IA)
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const steps = (direction) => ({ steps: [['resume', 'done', null], ['talk', 'done', null], ['map', 'done', null], ['direction', ...direction], ['delivery', 'pending', 'waits_for_direction']].map(([key, state, reason]) => ({ key, state, reason })), next: 'direction' })

test('el camino acepta el motivo for_review y lo dibuja como «por revisar», no como hecho', async () => {
  const { parseCamino } = await import('../src/camino/caminoApi.ts')
  const { stepBody, trackerSteps } = await import('../src/camino/caminoView.ts')
  const { copyFor } = await import('../src/camino/copy.ts').then((m) => ({ copyFor: m.caminoCopy ?? m.default }))
  const camino = parseCamino(steps(['review', 'for_review'])) // ES-558: estado propio
  assert.ok(camino, 'la forma es válida')
  assert.equal(parseCamino(steps(['now', 'otro'])), null, 'un motivo desconocido sigue siendo error')
  for (const lang of ['es', 'en']) {
    const c = copyFor[lang]
    assert.notEqual(trackerSteps(c, camino)[3].state, 'done')
    assert.equal(stepBody(c, camino.steps[3]), c.reviewDirectionBody)
    assert.ok(c.stepReview && c.reviewDirectionBtn)
  }
  assert.notEqual(copyFor.es.stepReview, copyFor.en.stepReview)
})

test('Entrega bloquea con 3 salidas sin IA y espera para leer hasta resolverlo', () => {
  const del = read('../src/camino/delivery/direction.tsx'); const page = read('../src/camino/DeliveryPage.tsx')
  assert.match(del, /info\.chosen && info\.stale\) \{/)
  for (const key of ['c.stillRight', 'c.pickOther', 'c.skipBtn', 'c.blockT']) assert.ok(del.includes(key), key)
  assert.match(del, /confirmDireccion\(/); assert.doesNotMatch(del, /generarDirecciones|askDirecciones/, 'ninguna salida llama a la IA')
  assert.match(page, /<DirectionGate>\s*<DeliveryProvider>/, 'la lectura de Entrega empieza dentro de la puerta')
})

test('textos nuevos en ES y EN, sin contenido de la conversación', async () => {
  const { direccionCopy } = await import('../src/skill-map/direccion/direccionCopy.ts')
  for (const key of ['blockT', 'blockB', 'stillRight', 'pickOther', 'blockErrT']) assert.ok(direccionCopy.es[key] && direccionCopy.en[key] && direccionCopy.es[key] !== direccionCopy.en[key], key)
  assert.match(direccionCopy.es.blockB, /\{title\}/); assert.match(direccionCopy.en.blockB, /\{title\}/)
})

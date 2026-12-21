// ES-519: Entrega muestra un solo contador («Paso 5 de 5»); la «Parte n de 4» se quitó del encabezado. La parte actual sigue marcada con aria-current en la fila de partes.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8')
const shared = read('../src/camino/delivery/parts/shared.tsx'), copy = read('../src/camino/delivery/deliveryV2Copy.ts')

test('ES-519: el encabezado de Entrega solo lleva «Paso 5 de 5 · Entrega» (ES y EN), sin «Parte n de 4»', () => {
  assert.match(copy, /eyebrow: 'Paso 5 de 5 · Entrega'/); assert.match(copy, /eyebrow: 'Step 5 of 5 · Delivery'/)
  assert.doesNotMatch(copy, /partOf|Parte \$\{|Part \$\{/)
  assert.match(shared, /<p className="cm-eyebrow">\{l\.eyebrow\}<\/p>/); assert.doesNotMatch(shared, /partOf/)
})

test('ES-519: la fila de partes se conserva y marca la actual (aria-current) y las hechas', () => {
  assert.match(shared, /aria-current=\{part === i \+ 1 \? 'step' : undefined\}/); assert.match(shared, /dl-part--now/); assert.match(shared, /dl-part--done/)
})

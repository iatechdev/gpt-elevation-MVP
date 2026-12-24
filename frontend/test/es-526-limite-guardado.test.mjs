// ES-526 (HU-02): con el límite de análisis agotado, Dirección y Armar dicen que lo confirmado sigue guardado y, solo si el servidor mandó una fecha válida, cuándo se renueva.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readResetsAt, renewalText } from '../src/skill-map/limitReset.ts'
import { failureOf } from '../src/skill-map/direccion/direccionApi.ts'
import { direccionCopy } from '../src/skill-map/direccion/direccionCopy.ts'
import { armarCopy } from '../src/skill-map/armar/armarCopy.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('readResetsAt solo acepta una fecha válida', () => {
  assert.equal(readResetsAt({ resetsAt: '2027-01-01T00:00:00.000Z' }), '2027-01-01T00:00:00.000Z')
  for (const bad of [null, undefined, {}, { resetsAt: 'no es fecha' }, { resetsAt: 5 }, 'x', []]) assert.equal(readResetsAt(bad), null)
})

test('renewalText: sin fecha válida no menciona renovación; con fecha rellena {date}', () => {
  for (const none of [null, undefined, '', 'basura']) assert.equal(renewalText(none, 'es', 'Se renueva el {date}.'), '')
  const out = renewalText('2027-01-01T00:00:00.000Z', 'en', 'Renews on {date}.')
  assert.match(out, /^Renews on .*20(26|27)/); assert.ok(!out.includes('{date}'))
})

test('textos ES/EN: lo confirmado sigue guardado y hay frase de renovación con {date}', () => {
  for (const lang of ['es', 'en']) {
    assert.match(direccionCopy[lang].budB, lang === 'es' ? /siguen guardados.*Entrega/s : /stays saved.*Delivery/s)
    assert.match(armarCopy[lang].budgetBody, lang === 'es' ? /siguen guardados/ : /stays saved/)
    assert.ok(direccionCopy[lang].budReset.includes('{date}') && armarCopy[lang].budgetReset.includes('{date}'))
  }
})

test('las pantallas pasan resetsAt del 429 y «Seguir sin dirección» es la acción principal del aviso de límite', () => {
  assert.match(read('../src/skill-map/direccion/direccionApi.ts'), /value\.code === 'ai_budget_exhausted' \? readResetsAt\(value\) : null/)
  assert.match(read('../src/skill-map/armar/armarApi.ts'), /response\.status === 429 \? readResetsAt\(value\) : null/)
  assert.match(read('../src/skill-map/direccion/DireccionPage.tsx'), /title=\{c\.budT\} actions=\{<CaminoButton onClick=\{\(\) => void skip\(\)\}[^>]*>\{c\.skipBtn\}/)
  assert.match(read('../src/skill-map/direccion/DireccionPage.tsx'), /renewalText\(resetsAt, lang, c\.budReset\)/)
  assert.match(read('../src/skill-map/armar/ArmarPage.tsx'), /renewalText\(.*c\.budgetReset\)/)
})

test('Dirección: un 429 rate_limited no es el límite de análisis (no habla de renovación); ai_budget_exhausted sí', () => {
  assert.equal(failureOf(429, 'ai_budget_exhausted'), 'budget')
  assert.notEqual(failureOf(429, 'rate_limited'), 'budget'); assert.notEqual(failureOf(429, ''), 'budget')
})

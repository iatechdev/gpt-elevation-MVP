// ES-528: «Comentarios» (/app/feedback) en v7: PersonV7Screen, piezas y tokens v7, sin piezas ni clases del diseño viejo, «Salir» al camino. Contrato de fuente (el recorrido visual está en la PR).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const page = read('../src/pilot/FeedbackPage.tsx').replace(/\/\/.*$/gm, ''), css = read('../src/pilot/feedbackV7.css')

test('ES-528: «Comentarios» usa el marco y las piezas v7, no la cartografía vieja', () => {
  assert.match(page, /from '\.\.\/space\/personV7'/)
  assert.doesNotMatch(page, /cartografia\/|PersonScreen\b|progress\.css|\bcg-[a-z]/, 'sin piezas ni clases del diseño viejo')
  assert.match(page, /to="\/app\/camino">\{c\.leave\}/, '«Salir» lleva al camino, no a «Mi panel» (pantalla vieja)')
})
test('ES-528: las opciones y casillas nativas con ✓, objetivo táctil y tokens v7', () => {
  assert.match(css, /\.fb7-seg label[^{]*\{[^}]*min-height: var\(--elv-touch/)
  assert.match(css, /label:has\(input:checked\) span::before \{ content: '✓ '/)
  assert.match(css, /label:has\(input:focus-visible\) \{ outline: 3px solid var\(--v7-ind\)/)
  assert.doesNotMatch(css, /--cg-|Barlow/, 'solo tokens v7')
})

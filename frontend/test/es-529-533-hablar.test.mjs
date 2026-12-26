// ES-529 + ES-533: «Saltar» desactivado con el estado del servidor, «Experiencia k de n» y «Ver mis direcciones». El servidor se prueba en backend/test/integration/es-529-533-postgres.cjs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { talkCopy } from '../src/camino/talk/talkCopy.ts'
import { STEP_ROUTES } from '../src/camino/caminoApi.ts'

const page = readFileSync(new URL('../src/camino/talk/TalkPage.tsx', import.meta.url), 'utf8')
const api = readFileSync(new URL('../src/camino/talk/talkApi.ts', import.meta.url), 'utf8')

test('textos ES/EN: indicador de experiencia, aviso de saltos y botón a direcciones', () => {
  for (const lang of ['es', 'en']) {
    const l = talkCopy[lang]
    assert.match(l.focus, /\{k\}/); assert.match(l.focus, /\{n\}/)
    assert.ok(l.skipsReached.trim() && l.toDirections.trim())
  }
  assert.equal(talkCopy.es.focus.replace('{k}', '2').replace('{n}', '3'), 'Experiencia 2 de 3')
  assert.equal(talkCopy.en.focus.replace('{k}', '2').replace('{n}', '3'), 'Experience 2 of 3')
  assert.equal(talkCopy.es.toDirections, 'Ver mis direcciones'); assert.equal(talkCopy.en.toDirections, 'See my directions')
  assert.notEqual(talkCopy.es.skipsReached, talkCopy.en.skipsReached)
})

test('«Saltar» se desactiva con el estado del servidor (sobrevive a recargar) y avisa por qué', () => {
  assert.match(api, /skips: count\(body\.skips\), maxSkips: count\(body\.maxSkips\)/)
  assert.match(page, /setSkips\(talk\.skips !== null && talk\.maxSkips/)
  assert.match(page, /const skipsOut = skips !== null && skips\.n >= skips\.max/)
  assert.match(page, /disabled=\{locked \|\| skipsOut\} aria-describedby=\{skipsOut \? 'cm-talk-skips' : undefined\}/)
  assert.match(page, /id="cm-talk-skips"/)
})

test('indicador de experiencia: solo con foco válido del servidor y sin el tope alcanzado; el servidor decide n', () => {
  assert.match(page, /\{focus && !atLimit && <p className="cm-field__hint" aria-live="polite">/)
  assert.match(api, /\(f\.total as number\) >= 2/) // con una sola experiencia no se muestra
})

test('«Ver mis direcciones»: solo con límite alcanzado y capacidades confirmadas; lleva a la ruta de Dirección', () => {
  assert.match(page, /setDirections\(talk\.limited && talk\.skillsConfirmed >= 1\)/)
  assert.match(page, /to=\{STEP_ROUTES\.direction\}/)
  assert.equal(STEP_ROUTES.direction, '/app/skill-map/direccion')
})

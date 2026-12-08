// ES-449: «Mi panel» abre arriba y con el foco en el contenido; el título de la tarjeta de evidencia no hereda las mayúsculas. La prueba en navegador es scripts/es449-check.cjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { scrollStep } from '../src/shell/scrollPolicy.ts'

const step = (type, from, to) => scrollStep({ type, from, to, hash: '' })

test('ES-449: volver al inicio desde el punto de partida abre arriba', () => {
  assert.deepEqual(step('PUSH', '/app/onboarding', '/app/dashboard'), { top: true, focus: true })
  assert.deepEqual(step('POP', '/app/evidence', '/app/dashboard'), { top: false, focus: false })
  assert.deepEqual(step('PUSH', '/app/dashboard', '/app/evidence'), { top: false, focus: false }, 'el resto de la aplicación no cambia')
})

test('QA-500-02: el título de «Registra una experiencia» no va en mayúsculas', () => {
  const css = readFileSync(new URL('../src/pages/dashboardEvidence.css', import.meta.url), 'utf8')
  const rule = css.slice(css.indexOf('.cg .dawn-evidence-start h2'), css.indexOf('}', css.indexOf('.cg .dawn-evidence-start h2')))
  assert.match(rule, /text-transform: none/)
  assert.match(rule, /letter-spacing: normal/)
})

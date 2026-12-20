// ES-359 (E398-1): en /app/onboarding, modo oscuro, la tarjeta «Empieza desde tu hoja de vida» tenía texto claro sobre fondo claro porque
// resume.css (.participant-context-scope .rs-*, 0,2,0) empataba con la hoja de la pantalla y ganaba por orden de carga. El prefijo doble sube la especificidad.
// ES-515: la hoja es ahora onboarding.css (.ob7, v7), compartida por «Tu punto de partida» y «Actualizar mi hoja de vida»; la regla de especificidad se conserva.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const css = fs.readFileSync(new URL('../src/context/onboarding.css', import.meta.url), 'utf8')
const rules = css.replace(/\/\*[\s\S]*?\*\//g, '')

test('E398-1: ninguna regla .rs-* de Cartografía empata en especificidad con resume.css', () => {
  assert.equal((rules.match(/(?<!participant-context-scope)\.ob7 \.rs-/g) ?? []).length, 0, 'todo selector .rs-* lleva .participant-context-scope.ob7 delante')
  assert.ok((rules.match(/\.participant-context-scope\.ob7 \.rs-/g) ?? []).length >= 25)
})

test('E398-1: la tarjeta con tinte resuelve sus colores con tokens --v7-* (sin hex)', () => {
  const tint = rules.split('\n').find(line => line.includes('.rs-tint,'))
  assert.match(tint, /background: var\(--v7-soft-ind\)/); assert.match(tint, /color: var\(--v7-ink\)/); assert.doesNotMatch(tint, /#[0-9a-fA-F]{3,6}\b/)
})

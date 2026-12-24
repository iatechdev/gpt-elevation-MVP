// ES-514: a 320 px la cabecera móvil (marca + ES/EN + «Menú») no desborda la pantalla. Contrato de fuente; el desborde real lo mide scripts/es514-check.cjs en navegador.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const css = fs.readFileSync(new URL('../src/shell/pilotFrame.css', import.meta.url), 'utf8')

test('ES-514: regla ≤ 340 px compacta hueco, relleno del botón y marca, sin encoger el objetivo táctil', () => {
  const m = css.match(/@media \(max-width: 340px\) \{([^\n]*)\}/)
  assert.ok(m, 'falta la regla ≤ 340 px')
  assert.match(m[1], /\.cg-menubtn \{ padding: 0 \.7rem; \}/); assert.match(m[1], /column-gap: \.4rem/); assert.match(m[1], /\.cg-brand \{ font-size: 1\.25rem; \}/)
  assert.doesNotMatch(m[1], /min-height|min-width|height:|width:/) // el botón sigue ≥ 44 px (--cg-touch)
})

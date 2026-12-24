// ES-525: un perfil guardado con solo profesión/intereses dice, en ES y EN, qué falta para seguir. Contrato de fuente (la prueba real con base de datos está en backend/test/integration/es-525-postgres.cjs).
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8')
const copy = read('../src/context/contextCopy.ts'), form = read('../src/context/ParticipantContextForm.tsx'), css = read('../src/context/onboarding.css')

test('ES-525: el aviso «falta algo» existe en ES y EN y dice qué agregar', () => {
  assert.equal(copy.match(/context_needs_items:/g).length, 2)
  assert.match(copy, /context_needs_items: 'Falta un paso para tu camino:[^']*experiencia, un estudio, una habilidad o un idioma/)
  assert.match(copy, /context_needs_items: 'One step left for your path:[^']*experience, a study, a skill or a language/)
})
test('ES-525: el aviso solo sale cuando no hay experiencia, formación, habilidades ni idiomas, y usa tokens v7', () => {
  assert.match(form, /draft\.experience\.length \+ draft\.education\.length \+ draft\.declaredSkills\.length \+ draft\.languages\.length === 0 && <p role="note" className="context-needs">/)
  assert.match(css, /\.ob7 \.context-needs \{[^}]*var\(--v7-gold\)[^}]*var\(--v7-card\)/)
})

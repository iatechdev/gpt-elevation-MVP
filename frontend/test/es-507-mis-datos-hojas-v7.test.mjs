// ES-507: «Mis datos» y «Mis hojas de vida» con el diseño v7; el mapa ya no enlaza al modo avanzado.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = path => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')
const data = read('space/DataPage.tsx'); const resumes = read('context/resume/ResumesPage.tsx'); const css = read('space/personV7.css'); const parts = read('space/personV7.tsx')

test('las dos pantallas usan las piezas v7 y no las clases anteriores', () => {
  for (const [name, src] of [['DataPage', data], ['ResumesPage', resumes]]) {
    assert.match(src, /from '(\.\.\/)*(\.\.\/)?space\/personV7'|from '\.\/personV7'/, `${name} importa personV7`)
    assert.doesNotMatch(src, /className="(cg-|pg-)/, `${name} sin clases cg-/pg-`)
    assert.doesNotMatch(src, /style=\{\{/, `${name} sin estilos en línea`)
  }
})
test('el CSS v7 usa solo tokens: sin colores hexadecimales', () => {
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/)
  assert.match(css, /--v7-/)
})
test('los diálogos son nativos, con cierre por Esc y trampa de Tab', () => {
  assert.match(parts, /<dialog/); assert.match(parts, /showModal\(\)/); assert.match(parts, /onCancel/); assert.match(parts, /Tab/)
})
test('el aviso es una región viva siempre presente', () => {
  assert.match(parts, /aria-live|role="status"|role="alert"/)
})
test('el mapa ya no enlaza al modo avanzado', () => {
  const map = read('skill-map/screen/MapScreen.tsx'); const copy = read('skill-map/screen/mapCopy.ts')
  assert.doesNotMatch(map, /ms-more/); assert.doesNotMatch(map, /MAP_ROUTES\.legacy/); assert.doesNotMatch(copy, /\bmore:/)
})

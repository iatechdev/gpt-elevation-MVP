// ES-538 · textos de «Hablar» y del Mapa y foco del formulario de contexto: contratos de código fuente (sin IA, sin red).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8')
const talk = read('../src/camino/talk/talkCopy.ts')
const map = read('../src/skill-map/screen/mapCopy.ts')
const mapScreen = read('../src/skill-map/screen/MapScreen.tsx')
const form = read('../src/context/ParticipantContextForm.tsx')
const es = JSON.parse(read('../src/i18n/catalog/es.json')); const en = JSON.parse(read('../src/i18n/catalog/en.json'))

test('ES-538 privacidad de «Hablar»: separa quién lo ve de quién lo procesa, con «sin tu autorización», en ES y EN', () => {
  assert.doesNotMatch(talk, /Solo tú ves lo que escribes|Only you see what you write/)
  assert.match(talk, /Ninguna otra persona usuaria ni profesional ve lo que escribes aquí sin tu autorización/)
  assert.match(talk, /la plataforma lo procesa y lo envía a Anthropic, un proveedor externo de inteligencia artificial/)
  assert.match(talk, /No other user or professional sees what you write here without your permission/)
  assert.match(talk, /the platform processes it and sends it to Anthropic, an outside artificial intelligence provider/)
})

test('ES-538 las mismas frases en evidencias y hojas de vida ya no dicen «solo tú ves»', () => {
  for (const key of ['e2_priv', 'cv_priv']) {
    assert.doesNotMatch(es[key], /Solo tú ves/); assert.doesNotMatch(en[key], /Only you see/)
    assert.match(es[key], /sin tu autorización/); assert.match(en[key], /without your permission/)
  }
})

test('ES-538 contador: preguntas sugeridas y «no hace falta responderlas todas» (ES y EN); el máximo sigue siendo {max}', () => {
  assert.match(talk, /counter: 'Has respondido \{n\} de \{max\} preguntas sugeridas\. No hace falta responderlas todas\.'/)
  assert.match(talk, /counter: 'You have answered \{n\} of \{max\} suggested questions\. You don’t need to answer them all\.'/)
})

test('ES-538 Mapa: la leyenda de niveles coincide con la regla del servidor (nivel 1 sin «qué hiciste»; 2, 3 y 4 con él) y cada fila lleva su razón', () => {
  assert.match(map, /lv1: 'Hay un ejemplo, pero sin que cuentes qué hiciste\.'/)
  assert.match(map, /lv3: 'Dos ejemplos distintos en los que cuentas qué hiciste\.'/)
  assert.match(map, /lv1: 'There is one example, but without you saying what you did\.'/)
  assert.match(mapScreen, /row\.level !== null && <span className="ms-sk__why cm-muted">\{levelMeaning\(c, row\)\}<\/span>/)
})

test('ES-538 «Guardar contexto»: con campos con error el foco va al primero en orden de pantalla; sin campo, al aviso', () => {
  assert.match(form, /formRef\.current\?\.elements/)
  assert.match(form, /getAttribute\('aria-invalid'\) === 'true'/)
  assert.match(form, /firstInvalid\) \{ firstInvalid\.focus\(\); firstInvalid\.scrollIntoView/)
  assert.match(form, /else errorRef\.current\?\.focus\(\)/)
  assert.match(form, /<form ref=\{formRef\} noValidate/)
})

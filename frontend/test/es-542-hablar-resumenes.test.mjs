// ES-542 · «Hablar»: confirmar o corregir los resúmenes de la IA. Contratos de código fuente (sin IA, sin red).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8')
const page = read('../src/camino/talk/TalkPage.tsx'); const parts = read('../src/camino/talk/TalkSummaryActions.tsx'); const api = read('../src/camino/talk/talkApi.ts')
const copy = read('../src/camino/talk/talkSummaryCopy.ts')

test('ES-542 las acciones solo salen en mensajes de la IA que el servidor marcó con resumen, y no bloquean el envío', () => {
  assert.match(page, /\{message\.summary && <TalkSummaryActions/)
  assert.match(page, /describedBy=\{`cm-sum-\$\{message\.summary\.messageId\}`\}/)
  assert.doesNotMatch(parts, /disabled=\{[^}]*(chat|locked|atLimit)/) // nada ata la acción al campo de respuesta
  assert.doesNotMatch(page, /disabled=\{[^}]*summary/) // y el campo de respuesta no depende de revisar
})

test('ES-542 corregir: límite 300, no se guarda vacío, error conserva el texto y riesgo muestra la ayuda sin avanzar', () => {
  assert.match(parts, /SUMMARY_MAX = 300/); assert.match(parts, /maxLength=\{SUMMARY_MAX\}/)
  assert.match(parts, /draft\.trim\(\)\.length > 0 && !saving/)
  assert.match(parts, /if \(!result\.saved\) \{ setStatus\(\{ s: 'risk', reply: result\.reply \}\); return \}/)
  assert.match(parts, /catch \{ if \(mounted\.current\) setStatus\(\{ s: 'error' \}\) \}/)
  assert.doesNotMatch(parts, /setDraft\(''\)/) // un error nunca vacía lo escrito
})

test('ES-542 foco: al abrir va al título del panel y al cerrar vuelve al botón', () => {
  assert.match(parts, /title\.current\?\.focus\(\)/); assert.match(parts, /correctButton\.current \?\? confirmButton\.current\)\?\.focus\(\)/)
  assert.match(parts, /role="group" aria-label=\{c\.group\}/); assert.match(parts, /role="status"/)
})

test('ES-542 el cliente nunca pinta marcas ⟦⟧ y descarta resúmenes mal formados', () => {
  assert.match(api, /Number\.isSafeInteger\(s\.messageId\)/)
  assert.doesNotMatch(page + parts + copy, /⟦|⟧/)
  assert.match(api, /PUT'[^\n]*\/api\/user\/talk\/summary|\/api\/user\/talk\/summary\/\$\{messageId\}/)
})

test('ES-542 ES y EN con las mismas claves y marcadores; sin promesas ni términos clínicos', () => {
  const body = (lang) => copy.split(lang === 'es' ? 'const es = {' : 'const en: typeof es = {')[1].split('\n}\n')[0]
  const keys = (lang) => [...body(lang).matchAll(/(?:^ {2}|, )(\w+): '/gm)].map(m => m[1]).sort().join(',')
  assert.equal(keys('es'), keys('en')); assert.ok(keys('es').split(',').length >= 14)
  const marks = (lang) => [...body(lang).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',')
  assert.equal(marks('es'), marks('en'))
  assert.doesNotMatch(copy, /diagn|terapia|trastorno|empleo garantizado/i)
})

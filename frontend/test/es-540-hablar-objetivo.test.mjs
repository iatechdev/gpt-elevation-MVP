// ES-540 · «Hablar»: objetivo y contexto antes de la primera pregunta. Contratos de código fuente (sin IA, sin red).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8')
const page = read('../src/camino/talk/TalkPage.tsx'); const parts = read('../src/camino/talk/TalkPlanParts.tsx') + read('../src/camino/talk/talkPlanLogic.ts'); const api = read('../src/camino/talk/talkApi.ts')
const copy = read('../src/camino/talk/talkPlanCopy.ts')

test('ES-540 la primera pregunta espera a que se elijan objetivo y contexto; una conversación ya empezada no pide nada', () => {
  assert.match(page, /const planChosen = plan\?\.contextKind != null/)
  assert.match(page, /needsStart = loaded && facts\.length > 0 && messages\.length === 0 && !chat\.intent && !chat\.expired && planChosen/)
  assert.match(page, /setupNeeded = messages\.length === 0 && !chat\.intent && !planChosen/)
})

test('ES-540 nada viene preseleccionado: el contexto empieza en null y «Continuar»/«Empezar» exigen elegir', () => {
  assert.match(parts, /useState<ContextDraft>\(\{ kind: null, factId: null \}\)/)
  assert.match(parts, /goalReady = \(draft: GoalDraft\) => draft\.kind !== null \|\| draft\.text\.trim\(\)\.length > 0/)
  assert.match(parts, /disabled=\{!goalReady\(goal\)\}/); assert.match(parts, /disabled=\{!contextReady\(context, suggestedId\)\}/)
  assert.doesNotMatch(parts, /checked=\{true\}|defaultChecked/)
})

test('ES-540 «Continuar una conversación» solo al editar con respuestas; el setup nunca la ofrece', () => {
  assert.match(parts, /withContinue=\{false\}/); assert.match(parts, /withContinue=\{hasAnswers\}/)
  assert.match(page, /hasAnswers=\{\(count\?\.answers \?\? 0\) > 0\}/)
})

test('ES-540 un error de guardado conserva lo escrito y ofrece reintentar; con riesgo se muestra la ayuda y no se avanza', () => {
  assert.match(parts, /status\.s === 'risk'\) return <StateMessage kind="info" title=\{p\.riskTitle\}>\{status\.reply\}/)
  assert.match(parts, /status\.s === 'error'\) return <StateMessage kind="error"[^\n]*p\.saveRetry/)
  assert.match(parts, /if \(result\.saved\) \{ setStatus\(\{ s: 'idle' \}\); return result\.plan \}/)
  assert.match(api, /body\.saved === false && typeof body\.reply === 'string'/)
})

test('ES-540 editar el objetivo o cambiar la experiencia no toca los mensajes: solo PUT del plan, foco al panel y de vuelta al chip', () => {
  assert.match(parts, /goalInput\(goal\) : contextInput\(context, suggestedId\)/)
  assert.match(parts, /panel\.current\?\.focus\(\)/); assert.match(parts, /back\.current\?\.focus\(\)/)
  assert.doesNotMatch(parts, /\/api\/chat|history|clearMessages/)
})

test('ES-540 «ya puedes revisar tus ejemplos»: dos acciones, sin cambiar de pantalla ni decir que terminó', () => {
  assert.match(page, /\{p\.review\}/); assert.match(page, /\{p\.keep\}/); assert.match(page, /setKeepExploring\(true\)/)
  assert.doesNotMatch(copy, /terminó|ended|finished|completada|complete/i)
})

test('ES-540 ES y EN con las mismas claves y marcadores', () => {
  const grab = (lang) => [...copy.split(lang === 'es' ? 'const es = {' : 'const en: TalkPlanCopy = {')[1].split('\n}\n')[0].matchAll(/(?:^ {2}|, )(\w+): ['{]/gm)].map(m => m[1]).sort().join(',')
  assert.equal(grab('es'), grab('en'))
  const marks = (lang) => [...copy.split(lang === 'es' ? 'const es = {' : 'const en: TalkPlanCopy = {')[1].split('\n}\n')[0].matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',')
  assert.equal(marks('es'), marks('en'))
})

test('QA2-540-E1: con la experiencia elegida no disponible se avisa, se ofrece elegir otra y el chip no dice «todas»', () => {
  assert.match(api, /contextUnavailable: body\.contextUnavailable === true/)
  assert.match(page, /setUnavailable\(talk\.contextUnavailable\)/); assert.match(page, /<PlanBar p=\{p\} unavailable=\{unavailable\}/)
  assert.match(parts, /unavailable \? p\.unavailableChip/); assert.match(parts, /\{unavailable && !open && <StateMessage kind="info" title=\{p\.unavailableTitle\}/)
  assert.match(parts, /onClick=\{\(\) => openPanel\('context'\)\}>\{p\.chooseAnother\}/)
})

test('QA2-540-I2: el objetivo se guarda (con el filtro de riesgo) al pulsar «Continuar»: un texto con riesgo no llega a la pantalla siguiente', () => {
  assert.match(parts, /const validateGoal = async \(\) => \{ const saved = await run\(goalInput\(goal\)\); if \(saved\) setStep\('context'\) \}/)
  assert.match(parts, /if \(goalReady\(goal\) && !saving\) void validateGoal\(\)/)
})

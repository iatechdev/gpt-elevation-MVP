// ES-478: un envío fallido o el presupuesto agotado no pueden dejar a la persona sin poder escribir.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeIntent, sameSend } from '../src/space/api.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const controls = read('../src/space/ChatControls.tsx')
const composer = controls.slice(controls.indexOf('export function ChatInput'))
const hook = read('../src/space/usePersonalChat.ts')

test('ES-478: ni el envío sin confirmar ni el límite agotado deshabilitan la caja o «Enviar»', () => {
  assert.doesNotMatch(composer, /chat\.intent|exhausted|\boff\b/)
  assert.match(composer, /const canSend = !\(chat\.busy \|\| !chat\.loaded \|\| paused \|\| !chat\.input\.trim\(\)\)/)
  assert.match(composer, /disabled=\{chat\.busy \|\| !chat\.loaded \|\| paused\} onChange/)
  assert.match(composer, /disabled=\{!canSend\}>/)
})

test('ES-478: send() no se corta por tener un envío anterior sin confirmar', () => {
  const send = hook.slice(hook.indexOf('const send = async'), hook.indexOf('const continueReply'))
  assert.match(send, /if \(!enabled \|\| lock\.current \|\| !input\.trim\(\)/)
  assert.match(send, /sameSend\(intent, input, selected\.map\(e => e\.id\), mode\) \? intent : makeIntent/)
})

test('ES-478: el mismo texto y diario reutiliza el requestId; otro texto, otro diario u otro modo es un envío nuevo', () => {
  const intent = makeIntent('hola', 'es', [4, 9], 'req-12345678')
  assert.equal(sameSend(intent, '  hola ', [9, 4]), true)
  assert.equal(sameSend(intent, 'necesito ayuda', [4, 9]), false)
  assert.equal(sameSend(intent, 'hola', [4]), false)
  assert.equal(sameSend(intent, 'hola', []), false)
  assert.equal(sameSend(intent, 'hola', [4, 9], 'compass'), false)
  assert.equal(sameSend(null, 'hola', []), false)
})

test('ES-478: «Consultar estado» de un envío rechazado por presupuesto habla del límite', () => {
  assert.match(hook, /result\.code === 'ai_budget_exhausted' \? 'budgetGeneric' : 'sendError'/)
})

test('ES-478: Hablar no cierra la caja ni la pantalla por un envío fallido (solo por el arranque, el historial o un envío en curso)', () => {
  const talk = readFileSync(new URL('../src/camino/talk/TalkPage.tsx', import.meta.url), 'utf8')
  assert.match(talk, /const locked = busy \|\| !loaded/)
  assert.doesNotMatch(talk, /const locked = [^\n]*chat\.intent/)
  assert.match(talk, /const off = action\.status === 'error' && action\.code === 'ai_budget_not_configured'/)
  assert.match(talk, /disabled=\{locked \|\| atLimit\} onChange/) // ES-526: solo el tope de respuestas (dato del servidor) cierra la caja además de lo anterior
  assert.doesNotMatch(talk, /const atLimit = [^\n]*chat\.intent/)
})

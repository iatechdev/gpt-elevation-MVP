// ES-424: «Qué hacemos» y demostración de ejemplo fijo de la portada v7. El navegador lo mide scripts/es424-check.cjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { demoReducer, nextBlocked, quotedPhrase, rises, splitAround, START } from '../src/components/portada-v7/demoLogic.ts'

const read = (file) => fs.readFileSync(new URL(file, import.meta.url), 'utf8')
const catalog = new Map(JSON.parse(read('../../shared/landing-content.json')).map((e) => [e.key, e]))
const files = ['QueHacemos.tsx', 'Demostracion.tsx', 'demoLogic.ts'].map((f) => [f, read(`../src/components/portada-v7/${f}`)])
const run = (...actions) => actions.reduce(demoReducer, START)

test('ES-424: no se llega a «Tú decides» sin elegir; «Siguiente» queda bloqueado en la sugerencia', () => {
  assert.deepEqual(run({ type: 'next' }), { step: 1, decision: null })
  assert.equal(nextBlocked(run({ type: 'next' })), true)
  assert.deepEqual(run({ type: 'next' }, { type: 'next' }), { step: 1, decision: null })
  assert.deepEqual(run({ type: 'go', step: 2 }), { step: 1, decision: null })
  assert.deepEqual(run({ type: 'prev' }), START)
})

test('ES-424: «Sí» amanece desde el resultado; «No» deja el mapa nublado; volver a empezar olvida la decisión', () => {
  const yes = run({ type: 'next' }, { type: 'decide', decision: 'yes' })
  assert.equal(rises(yes), false, 'en la sugerencia todavía no')
  assert.equal(nextBlocked(yes), false)
  assert.equal(rises(demoReducer(yes, { type: 'next' })), true)
  assert.equal(rises(run({ type: 'next' }, { type: 'decide', decision: 'yes' }, { type: 'next' }, { type: 'next' }, { type: 'next' })), true, 'se queda en el paso 4')
  const no = run({ type: 'next' }, { type: 'decide', decision: 'no' }, { type: 'next' }, { type: 'next' })
  assert.equal(no.step, 3); assert.equal(rises(no), false)
  assert.deepEqual(demoReducer(no, { type: 'restart' }), START)
})

test('ES-424: la frase resaltada sale del texto de la sugerencia y está literal en la escena, en ES y EN', () => {
  for (const lang of ['es', 'en']) {
    const phrase = quotedPhrase(catalog.get('landing.portada.hint_body')[lang])
    assert.ok(phrase.length > 5, lang)
    const [before, mark, after] = splitAround(catalog.get('landing.portada.try_value')[lang], phrase)
    assert.equal(mark, phrase, lang); assert.equal(before + mark + after, catalog.get('landing.portada.try_value')[lang])
  }
  assert.deepEqual(splitAround('texto', ''), ['texto', '', '']); assert.deepEqual(splitAround('texto', 'otra'), ['texto', '', ''])
})

test('ES-424: sin red ni guardado; solo textos del catálogo (todas las claves existen en ES y EN); sin porcentajes ni la frase de 18+', () => {
  for (const [name, code] of files) assert.doesNotMatch(code, /fetch\(|XMLHttpRequest|axios|sendBeacon|WebSocket|localStorage|sessionStorage|indexedDB|document\.cookie|\/api\/|lang ===/, name)
  const source = files.map(([, c]) => c).join('\n')
  const keys = [...source.matchAll(/\bp\('([a-z0-9_.]+)'\)/g)].map((m) => `landing.portada.${m[1]}`)
  for (const m of source.matchAll(/text\('(landing\.[a-z0-9_.]+)'\)/g)) keys.push(m[1])
  for (const n of [1, 2, 3, 4]) keys.push(`landing.portada.not.${n}`, `landing.portada.demo.s${n}.t`)
  for (const n of [1, 2, 4]) keys.push(`landing.portada.demo.s${n}.b`)
  for (const k of ['demo.s3.yes', 'demo.s3.no', 'demo.alt0', 'demo.alt1', 'demo.cap.coord', 'demo.cap.plan', 'demo.cap.listen', 'demo.cap.present']) keys.push(`landing.portada.${k}`)
  assert.ok(keys.length > 35, String(keys.length))
  for (const key of keys) {
    const entry = catalog.get(key)
    assert.ok(entry && entry.es && entry.en, key)
    assert.doesNotMatch(`${entry.es} ${entry.en}`, /%|\b18\b/, key)
  }
  assert.doesNotMatch(source, /p\('adults'\)/)
})

test('ES-424: cada sección en su archivo y CSS limitado a .v7; en el contenedor solo se montan sus huecos; el mapa es la escena quieta y sin sendero', () => {
  for (const sheet of ['que-hacemos.css', 'demostracion.css']) {
    const css = read(`../src/components/portada-v7/${sheet}`)
    const selectors = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{/g, '').split('}').map((r) => r.split('{')[0].trim()).filter(Boolean)
    for (const s of selectors.flatMap((x) => x.split(',')).map((x) => x.trim())) assert.match(s, /^\.v7 /, `${sheet}: ${s}`)
  }
  const container = read('../src/components/portada-v7/LandingV7.tsx')
  assert.match(container, /data-slot="como-funciona" tabIndex=\{-1\}><QueHacemos text=\{text\} \/>/)
  assert.match(container, /data-slot="demostracion" tabIndex=\{-1\}><Demostracion text=\{text\} \/>/)
  assert.match(files[1][1], /<AmanecerScene plain paused stage=\{risen \? 1 : 0\}/)
})

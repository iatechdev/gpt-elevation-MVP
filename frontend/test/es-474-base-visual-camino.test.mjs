// ES-474: base visual del camino (diseño aprobado en ES-466). Tokens, textos ES/EN, menú de 4 secciones y componentes sin lógica de negocio.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { caminoCopy } from '../src/camino/copy.ts'
import { shellCopy } from '../src/shell/copy.ts'
import { PERSON_GROUPS, groupsFor } from '../src/shell/navGroups.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const css = read('../src/camino/camino.css')
const landing = read('../src/components/portada-v7/landing-v7.css')
const app = read('../src/App.tsx')
const DIR = new URL('../src/camino/', import.meta.url)

test('ES-474: los tokens --v7-* del camino son los de la portada (claro y oscuro) y solo se añade --elv-control', () => {
  for (const token of ['bg', 'ink', 'muted', 'line', 'card', 'ind', 'ind2', 'on-ind', 'coral', 'gold', 'teal', 'soft-ind', 'soft-teal', 'soft-gold', 'soft-coral']) {
    const own = new RegExp(`--v7-${token}: ([^;]+);`).exec(css)?.[1]
    const theirs = new RegExp(`--v7-${token}:([^;]+);`).exec(landing)?.[1]
    assert.equal(own?.trim(), theirs?.trim(), `--v7-${token} claro`)
  }
  const dark = css.slice(css.indexOf("[data-theme='dark'] {"))
  for (const token of ['bg', 'ink', 'muted', 'card', 'ind', 'on-ind']) assert.match(dark, new RegExp(`--v7-${token}: `), `--v7-${token} oscuro`)
  assert.match(css, /--elv-control: #6d729c/); assert.match(css, /--elv-control: #8d93cf/)
})

test('ES-474: tema claro por defecto (sin prefers-color-scheme) y selector existente; todo el CSS cuelga de .elv-v7 o de .cm-*', () => {
  assert.doesNotMatch(css, /prefers-color-scheme/)
  assert.match(read('../src/camino/components.tsx'), /data-theme=\{theme === 'dark' \? 'dark' : 'light'\}/)
  for (const line of css.split('\n').filter(l => /^[.@a-z]/.test(l) && !l.startsWith('@') && !l.startsWith('textarea'))) assert.match(line, /^\.(elv-v7|cm-)/, line.slice(0, 60))
})

test('ES-474: objetivos táctiles de 44 px y foco visible', () => {
  assert.match(css, /--elv-touch: 2\.75rem/)
  assert.match(css, /\.cm-btn \{[^}]*min-height: var\(--elv-touch\)/); assert.match(css, /\.cm-input \{[^}]*min-height: var\(--elv-touch\)/)
  assert.match(css, /:focus-visible \{ outline: 3px solid/)
})

test('ES-474: textos ES/EN con las mismas claves, sin «piloto» ni «sin revisión legal»', () => {
  assert.deepEqual(Object.keys(caminoCopy.es).sort(), Object.keys(caminoCopy.en).sort())
  assert.deepEqual(Object.keys(shellCopy.es).sort(), Object.keys(shellCopy.en).sort())
  const all = JSON.stringify([caminoCopy, ['grpPath', 'pathCv', 'pathTalk', 'pathMap', 'pathDelivery'].map(k => [shellCopy.es[k], shellCopy.en[k]])]).toLowerCase()
  assert.doesNotMatch(all, /piloto|pilot|sin revisi[oó]n legal|without legal review/)
  for (const lang of ['es', 'en']) for (const [key, value] of Object.entries(caminoCopy[lang])) assert.ok(value.trim(), `${lang}.${key}`)
})

test('ES-474: ningún componente del camino lleva texto fijo, llama al servidor ni usa la palabra «piloto»', () => {
  for (const file of readdirSync(DIR).filter(name => /\.tsx?$/.test(name) && name !== 'copy.ts')) {
    const source = read(`../src/camino/${file}`)
    // ES-467 añadió UNA lectura, aislada en caminoApi.ts; las piezas siguen sin red
    if (file !== 'caminoApi.ts') assert.doesNotMatch(source, /fetch\(|apiFetch|localStorage\.setItem|\/api\//, `${file}: sin red ni escrituras`)
    assert.doesNotMatch(source.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''), /piloto/i, file)
    // el texto visible sale de copy.ts: un literal en JSX entre > y < con letras (fuera de expresiones) es texto fijo
    const jsx = source.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')
    assert.doesNotMatch(jsx, />\s*[A-Za-zÁÉÍÓÚáéíóúñ][^<>{}=]{3,}</, `${file}: texto fijo en JSX`)
  }
})

test('ES-474: menú de 4 secciones (Hoja de vida, Hablar, Mapa, Entrega) en la navegación de persona, con rutas reales y sin enlaces repetidos', () => {
  const group = PERSON_GROUPS.find(g => g.title === 'grpPath')
  assert.deepEqual(group.items.map(i => i.label), ['pathCv', 'pathTalk', 'pathMap', 'pathDelivery'])
  assert.deepEqual(group.items.map(i => i.to), ['/app/context/resumes', '/app/talk', '/app/skill-map', '/app/delivery'])
  const links = PERSON_GROUPS.flatMap(g => g.items)
  assert.equal(new Set(links.map(l => l.to)).size, links.length)
  for (const link of links) assert.ok(app.includes(`path="${link.to}"`), link.to)
  // sin romper lo anterior: las rutas que salieron del menú principal siguen existiendo
  for (const to of ['/app/chat', '/app/skill-map', '/app/context/resumes', '/app/diary', '/app/evidence', '/app/next-step']) assert.ok(app.includes(`path="${to}"`), to)
  assert.deepEqual(groupsFor('user').find(g => g.title === 'grpPath').items.length, 4)
  assert.deepEqual(groupsFor('superadmin').find(g => g.title === 'grpPath').items.map(i => i.label), ['pathMap']) // ES-469: «Hablar» es la conversación guiada, solo persona; el chat de siempre sigue en «Acompañamiento»
})

test('ES-474: la página de piezas y el marcador de Entrega están en App.tsx', () => {
  assert.match(app, /path="\/design-system\/camino" element=\{<CaminoKitPage \/>\}/)
  assert.match(app, /path="\/app\/delivery" element=\{<DeliveryPage \/>\}/)
})

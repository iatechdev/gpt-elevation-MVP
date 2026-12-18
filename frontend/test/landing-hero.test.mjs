import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { doorTarget, splitLastWord } from '../src/content/landingDoors.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const component = read('../src/components/landing/HeroDoors.tsx')
const page = read('../src/pages/LandingLegacy.tsx')
const css = read('../src/components/landing/landing.css') + read('../src/components/landing/landingScope.css') // ES-155 C: las reglas de las secciones viven en landingScope.css
const catalog = JSON.parse(read('../../shared/landing-content.json'))
test('ES-63: ambas puertas conservan /login con o sin sesión, para cualquier rol', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window')
  try {
    for (const role of [null, 'user', 'admin', 'superadmin', 'therapist', 'board']) {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: {
        getItem: key => key === 'elevation_token' ? (role ? 'synthetic-session' : null) : role,
      } } })
      assert.equal(doorTarget(), '/login', role ?? 'visitor')
    }
    Object.defineProperty(globalThis, 'window', { configurable: true, get() { throw new Error('No browser storage') } })
    assert.equal(doorTarget(), '/login')
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original)
    else delete globalThis.window
  }
})

test('ES-63: el titular subraya solo la última palabra y no pierde texto', () => {
  assert.deepEqual(splitLastWord('Lo que has vivido cuenta.'), { head: 'Lo que has vivido ', last: 'cuenta.' })
  assert.deepEqual(splitLastWord('What you have lived counts.'), { head: 'What you have lived ', last: 'counts.' })
  assert.deepEqual(splitLastWord('Hola'), { head: '', last: 'Hola' })
  assert.deepEqual(splitLastWord(''), { head: '', last: '' })
  for (const title of ['Una  dos   tres ', 'a\nb']) {
    const { head, last } = splitLastWord(title)
    assert.equal(head + last, title)
  }
})

test('ES-63: el catálogo trae los textos aprobados del diseño en ES y EN', () => {
  const byKey = Object.fromEntries(catalog.map(entry => [entry.key, entry]))
  assert.equal(byKey['landing.hero.title'].es, 'Lo que has vivido cuenta.')
  assert.equal(byKey['landing.hero.title'].en, 'What you have lived counts.')
  assert.equal(byKey['landing.doors.1.label'].es, 'Hacer espacio')
  assert.equal(byKey['landing.doors.2.label'].en, 'Look again')
  assert.equal(byKey['landing.doors.go'].es, 'Empezar')
  for (const key of ['hero.label', 'hero.subtitle', 'doors.1.title', 'doors.1.desc', 'doors.2.title', 'doors.2.desc']) {
    assert.ok(byKey[`landing.${key}`]?.es && byKey[`landing.${key}`]?.en, key)
  }
})

test('ES-63: el componente solo usa claves landing.* existentes, sin HTML inyectado ni datos', () => {
  const keys = new Set(catalog.map(entry => entry.key))
  const used = [...component.matchAll(/text\(['`](landing\.[^'`]+)['`]\)/g)].map(match => match[1])
    .flatMap(key => key.includes('${n}') ? [1, 2].map(n => key.replace('${n}', n)) : [key])
  assert.ok(used.length >= 7)
  for (const key of used) assert.ok(keys.has(key), `clave inexistente: ${key}`)
  assert.doesNotMatch(component, /dangerouslySetInnerHTML|<form|<input|fetch\(|localStorage\.setItem/)
  assert.equal((component.match(/<Link /g) ?? []).length, 1) // un solo enlace, repetido para las dos puertas
  assert.match(component, /const doors = \[1, 2\]/)
})

test('ES-63 (ES-155 C): la portada nueva ya no monta HeroDoors (lo reemplaza el hero Cartografía) ni usa el héroe anterior ni la imagen externa', () => {
  assert.ok(!page.includes('<HeroDoors') && page.includes('<Hero text={text} />'))
  assert.doesNotMatch(page, /unsplash|hero_title|hero_badge|cta_secondary/)
})

test('QA-LAND-01: el héroe y las puertas van en el marco centrado de 1080 px de la maqueta', () => {
  assert.match(css, /\.landing-frame \{[^}]*max-width: 1080px[^}]*margin-inline: auto[^}]*border-inline: 1px solid/);
  assert.match(css, /\.landing-frame \{[^}]*--landing-gutter: clamp\(1rem, 2\.6vw, 1\.75rem\)/);
})

test('ES-63: estilos con foco ocre, objetivos de 44 px, una columna < 640 px y sin movimiento', () => {
  assert.match(css, /\.landing-door:focus-visible/)
  assert.match(css, /\.landing-door \{[^}]*min-height: 44px/)
  assert.match(css, /@media \(min-width: 40rem\)[^]*repeat\(2, minmax\(0, 1fr\)\)/)
  assert.match(css, /prefers-reduced-motion: reduce/)
  assert.match(css, /\.landing-scope :is\(button, a\):focus-visible \{ outline: 3px solid var\(--color-secondary\)/)
})

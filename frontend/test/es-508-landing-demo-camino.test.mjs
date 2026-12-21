// ES-508: demo tocable de «Mi camino» en la landing (maqueta «Landing v2»). Estado local 0..3, anuncio por texto, textos ES/EN, sin aria-hidden, movimiento solo con data-motion.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { PILOT_COPY } from '../src/components/landing-pilot/pilotCopy.ts'
import { peekAnnouncement, peekStatus } from '../src/components/landing-pilot/peekView.ts'

const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8')
const demo = read('../src/components/landing-pilot/PeekDemo.tsx'), page = read('../src/components/landing-pilot/LandingPilot.tsx'), css = read('../src/components/landing-pilot/pilot.css')

test('ES-508: estado de cada paso según sp (Listo < sp, En curso = sp, Pendiente > sp)', () => {
  assert.deepEqual([0, 1, 2].map(i => peekStatus(i, 0)), ['now', 'pending', 'pending'])
  assert.deepEqual([0, 1, 2].map(i => peekStatus(i, 2)), ['done', 'done', 'now'])
  assert.deepEqual([0, 1, 2].map(i => peekStatus(i, 3)), ['done', 'done', 'done'])
})

test('ES-508: anuncio «Listo el paso N. Ahora: X.» y cierre, ES y EN; vacío al inicio', () => {
  for (const lang of ['es', 'en']) {
    const c = PILOT_COPY[lang]
    assert.equal(peekAnnouncement(c, 0), '')
    assert.equal(peekAnnouncement(c, 1), c.peekStep.replace('{n}', '1').replace('{name}', c.peek[1].title))
    assert.equal(c.peek.length, 5) // ES-517: los cinco pasos, igual que el resto de la landing
    assert.equal(peekAnnouncement(c, 4), c.peekStep.replace('{n}', '4').replace('{name}', c.peek[4].title)); assert.equal(peekAnnouncement(c, 5), c.peekEnd)
  }
  assert.equal(peekAnnouncement(PILOT_COPY.es, 2), 'Listo el paso 2. Ahora: Mapa.')
  assert.equal(peekAnnouncement(PILOT_COPY.en, 1), 'Step 1 done. Now: Talk.')
  assert.equal(PILOT_COPY.es.peekEnd, 'Terminaste los cinco pasos del ejemplo.'); assert.equal(PILOT_COPY.en.peekEnd, 'You finished all five steps of the example.')
  assert.deepEqual([PILOT_COPY.es.peek[4].title, PILOT_COPY.en.peek[4].title], ['Entrega', 'Delivery'])
})

test('ES-508: textos de la maqueta en ES y EN', () => {
  assert.deepEqual([PILOT_COPY.es.peekTitle, PILOT_COPY.es.peekExample, PILOT_COPY.es.peekTry, PILOT_COPY.es.peekReset, PILOT_COPY.es.peekDone], ['Mi camino', 'Ejemplo, no son datos de nadie', 'Probar «Continuar»', 'Volver a empezar', 'Listo'])
  assert.deepEqual([PILOT_COPY.en.peekTitle, PILOT_COPY.en.peekExample, PILOT_COPY.en.peekTry, PILOT_COPY.en.peekReset, PILOT_COPY.en.peekDone], ['My path', 'Example, not anyone’s data', 'Try “Continue”', 'Start over', 'Done'])
})

test('ES-508: la demo ya no es una figura aria-hidden; botón con tope en 3, «Volver a empezar» devuelve el foco, región en vivo', () => {
  assert.match(page, /<PeekDemo c=\{c\} \/>/); assert.doesNotMatch(demo, /aria-hidden="true">\{c\.peek/)
  assert.match(demo, /Math\.min\(c\.peek\.length, s \+ 1\)/); assert.match(demo, /goRef\.current\?\.focus\(\)/); assert.match(demo, /role="status"/)
  assert.match(demo, /type="button"/)
})

test('ES-508: estilos: now índigo, done teal con ✓ (no solo color), pulso solo con data-motion, objetivo ≥ 44 px, la insignia envuelve', () => {
  assert.match(css, /\.lp-peek__li--now \{[^}]*var\(--v7-soft-ind\)/); assert.match(css, /\.lp-peek__li--done \{[^}]*var\(--v7-soft-teal\)[^}]*|\.lp-peek__li--done \{[^}]*var\(--v7-teal\)/)
  assert.match(css, /\.v7\.lp\[data-motion='on'\] \.lp-peek__li--now \.lp-peek__dot \{ animation: lp-pulse/)
  assert.doesNotMatch(css.replace(/\.v7\.lp\[data-motion='on'\][^\n]*lp-pulse[^\n]*/g, ''), /animation: lp-pulse/)
  assert.match(css, /\.lp-peek__act \.v7-btn \{ min-height: 44px/); assert.match(css, /\.lp-peek__ex \{ white-space: normal/)
  assert.match(demo, /<path d="M4\.5 10\.5/)
})

// ES-492: landing v2 (maqueta aprobada el 19-dic-2026). Textos fijos intactos, privacidad solo reordenada, movimiento gobernado por una sola regla, sin imágenes ni video ni tokens nuevos.
import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import { PILOT_COPY } from '../src/components/landing-pilot/pilotCopy.ts'
import { motionOn, splitAtSentences } from '../src/components/landing-pilot/pilotUi.ts'

const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8')
const page = read('../src/components/landing-pilot/LandingPilot.tsx')
const scene = read('../src/components/landing-pilot/PilotScene.tsx')
const css = read('../src/components/landing-pilot/pilot.css')

// ES-547: huella EN actualizada a propósito (solo «abilities» → «skills», unificación de términos; ES sin cambio).
// ES-535: huella actualizada a propósito (quitar «respaldo» de los pasos 2 y 3, ES y EN; antes/después en el ticket ES-535). Huella (sha256) de los textos que la v2 NO puede cambiar, tomada de main antes de esta rama: privacidad, límites de cada paso, ayuda, «lo que no es», principios y cierre.
const FIXED = { es: '1c5ca9696f98fbf7c07ecfe39d10d440f585fd9f1ec0e5610d718054727f4b4b', en: '88d06524dac635c01e5f02c6dbfe9e4c30f100c618ece4d1eb162fa58f69e7d0' }
const fixedPart = c => ({ pilotTitle: c.pilotTitle, pilotBody: c.pilotBody, stepsLede: c.stepsLede, steps: c.steps.filter(step => step.title !== 'Dirección' && step.title !== 'Direction').map(({ title, does, gets, limit }, i) => ({ n: i + 1, title, does, gets, limit })) /* ES-513: sin el paso nuevo «Dirección», los cuatro de siempre no cambiaron */, priv: c.priv, deletionContact: c.deletionContact, deletionNoContact: c.deletionNoContact, helpTitle: c.helpTitle, helpBody: c.helpBody, notTitle: c.notTitle, notItems: c.notItems, principles: c.principles, chips: c.chips, peek: c.peek.filter(item => !['Dirección', 'Direction', 'Entrega', 'Delivery'].includes(item.title)) /* ES-517: sin la fila nueva «Entrega» de la demo */, finalTitle: c.finalTitle, finalBody: c.finalBody })

test('ES-492: las frases de privacidad, límites, ayuda y cierre no cambiaron ni una palabra (ES y EN)', () => {
  for (const lang of ['es', 'en']) assert.equal(crypto.createHash('sha256').update(JSON.stringify(fixedPart(PILOT_COPY[lang]))).digest('hex'), FIXED[lang], lang)
})

test('ES-492: los textos nuevos (subtítulo, frase de calma, título cálido por paso) existen en ES y EN y no prometen nada', () => {
  for (const lang of ['es', 'en']) {
    const c = PILOT_COPY[lang]
    const fresh = [c.lede, c.calm, ...c.steps.map(step => step.heading)]
    for (const text of fresh) assert.ok(text.trim().length > 8, text)
    assert.doesNotMatch(fresh.join(' ').toLowerCase(), /garantiz|guarantee|empleo seguro|conseguir[áa]s|you will (get|find)|resultados? (seguros?|garantizados?)|terapia curativa/)
  }
  assert.deepEqual(PILOT_COPY.es.steps.map(step => step.heading), ['Cuéntanos de dónde vienes', 'Conversemos un rato', 'Mira lo que ya sabes hacer', 'Mira hacia dónde puedes apuntar', 'Llévate tu hoja nueva'])
  assert.match(read('../src/components/landing-pilot/pilotCopy.ts'), /BORRADOR para revisión de tono \(guía Brújula\)/)
})

test('ES-492: «Quién lo ve» se parte solo en sus puntos finales y unir los párrafos devuelve el texto original', () => {
  for (const lang of ['es', 'en']) {
    const body = PILOT_COPY[lang].priv[1].body
    const parts = splitAtSentences(body)
    assert.equal(parts.length, 3, lang)
    assert.equal(parts.join(' '), body)
    for (const part of parts) assert.match(part, /[.]$/)
  }
  assert.match(page, /i === 1 \? splitAtSentences\(row\.body\) : \[row\.body\]/) // solo esa fila; las demás quedan en un párrafo
})

test('ES-492: una sola regla de movimiento (sin «reducir movimiento» Y sin pausa) y todo el CSS animado cuelga de ella', () => {
  assert.equal(motionOn(false, false), true); assert.equal(motionOn(true, false), false); assert.equal(motionOn(false, true), false); assert.equal(motionOn(true, true), false)
  assert.match(page, /data-motion=\{moving \? 'on' : 'off'\}/); assert.match(page, /motionOn\(paused, reducedMotion\)/)
  assert.doesNotMatch(page, /AmanecerScene|useSceneAutoplay/) // la escena «amanecer» sigue en la portada v7; aquí no se monta
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const keyframes = [...body.matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1]); assert.ok(keyframes.length >= 10)
  const rules = body.replace(/@keyframes [\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '').split('}').map(r => r.trim()).filter(Boolean)
  for (const rule of rules) {
    if (!/\banimation\s*:|\banimation-delay\s*:|\btransition\s*:/.test(rule)) continue
    assert.match(rule, /\[data-motion='on'\]|prefers-reduced-motion/, `movimiento fuera de data-motion: ${rule.slice(0, 80)}`)
  }
  assert.match(body, /@media \(prefers-reduced-motion: reduce\) \{ \.v7\.lp, \.v7\.lp \* \{ animation: none !important; transition: none !important; \} \}/)
  for (const name of keyframes) assert.match(body, new RegExp(`animation(?:-name)?:[^;]*\\b${name}\\b`), name) // ninguna animación sin usar
  assert.match(page, /aria-pressed=\{paused\}/); assert.match(page, /c\.pause/)
})

test('ES-492: los tokens nuevos son los cuatro de movimiento y nada más; sin colores fijos ni otras variables', () => {
  const root = css.match(/\.v7\.lp \{([^}]*)\}/)[1]
  assert.deepEqual([...root.matchAll(/(--[a-z0-9-]+)\s*:/g)].map(m => m[1]), ['--elv-ease', '--elv-dur-1', '--elv-dur-2', '--elv-dur-3'])
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/)
})

test('ES-492: sin imágenes ni video ni dependencias nuevas; el paisaje es un SVG en línea, decorativo, con los cinco faroles fijos', () => {
  for (const source of [page, scene]) assert.doesNotMatch(source, /<img|<video|<picture|<canvas|\.png|\.jpe?g|\.webp|\.gif|\.mp4|\.webm|url\((?!#)/i)
  assert.match(scene, /aria-hidden="true"/); assert.match(scene, /LANTERNS[^=]*= \[\[70, 352, 1\], \[195, 294, 2\], \[118, 214, 3\], \[224, 190, 4\], \[304, 150, 5\]\]/)
  assert.doesNotMatch(scene, /getTotalLength|getPointAtLength|useEffect|useLayoutEffect/) // las posiciones no se calculan al cargar
  assert.deepEqual(Object.keys(JSON.parse(read('../package.json')).dependencies).sort(), ['@fontsource-variable/inter', '@fontsource/barlow', '@fontsource/barlow-condensed', '@fontsource/spectral', '@tailwindcss/vite', 'react', 'react-dom', 'react-icons', 'react-router-dom', 'tailwindcss'])
})

test('ES-492: los tres «no» van después de la ilustración, el paso 4 no dibuja línea y el contenido es el mismo con o sin movimiento', () => {
  assert.ok(page.indexOf('lp-hero__scene') < page.indexOf('lp-hero__facts'))
  assert.match(page, /i < c\.steps\.length - 1 && <svg className="lp-seg"/)
  assert.doesNotMatch(page, /data-motion=\{[^}]*\?\s*<|moving &&|moving \?\s*</) // el movimiento solo cambia atributos, nunca el contenido
  assert.match(page, /<ol className="lp-steps" aria-label=\{c\.stepsLabel\}>/); assert.equal((page.match(/<h1/g) ?? []).length, 1)
})

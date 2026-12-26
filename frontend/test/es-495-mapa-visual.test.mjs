// ES-495: «Tu mapa» (paso 3): geometría, filas, textos y estructura accesible. Se ejecuta el TS de producción (no una reimplementación).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ts from 'typescript'

const read = f => readFileSync(new URL(f, import.meta.url), 'utf8')
const moduleUrl = (file, replace = []) => {
  let source = read(file)
  for (const [a, b] of replace) source = source.replace(a, b)
  const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText
  return 'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
}
const geo = await import(moduleUrl('../src/skill-map/screen/mapGeometry.ts'))
const copyUrl = moduleUrl('../src/skill-map/screen/mapCopy.ts')
const { mapCopy, fill } = await import(copyUrl)
const modelUrl = moduleUrl('../src/skill-map/model.ts')
const radarUrl = moduleUrl('../src/skill-map/radar.ts', [["from './model'", `from '${modelUrl}'`]])
const view = await import(moduleUrl('../src/skill-map/screen/mapView.ts', [["from '../radar'", `from '${radarUrl}'`], ["from './mapCopy'", `from '${copyUrl}'`]]))

const track = (level, n = 1, extra = {}) => ({ level, state: 'initial', stale: false, catalogOutdated: false, confidence: 'low', confidenceReason: { es: 'x' }, evidenceCount: level === null ? 0 : n, authoring: 'person', rationale: null, needsReview: false, ...extra })
const skill = (key, self = null, labels = { es: key, en: key }) => ({ skillKey: key, type: 'transversal', labels, rubric: { levels: { 1: { es: 'a' }, 2: { es: 'b' }, 3: { es: 'c' }, 4: { es: 'd' } }, source: 's', verifiedAt: '2026-01-01T00:00:00Z' }, self, review: null, state: 'no_evidence' })
const names = ['Organización', 'Comunicación', 'Trabajo en equipo', 'Atención a personas', 'Resolución de problemas', 'Hojas de cálculo', 'Planificación']
const example = { catalogVersion: 1, skills: [4, 3, 2, 3, 1, null, null].map((level, i) => skill('k' + i, level === null ? null : track(level, [3, 2, 1, 3, 1][i]), { es: names[i], en: 'N' + i })) }

test('ES-495 geometría: coincide con la maqueta aprobada (7 capacidades, niveles 4,3,2,3,1, dos sin evidencia)', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(i => { const m = geo.radarMarker(i, 7); return [m.left, m.top] }),
    [[50, 9], [78.7, 24.4], [85.7, 59.1], [65.9, 87], [34.1, 87], [14.3, 59.1], [21.3, 24.4]])
  assert.equal(geo.radarRing(7, 4).split(' ')[0], '225.0,36.0')
  const { path, dots } = geo.radarPath([4, 3, 2, 3, 1, null, null])
  assert.equal(path, 'M225.0 36.0L321.8 123.8M321.8 123.8L305.4 219.4M305.4 219.4L278.7 312.5M278.7 312.5L207.1 238.2')
  assert.equal(dots.length, 5)
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(i => geo.reliefX(i, 7).toFixed(1)), ['7.0', '21.3', '35.7', '50.0', '64.3', '78.7', '93.0'])
  assert.deepEqual([1, 2, 3, 4].map(geo.reliefY), [69, 52, 35, 18])
})
test('ES-495 sin evidencia no es cero: el radar no dibuja punto ni trazo y el relieve deja el suelo', () => {
  const none = geo.radarPath([null, null, null])
  assert.equal(none.dots.length, 0); assert.equal(none.path, '')
  assert.equal(geo.radarPath([null, 2, null]).path, '') // un solo punto: sin segmento, solo el punto
  assert.equal(geo.reliefY(null), geo.RELIEF.ground)
  assert.ok(geo.reliefPath([null, null]).startsWith('M0 100 L0.0 86.0'))
})
test('ES-495 geometría: de 1 a 24 capacidades, todo dentro del lienzo y sin NaN', () => {
  for (const total of [1, 2, 5, 12, 24]) {
    const levels = Array.from({ length: total }, (_, i) => (i % 5 === 4 ? null : (i % 4) + 1))
    for (const p of geo.radarPath(levels).dots) assert.ok(p.x >= 0 && p.x <= 450 && p.y >= 0 && p.y <= 402)
    for (let i = 0; i < total; i++) { const m = geo.radarMarker(i, total); assert.ok(m.left >= 0 && m.left <= 100 && m.top >= 0 && m.top <= 100) }
    assert.ok(!/NaN|undefined/.test(geo.reliefPath(levels) + geo.radarRing(total, 3)))
  }
  assert.equal(geo.reliefPath([]), '')
})
test('ES-495 filas: nivel de la autoevaluación vigente, orden y numeración del catálogo; sin evidencia = null con 0 respaldos', () => {
  const rows = view.mapRows(example, 'es')
  assert.deepEqual(rows.map(r => [r.n, r.level, r.backings]), [[1, 4, 3], [2, 3, 2], [3, 2, 1], [4, 3, 3], [5, 1, 1], [6, null, 0], [7, null, 0]])
  assert.equal(view.withLevel(rows).length, 5); assert.equal(view.withoutLevel(rows).length, 2)
  assert.equal(view.mapRows(example, 'en')[0].name, 'N0')
  assert.equal(view.mapRows({ catalogVersion: 1, skills: [skill('a', null, { es: 'Solo español' })] }, 'en')[0].name, 'Solo español')
  const stale = view.mapRows({ catalogVersion: 1, skills: [skill('a', track(3, 1, { stale: true, state: 'stale' }))] }, 'es')[0]
  assert.equal(stale.level, null) // una autoevaluación desactualizada no aporta nivel
  assert.equal(view.mapRows({ catalogVersion: 1, skills: [skill('a', track(null))] }, 'es')[0].level, null)
})
test('ES-495 extras del servidor de respaldos: solo se usan si llegan; needsLead solo en nivel 3', () => {
  const rows = view.mapRows(example, 'es', { perSkill: { k3: { backings: 4, needsLead: true }, k0: { needsLead: true } } })
  assert.equal(rows[3].needsLead, true); assert.equal(rows[3].backings, 4); assert.equal(rows[0].needsLead, false)
  assert.equal(view.levelMeaning(mapCopy.es, rows[3]), fill(mapCopy.es.lv3NeedsLead, { n: 4 }))
  assert.equal(view.levelMeaning(mapCopy.es, view.mapRows(example, 'es')[3]), mapCopy.es.lv3)
})
test('ES-495 textos de nivel: singular/plural, «sin evidencia todavía», aria de cada marcador', () => {
  const c = mapCopy.es, rows = view.mapRows(example, 'es')
  assert.equal(view.backingsText(c, 1), '1 ejemplo'); assert.equal(view.backingsText(c, 3), '3 ejemplos')
  assert.equal(view.rowAria(c, rows[0]), 'Organización: Nivel 4 de 4'); assert.equal(view.rowAria(c, rows[5]), 'Hojas de cálculo: Sin evidencia todavía')
  assert.equal(view.noneCountText(c, 1), '1 capacidad sin evidencia todavía'); assert.equal(view.noneCountText(c, 2), '2 capacidades sin evidencia todavía')
  assert.equal(view.rowAria(mapCopy.en, view.mapRows(example, 'en')[2]), 'N2: Level 2 of 4')
  assert.equal(view.pendingText(c, 1), 'Tienes 1 ejemplo de tu trabajo por confirmar'); assert.equal(view.pendingText(c, 2), 'Tienes 2 ejemplos de tu trabajo por confirmar')
  assert.equal(view.showNames(rows), true); assert.equal(view.showNames(Array(13).fill(rows[0])), false)
})
test('ES-495 textos: ES y EN con las mismas claves, ninguna vacía; sin porcentajes, sin «puntos fuertes» ni «punto a mejorar», sin promesas', () => {
  assert.deepEqual(Object.keys(mapCopy.es).sort(), Object.keys(mapCopy.en).sort())
  for (const lang of ['es', 'en']) {
    for (const [key, value] of Object.entries(mapCopy[lang])) {
      assert.ok(value.trim().length > 0, `${lang}.${key} vacío`)
      assert.ok(!/%|reemplaz|replace(d|ment)? by|empleo garantizado|guarantee|diagn[oó]stic[oa] de|puntos? fuertes?|a mejorar|strengths?|to improve|weakness|debilidad/i.test(value), `${lang}.${key}: ${value}`)
    }
  }
  assert.match(mapCopy.es.noneLevel, /No es un cero/); assert.match(mapCopy.en.noneLevel, /not a zero/)
  assert.match(mapCopy.es.lede, /no certifica nada/); assert.match(mapCopy.en.lede, /certifies nothing/)
})
test('ES-495 estructura accesible: SVG decorativo, conmutador radiogroup con flechas, marcadores de 44 px, reduced-motion, sin dependencias nuevas', () => {
  const drawing = read('../src/skill-map/screen/MapDrawing.tsx'), screen = read('../src/skill-map/screen/MapScreen.tsx'), css = read('../src/skill-map/screen/mapScreen.css')
  assert.equal((drawing.match(/<svg /g) ?? []).length, 2); assert.equal((drawing.match(/<svg [^>]*aria-hidden="true"/g) ?? []).length, 2)
  assert.match(drawing, /role="radiogroup"/); assert.match(drawing, /role="radio"/); assert.match(drawing, /aria-checked/); assert.match(drawing, /tabIndex=\{view === id \? 0 : -1\}/)
  for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) assert.ok(drawing.includes(`'${key}'`), key)
  assert.match(drawing, /aria-pressed=\{selected\}/); assert.match(drawing, /aria-label=\{rowAria\(c, row\)\}/)
  assert.match(css, /\.ms-ax, \.ms-rl \{[^}]*width: 44px; height: 44px/)
  assert.match(screen, /aria-live="polite"/); assert.match(screen, /seeBackingsOf/); assert.match(screen, /tellOf/)
  assert.ok(!/Puntos fuertes|puntos fuertes|Un punto a mejorar|strongest|improvement/.test(drawing + screen))
  const pkg = JSON.parse(read('../package.json')); assert.ok(!('d3' in pkg.dependencies) && Object.keys(pkg.dependencies).length === 10)
})
test('ES-495 rutas: /app/skill-map es la pantalla nueva, /app/skill-map/avanzado la anterior; el siguiente paso es Entrega', () => {
  const app = read('../src/App.tsx'), routes = read('../src/skill-map/screen/mapRoutes.ts')
  assert.match(app, /path="\/app\/skill-map"\s+element=\{<SkillMapScreen \/>\}/); assert.match(app, /path="\/app\/skill-map\/avanzado" element=\{<SkillMapPage \/>\}/)
  assert.match(routes, /next: STEP_ROUTES\.direction/); assert.match(routes, /tell: STEP_ROUTES\.talk/)
})

test('ES-495 QA F1/F6: carga reserva espacio (sin saltos) y el indicador reserva su alto; los botones envuelven', () => {
  const screen = read('../src/skill-map/screen/MapScreen.tsx'), css = read('../src/skill-map/screen/mapScreen.css'), camino = read('../src/camino/camino.css'), layout = read('../src/shell/PersonLayout.tsx')
  assert.match(screen, /ms-reserve" aria-hidden="true"/); assert.match(css, /\.ms-reserve__list \{ min-height: 58rem/)
  assert.match(camino, /\.cm-trackbar \{[^}]*min-height: 7rem/); assert.match(camino, /@media \(min-width: 40rem\) \{ \.cm-trackbar \{ min-height: 5\.75rem/)
  assert.match(layout, /<Suspense fallback=\{<div className="elv-v7 cm-trackbar" aria-hidden="true" \/>\}>/)
  assert.match(css, /\.ms-seg \{ flex-wrap: wrap/); assert.match(css, /\.ms-page \.cm-btn \{ max-width: 100%; white-space: normal/)
})

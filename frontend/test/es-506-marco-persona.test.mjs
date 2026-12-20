// ES-506: marco de persona del piloto (diseño aprobado en ES-466, sección 5): cabecero en píldora con los 5 pasos, sin barra lateral, cajón con 5 pasos + menú de usuario,
// fondo --v7-bg, «Sigue: …» y «Hola, <nombre>.» en Mi camino. Estructura (fuentes) y lógica pura; lo visual se prueba con capturas y axe (docs/evidence/ES-506).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PERSON_GROUPS, PILOT_PERSON_MENU, groupsFor } from '../src/shell/navGroups.ts'
import { PERSON_MENU } from '../src/shell/nav.ts'
import { ROLE_FRAME_PATHS, isRoleFramePath } from '../src/shell/personLayoutState.ts'
import { heading, variantOf } from '../src/camino/caminoView.ts'
import { caminoCopy } from '../src/camino/copy.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const frames = read('../src/shell/frames.tsx'); const frame = read('../src/shell/Frame.tsx'); const css = read('../src/shell/pilotFrame.css'); const app = read('../src/App.tsx')
const KEYS = ['resume', 'talk', 'map', 'delivery']
const make = states => ({ steps: KEYS.map((key, i) => ({ key, state: states[i], reason: null })), next: KEYS[states.indexOf('now')] ?? null })
const chrome = frames.slice(frames.indexOf('export function PersonChrome'), frames.indexOf('export function PersonFrame'))

test('ES-506: UNA constante con los 5 pasos (Hoja de vida, Hablar, Mapa, Dirección, Entrega) alimenta el cabecero y el cajón; no se borra ninguna ruta', () => {
  assert.deepEqual(PILOT_PERSON_MENU.map(i => i.label), ['pathCv', 'pathTalk', 'pathMap', 'pathDirection', 'pathDelivery'])
  assert.deepEqual(PILOT_PERSON_MENU.map(i => i.to), ['/app/context/resumes', '/app/talk', '/app/skill-map', '/app/skill-map/direccion', '/app/delivery'])
  assert.equal(PERSON_GROUPS.length, 1); assert.equal(PERSON_GROUPS[0].items, PILOT_PERSON_MENU)
  assert.equal(groupsFor('user')[0].items.length, 5)
  assert.ok(chrome.includes('visibleFor(PILOT_PERSON_MENU, role)') && chrome.includes('groupsFor(role)'))
  for (const to of ['/app/dashboard', '/app/checkin', '/app/chat', '/app/diary', '/app/bridge', '/app/space/tools', '/app/exercises', '/app/evidence', '/app/next-step', '/app/compass', '/app/route-catalog', '/app/progress', '/app/plan', '/app/my-therapist', '/app/professional-reviews'])
    assert.ok(app.includes(`path="${to}"`), `${to} sigue existiendo`)
})

test('ES-506: el marco de persona no lleva barra lateral ni la rejilla antigua; los otros tres marcos no cambian (sin `pilot`)', () => {
  assert.ok(chrome.includes('<Frame pilot '))
  assert.doesNotMatch(chrome, /SideNav|sidebar|mobileOrder|grid3/)
  const others = frames.slice(frames.indexOf('export function ProfessionalFrame'), frames.indexOf('export function MemberChrome'))
  assert.ok(!others.includes(" pilot ") && !others.includes("pilot="), "sin la propiedad pilot"); assert.equal((others.match(/sidebar=\{<SideNav/g) ?? []).length, 3)
  assert.ok(frame.includes("pilot ? ' cg-frame--pilot' : ''")); assert.ok(frame.includes('{pilot && compact && <LangSwitch />}')) // móvil: marca, ES/EN y «Menú»
})

test('ES-506: el menú de usuario lleva Mis datos, Tu opinión y el Manifiesto; el cajón, los 5 pasos y ese menú (Idioma, Tema y «Cerrar sesión» son del propio cajón/menú)', () => {
  assert.deepEqual(PERSON_MENU.map(i => i.to), ['/app/data', '/app/permisos', '/app/feedback', '/manifiesto'] /* ES-510 */)
  assert.ok(chrome.includes('drawerGroups(drawerOnly, PERSON_MENU, c, steps)'))
  assert.ok(chrome.includes("brandTo={role === 'user' ? '/app/camino' : '/app/dashboard'}")) // el logo lleva a Mi camino
  assert.ok(read('../src/shell/AccountMenu.tsx').includes('<LangSwitch />') && read('../src/shell/NavDrawer.tsx').includes('<ThemeSwitch legacy={legacyTheme} />'))
})

test('ES-506: «Mis datos» (/app/data) de la persona se dibuja en el marco de persona (MemberChrome → PersonChrome); los otros roles siguen en el suyo', () => {
  assert.ok(ROLE_FRAME_PATHS.includes('/app/data')); assert.equal(isRoleFramePath('/app/data'), true)
  assert.match(frames, /return <PersonChrome migrated=\{migrated\} footer=\{footer\}>\{children\}<\/PersonChrome>/) // persona y superadministración
})

test('ES-506: estilos — píldora blanca, Playfair, fondo --v7-bg sobre los tokens de Cartografía, <main> sin contorno, solo la zona de persona', () => {
  assert.match(css, /\.cg\.cg-frame--pilot \{[\s\S]*--v7-bg: #f5f6fc;[\s\S]*--cg-ground: var\(--v7-bg\)/)
  assert.match(css, /\.cg\.cg-frame--pilot\[data-theme='dark'\] \{[\s\S]*--v7-bg: #090c26/)
  assert.match(css, /\.cg-frame--pilot \.cg-header \{[^}]*background: var\(--v7-card\)[^}]*border-radius: 999px/)
  assert.match(css, /\.cg-brand \{ font: 400 1\.65rem\/1 var\(--v7-font-display\)/)
  assert.match(css, /\.cg-frame--pilot \.cg-main:focus-visible \{ outline: none; \}/)
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /(^|\n)\.(cg-header|cg-drawer|cg-usermenu)[^{]*\{/, 'toda regla va bajo .cg-frame--pilot: profesional, administración y junta no cambian')
  assert.match(css, /\.cg-menubtn \{[^}]*text-transform: none/)
})

test('ES-506: Mi camino — «Hola, <nombre>.» solo con nombre real (ES y EN) y «Sigue: <paso>» en el indicador compacto', () => {
  const first = make(['now', 'pending', 'pending', 'pending']); const ongoing = make(['done', 'now', 'pending', 'pending'])
  assert.equal(variantOf(first), 'first')
  const es = caminoCopy.es; const en = caminoCopy.en
  assert.deepEqual(heading(es, first, 'Ana'), { title: 'Hola, Ana. Vamos paso a paso.', em: 'paso a paso', lede: es.firstLede })
  assert.equal(heading(en, first, 'Ana').title, 'Hi, Ana. Let’s go step by step.')
  assert.equal(heading(es, first).title, es.firstTitle); assert.equal(heading(es, first, '').title, es.firstTitle) // sin nombre: la versión de siempre
  assert.equal(heading(es, ongoing, 'Ana').title, 'Hola, Ana. Seguimos donde quedaste.'); assert.equal(heading(es, ongoing).title, es.ongoingTitle)
  assert.equal(heading(es, make(['done', 'done', 'now', 'pending']), 'Ana').title, es.ongoingMapTitle) // los títulos de mapa y entrega no se tocan
  assert.equal(es.trackerNext, 'Sigue'); assert.equal(en.trackerNext, 'Next'); assert.deepEqual(Object.keys(es).sort(), Object.keys(en).sort())
  assert.ok(read('../src/camino/components.tsx').includes('{c.trackerNext}: {steps[current].label}'))
  assert.ok(read('../src/camino/CaminoPage.tsx').includes('heading(c, camino, firstName())'))
})

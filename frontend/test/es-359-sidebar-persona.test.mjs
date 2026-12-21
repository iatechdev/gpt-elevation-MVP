// ES-359 (PR2): barra lateral de PERSONA por grupos (diseño aprobado en ES-359). Modelo de navegación reutilizable (PR3 cajón, PR5 profesional/admin).
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PERSON_GROUPS, PILOT_PERSON_MENU, groupsFor } from '../src/shell/navGroups.ts'
import { PERSON_MENU } from '../src/shell/nav.ts'
import { shellCopy } from '../src/shell/copy.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const app = read('../src/App.tsx')
const links = PERSON_GROUPS.flatMap(group => group.items)

test('ES-506: el marco de persona lista solo los 5 pasos del piloto (un grupo sin título), en orden; las demás rutas siguen existiendo', () => {
  assert.deepEqual(PERSON_GROUPS.map(g => g.title), [null]) // antes: Mi panel + 5 grupos con 22 enlaces (ES-359 PR2, ES-474)
  assert.deepEqual(PERSON_GROUPS[0].items.map(i => i.label), ['pathCv', 'pathTalk', 'pathMap', 'pathDirection', 'pathDelivery'])
  assert.deepEqual(PERSON_GROUPS[0].items.map(i => i.to), ['/app/context/resumes', '/app/talk', '/app/skill-map', '/app/skill-map/direccion', '/app/delivery'])
  assert.equal(PILOT_PERSON_MENU, PERSON_GROUPS[0].items, 'una sola constante para el cabecero y el cajón')
  for (const link of links) assert.ok(app.includes(`path="${link.to}"`), `${link.to} es una ruta de App.tsx`)
  assert.equal(new Set(links.map(l => l.to)).size, links.length, 'sin enlaces repetidos')
  // las rutas que salieron del marco NO se borran (ES-506): siguen en App.tsx
  for (const to of ['/app/dashboard', '/app/checkin', '/app/chat', '/app/diary', '/app/bridge', '/app/space/tools', '/app/exercises', '/app/evidence', '/app/next-step', '/app/compass', '/app/route-catalog', '/app/progress', '/app/plan', '/app/my-therapist', '/app/professional-reviews']) assert.ok(app.includes(`path="${to}"`), to)
})

test('ES-506: persona y superadministración ven el grupo de persona (superadministración solo el Mapa); profesional, administración y junta, los suyos', () => {
  assert.equal(groupsFor('user').length, 1); assert.equal(groupsFor('superadmin').length, 1)
  assert.deepEqual(groupsFor('user')[0].items.length, 5); assert.deepEqual(groupsFor('superadmin')[0].items.map(i => i.label), ['pathMap'])
  assert.deepEqual(groupsFor('therapist').map(g => g.items.length), [3]); assert.equal(groupsFor('admin').length, 4); assert.equal(groupsFor('board').length, 1)
})

test('ES-359 PR2: textos ES/EN de grupos y de las 4 entradas, con las mismas claves', () => {
  const GROUPS = { grpPath: ['Mi camino', 'My path'], grpSupport: ['Acompañamiento', 'Support'], grpCareer: ['Mi carrera', 'My career'], grpFollow: ['Seguimiento', 'Follow-up'], grpPro: ['Con mi profesional', 'With my professional'], grpOverview: ['Resumen', 'Overview'], grpPeople: ['Personas', 'People'], grpContent: ['Contenido', 'Content'] }
  for (const [key, [es, en]] of Object.entries(GROUPS)) { assert.equal(shellCopy.es[key], es); assert.equal(shellCopy.en[key], en) }
  for (const key of ['panel', 'exercises', 'compass', 'routeCatalog']) assert.ok(shellCopy.es[key] && shellCopy.en[key], key)
  assert.deepEqual(Object.keys(shellCopy.es).sort(), Object.keys(shellCopy.en).sort())
})

test('ES-506: el menú de usuario lleva Mis datos, Tu opinión y el Manifiesto; el cajón móvil lleva los MISMOS 5 pasos más ese menú', () => {
  assert.deepEqual(PERSON_MENU.map(i => i.to), ['/app/data', '/app/permisos', '/app/feedback', '/manifiesto'] /* ES-510 */)
  const frames = read('../src/shell/frames.tsx')
  assert.ok(frames.includes("const role = readRole('user'); const groups = groupsFor(role)")); assert.ok(frames.includes('groups.map(g => ({ title: g.title ? c[g.title] : null, items: g.items }))')) // dentro de `drawerGroups` (PR5)
})

test('ES-359 PR2: marcado y estilos — un <nav> con nombre, títulos de grupo, aria-current por NavLink, 40 px, barra + negrita (no solo color), solo tokens, escritorio ≥ 901 px', () => {
  const frame = read('../src/shell/Frame.tsx'); const css = read('../src/shell/shell.css')
  assert.match(frame, /<nav className="cg-side cg-side--groups" aria-label=\{label\}>/); assert.match(frame, /aria-labelledby=\{group\.title \? titleId : undefined\}/)
  assert.match(frame, /<NavLink to=\{item\.to\} end=\{shadowed\(group\.items, item, pathname\)\}>\{c\[item\.label\]\}<\/NavLink>/)
  const added = css.slice(css.indexOf('ES-359 (PR2)'))
  assert.match(added, /\.cg-sidelist a \{[^}]*min-height: 2\.5rem/); assert.match(added, /\[aria-current='page'\] \{ box-shadow: inset 4px 0 0 var\(--cg-mark\); font-weight: 800/)
  assert.match(added, /@media \(min-width: 901px\) \{[\s\S]*14\.5rem[\s\S]*\.cg-frame--wide-side \.cg-header > \.cg-nav \{ display: none; \}/)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/.test(added), 'sin colores fijos')
  const person = read('../src/shell/frames.tsx'); const chrome = person.slice(person.indexOf('export function PersonChrome'), person.indexOf('export function PersonFrame'))
  assert.ok(chrome.includes('<Frame pilot ') && !chrome.includes('SideNav') && !chrome.includes('sidebar'), 'ES-506: el marco de persona ya no lleva barra lateral') // las barras de los otros roles siguen con esta estructura
})

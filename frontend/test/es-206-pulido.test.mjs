// ES-206: h1 en el panel y el chat de la persona, textos en español sin anglicismos visibles, concordancia y objetivos táctiles.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const read = file => fs.readFileSync(path.join(here, file), 'utf8')

test('ES-206 punto 1: /app/dashboard y /app/chat tienen un h1', () => {
  assert.match(read('../src/pages/UserDashboard.tsx'), /<PersonV7Screen title=\{t\('dash_title'\)\}/) // ES-528: el h1 «Mi panel» es visible y lo dibuja PersonV7Screen
  const copyFile = read('../src/pages/dashboardCopy.ts'); assert.match(copyFile, /dash_title: 'Mi panel'/); assert.match(copyFile, /dash_title: 'My dashboard'/)
  assert.match(read('../src/space/ChatBar.tsx'), /<h1>\{c\.conversation\}<\/h1>/) // ES-342 (B2): el h1 de la conversación es el título visible de la barra (ya no hay uno oculto)
  assert.doesNotMatch(read('../src/pages/ChatPage.tsx'), /<h1/)
})

test('ES-206 punto 2: «Mis datos» y «Volver al inicio» miden al menos 24 px de alto', () => {
  assert.match(read('../src/access/sessionControl.css'), /\.session-control-data \{[^}]*min-height: 44px/)
  assert.match(read('../src/cartografia/pages.css'), /\.pc-subnav a \{[^}]*min-height: var\(--cg-touch\)/) // ES-329: el «Volver al inicio» propio de Siguiente paso se retiró (lo da el marco); la subnavegación mide 46 px
})

test('ES-206 punto 3: panel del terapeuta con concordancia y sin «prompt» en el botón en español', () => {
  const es = read('../src/i18n/es.ts'), en = read('../src/i18n/en.ts'), dash = read('../src/pages/therapist/TherapistDashboard.tsx')
  assert.match(es, /therapist_assigned: 'personas asignadas'/); assert.match(es, /therapist_assigned_one: 'persona asignada'/)
  assert.match(en, /therapist_assigned: 'people assigned'/); assert.match(en, /therapist_assigned_one: 'person assigned'/)
  assert.match(es, /therapist_create_prompt: 'Crear guía'/)
  // ES-177 (B1): el recuento ya no es una frase con concordancia sino una cifra rotulada «Personas»: no hay frase que concordar.
  const copy = read('../src/i18n/therapistCopy.ts')
  assert.match(dash, /<SummaryBlock /); assert.match(copy, /panel_people: 'Personas'/); assert.match(copy, /panel_people: 'People'/)
})

test('ES-206 punto 4: los nombres de pestañas y de roles de /admin/users salen por el traductor de administración', () => {
  // ES-186 parte D: la pantalla se partió; los nombres viven en adminUsersLogic.ts (TAB_LABEL, ROLE_LABEL) y se pasan por tr().
  const users = read('../src/pages/admin/AdminUsers.tsx') + read('../src/pages/admin/adminUsersLogic.ts'), copy = read('../src/i18n/adminCopy.ts')
  assert.equal(/plan request\{/.test(users) || /matching pending</.test(users), false)
  for (const key of ['Solicitudes de plan', 'Emparejamientos', 'Persona usuaria', 'Junta ética']) {
    assert.ok(copy.includes(`'${key}'`), key); assert.ok(users.includes(`"${key}"`) || users.includes(`'${key}'`), `AdminUsers usa ${key}`)
  }
  assert.equal(/Sprint \d/.test(read('../src/pages/admin/AdminDashboard.tsx')), false, 'el pie «Sprint 9» ya no existe')
})

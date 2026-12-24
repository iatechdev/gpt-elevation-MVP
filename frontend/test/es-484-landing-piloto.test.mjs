// ES-484: landing del piloto (diseño aprobado, comentario 13270). Textos ES/EN completos, contacto configurable sin inventar, sesión sin red y sin enlaces fuera del piloto.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { PILOT_COPY, pilotContact, hasPersonSession, deletionParts } from '../src/components/landing-pilot/pilotCopy.ts'

const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8')
const page = read('../src/components/landing-pilot/LandingPilot.tsx')

test('ES-484: ES y EN tienen las mismas claves y ningún texto vacío (salvo la fila de borrado, que se arma aparte)', () => {
  const walk = (value, path, out) => {
    if (typeof value === 'string') out.push([path, value])
    else if (typeof value === 'function') return
    else if (Array.isArray(value)) value.forEach((item, i) => walk(item, `${path}[${i}]`, out))
    else for (const [key, item] of Object.entries(value)) walk(item, `${path}.${key}`, out)
    return out
  }
  const es = walk(PILOT_COPY.es, '', []), en = walk(PILOT_COPY.en, '', [])
  assert.deepEqual(es.map(([key]) => key), en.map(([key]) => key))
  for (const [key, value] of [...es, ...en]) if (!key.endsWith('priv[3].body')) assert.ok(value.trim(), key)
  assert.equal(PILOT_COPY.es.steps.length, 5); assert.equal(PILOT_COPY.en.steps.length, 5) // ES-513: «Dirección» es el paso 4
  assert.deepEqual(PILOT_COPY.es.steps.map(step => step.title), ['Hoja de vida', 'Hablar', 'Mapa', 'Dirección', 'Entrega'])
})

test('ES-484: sin promesas, sin «eliges el cargo» (ES-472 no existe) y sin funciones fuera del piloto en los textos', () => {
  const all = JSON.stringify(PILOT_COPY).toLowerCase()
  for (const banned of ['eliges el cargo', 'choose the role', 'diario', 'journal', 'brújula', 'compass', 'rutas', 'routes', 'precio', 'price', 'plan ', 'profesional', 'garantiz', 'guarantee']) assert.ok(!all.includes(banned), banned)
  assert.match(PILOT_COPY.es.steps[4].limit, /No promete/); assert.match(PILOT_COPY.en.steps[4].limit, /does not promise/i)
  assert.match(PILOT_COPY.es.steps[3].limit, /ni prometen empleo/); assert.match(PILOT_COPY.en.steps[3].limit, /no promise of employment/i) // ES-513: «Dirección» tampoco promete
})

test('ES-484: el contacto del piloto solo es un correo o una dirección https; si no, no hay contacto (nunca se inventa)', () => {
  assert.equal(pilotContact(undefined), null); assert.equal(pilotContact(''), null); assert.equal(pilotContact('   '), null)
  assert.equal(pilotContact('javascript:alert(1)'), null); assert.equal(pilotContact('http://ejemplo.org'), null); assert.equal(pilotContact('no es un correo'), null)
  assert.equal(pilotContact('a@b'), null); assert.equal(pilotContact('x'.repeat(300) + '@b.co'), null)
  assert.deepEqual(pilotContact('piloto@ejemplo.org'), { href: 'mailto:piloto@ejemplo.org', label: 'piloto@ejemplo.org' })
  assert.deepEqual(pilotContact(' https://ejemplo.org/ayuda '), { href: 'https://ejemplo.org/ayuda', label: 'ejemplo.org' })
  assert.match(read('../src/legal/contact.ts'), /import\.meta\.env\?\.VITE_PILOT_CONTACT/); assert.doesNotMatch(page, /@[a-z0-9-]+\.(com|co|org|dk)/i)
})

test('ES-484: «Seguir en mi camino» solo con token y rol de persona, leído del almacenamiento (sin red) y sin romperse si está bloqueado', () => {
  const store = values => key => values[key] ?? null
  assert.equal(hasPersonSession(store({})), false)
  assert.equal(hasPersonSession(store({ elevation_token: 'x' })), false)
  assert.equal(hasPersonSession(store({ elevation_token: 'x', elevation_role: 'admin' })), false)
  assert.equal(hasPersonSession(store({ elevation_token: 'x', elevation_role: 'user' })), true)
  assert.equal(hasPersonSession(() => { throw new Error('bloqueado') }), false)
  assert.doesNotMatch(page, /fetch\(|readVerifiedSession|\/api\//)
})

test('ES-484: un solo h1, enlaces solo a login, registro, camino, privacidad y anclas; sin demostración ni secciones retiradas', () => {
  assert.equal((page.match(/<h1/g) ?? []).length, 1)
  const targets = [...page.matchAll(/(?:to|href)=["{`']([^"'`}]+)/g)].map(match => match[1])
  for (const target of targets) assert.match(target, /^(\/login(\?mode=register)?|\/app\/camino|\/privacidad|#como-funciona|contact\.href|part\.link\.href)/, target)
  assert.doesNotMatch(page, /Demostracion|Journey|Today|Professional|Faq|\/profesionales|\/diario|\/app\/diary|\/rutas|\/plan/)
  for (const slot of ['heroe', 'escena', 'piloto', 'pasos', 'como', 'privacidad', 'cierre']) assert.ok(page.includes(`data-slot="${slot}"`), slot)
  assert.match(page, /id="como-funciona"/); assert.match(page, /id="privacidad"/)
})

test('ES-484: la hoja nueva solo usa tokens --v7-* y --cg-*, no fija colores y se limita a la landing del piloto', () => {
  // ES-492: se admiten los 4 tokens de movimiento aprobados (--elv-*) y variables locales --lp-* que solo apuntan a tokens --v7-*; los @keyframes no llevan selector de clase.
  const css = read('../src/components/landing-pilot/pilot.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes [\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, '')
  const declared = [...css.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;}]+)/g)].filter(([, name]) => !/^--(elv-(ease|dur-[123])|lp-[a-z]+)$/.test(name))
  assert.deepEqual(declared.map(([, name]) => name), [])
  for (const [, name, value] of [...css.matchAll(/(--lp-[a-z]+)\s*:\s*([^;}]+)/g)]) assert.match(value, /^var\(--v7-[a-z-]+\)$/, name)
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b|rgba?\(/)
  for (const selector of css.split('}').map(rule => rule.split('{')[0].trim()).filter(Boolean).flatMap(s => s.split(',')).map(s => s.trim()).filter(s => !s.startsWith('@'))) assert.match(selector, /^\.v7\.lp\b/, selector)
  assert.match(read('../src/pages/LandingPage.tsx'), /landing-pilot\/LandingPilot/)
  assert.match(read('../../Dockerfile'), /ARG VITE_PILOT_CONTACT\r?\nENV VITE_PILOT_CONTACT=\$VITE_PILOT_CONTACT/)
})

test('ES-484: borrado de datos — variable vacía: solo «Mis datos»; con valor: el contacto como enlace mailto cuyo texto es la propia dirección (nombre accesible); en ES y EN', () => {
  for (const lang of ['es', 'en']) {
    const c = PILOT_COPY[lang]
    const empty = deletionParts(c, pilotContact('')); assert.equal(empty.link, null); assert.match(empty.before, lang === 'es' ? /Mis datos/ : /My data/); assert.doesNotMatch(empty.before + empty.after, /@|\{contact\}/)
    const set = deletionParts(c, pilotContact('contacto-de-prueba@ejemplo.org'))
    assert.deepEqual(set.link, { href: 'mailto:contacto-de-prueba@ejemplo.org', label: 'contacto-de-prueba@ejemplo.org' })
    assert.match(set.before, lang === 'es' ? /Mis datos/ : /My data/); assert.ok(set.after.startsWith('.')); assert.doesNotMatch(set.before + set.after, /\{contact\}/)
  }
  assert.match(page, /<DeletionText c=\{c\} contact=\{contact\} \/>/); assert.match(page, /<a href=\{part\.link\.href\}>\{part\.link\.label\}<\/a>/)
})

test('ES-484 (QA H1): la frase de la hoja de vida no promete más que la limpieza (mejor esfuerzo) y la de crisis no sugiere que el mensaje no queda guardado', () => {
  for (const lang of ['es', 'en']) {
    const who = PILOT_COPY[lang].priv[1].body, crisis = PILOT_COPY[lang].priv[2].body
    assert.match(who, lang === 'es' ? /intentamos quitar los datos de contacto[\s\S]*puede fallar/ : /we try to remove contact details[\s\S]*can fail/)
    assert.doesNotMatch(who, /\bsin datos de contacto\b|without contact details|nadie más|nobody|no one|nunca|never/i)
    assert.doesNotMatch(crisis, /no se envía|no se guarda|not sent|not stored|isn.t stored|nunca|never/i); assert.match(crisis, lang === 'es' ? /No guardamos ninguna alerta de crisis/ : /do not store any crisis alert/)
  }
})

test('ES-484 (QA H2/H4): la cabecera de «/» sigue a la sesión y Crear cuenta va primero en cabecera, héroe y cierre', () => {
  const frames = read('../src/shell/frames.tsx'), copy = read('../src/shell/copy.ts')
  assert.match(page, /<PublicFrame migrated mobileMenu entry=\{\{ person: signedIn \}\}/)
  assert.match(frames, /entry\.person \? \[\{ to: '\/app\/camino', label: 'continuePath' \}\] : \[\{ to: '\/login\?mode=register', label: 'signUp' \}, \{ to: '\/login', label: 'signIn' \}\]/)
  assert.equal((copy.match(/continuePath: '(Seguir en mi camino|Continue on my path)'/g) ?? []).length, 2)
  assert.ok(page.indexOf('c.create') < page.indexOf('c.signIn'), 'héroe y cierre: crear cuenta antes de iniciar sesión')
})

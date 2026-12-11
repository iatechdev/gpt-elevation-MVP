// ES-415: la suite e2e no apunta a un remoto por defecto y nada que inicie sesión o escriba sale de bucle local. Sin navegador, sin red y sin dependencias:
//   node --test unit/*.test.mjs   (desde e2e/)
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { allowRequest, assertWritesAllowed, credentialsFor, DEFAULT_TARGET, isLoopback, LOOPBACK_ONLY_PROXY, resolveBaseUrl, WRITES_REFUSED } from '../lib/target.ts'

const NL = String.fromCharCode(10)
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8').split(String.fromCharCode(13)).join('')
const LOCAL = ['http://localhost:8080', 'http://127.0.0.1:5173', 'http://[::1]:3000', 'https://localhost']
// El entorno del piloto, el dominio público y otros destinos: aquí nunca se inicia sesión ni se escribe.
const REMOTE = [
  'https://backend-staging-e3a6.up.railway.app', 'https://backend-staging-otro.up.railway.app', 'https://backend-production-x.up.railway.app', 'https://cualquiera.up.railway.app',
  'https://app.elevation-ia.com', 'https://elevation-ia.com', 'https://www.ejemplo.com',
  'http://localhost.ejemplo.com', 'http://127.0.0.1.nip.io', 'http://localhost@ejemplo.com', 'http://127.0.0.2:8080', 'http://0.0.0.0:8080', 'http://192.168.1.10:8080',
]

test('sin E2E_BASE_URL (o vacía) el destino es bucle local, nunca un remoto', () => {
  assert.equal(DEFAULT_TARGET, 'http://localhost:8080')
  const previous = process.env.E2E_BASE_URL
  delete process.env.E2E_BASE_URL
  try {
    for (const raw of [undefined, '', '   ']) { const target = resolveBaseUrl(raw); assert.equal(target, DEFAULT_TARGET); assert.ok(isLoopback(target)) }
  } finally { if (previous !== undefined) process.env.E2E_BASE_URL = previous }
})

test('solo se admiten bucle local o un backend-staging https; el dominio público y los demás hosts se rechazan', () => {
  for (const url of LOCAL) assert.doesNotThrow(() => resolveBaseUrl(url), url)
  for (const url of REMOTE) {
    if (/^https:[/][/]backend-staging-[a-z0-9-]+[.]up[.]railway[.]app$/.test(url)) assert.doesNotThrow(() => resolveBaseUrl(url), url)
    else assert.throws(() => resolveBaseUrl(url), /no está permitido/, url)
  }
  assert.throws(() => resolveBaseUrl('http://backend-staging-x.up.railway.app'), /no está permitido/)
  assert.throws(() => resolveBaseUrl('ftp://localhost'), /no está permitido/)
  assert.throws(() => resolveBaseUrl('esto no es una URL'), /no es una URL válida/)
})

test('escribir o iniciar sesión: solo bucle local; contra cualquier remoto lanza con un mensaje claro', () => {
  for (const url of LOCAL) assert.doesNotThrow(() => assertWritesAllowed(url), url)
  for (const url of REMOTE) assert.throws(() => assertWritesAllowed(url), (error) => error.message.startsWith(WRITES_REFUSED) && /Destino: /.test(error.message), url)
  for (const bad of ['', 'localhost', 'no-es-url']) assert.equal(isLoopback(bad), false, bad)
})

test('las credenciales no se entregan fuera de bucle local, aunque estén en el entorno', () => {
  process.env.E2E_USER_EMAIL = 'sintetica@example.invalid'
  process.env.E2E_USER_PASSWORD = 'clave-sintetica-de-prueba'
  try {
    for (const url of REMOTE) assert.equal(credentialsFor('USER', url), null, url)
    assert.deepEqual(credentialsFor('USER', 'http://localhost:8080'), { email: 'sintetica@example.invalid', password: 'clave-sintetica-de-prueba' })
  } finally { delete process.env.E2E_USER_EMAIL; delete process.env.E2E_USER_PASSWORD }
})

test('desde el navegador: en pruebas que escriben nada sale de la máquina; en las públicas contra un remoto solo GET, HEAD y OPTIONS', () => {
  for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
    assert.equal(allowRequest({ url: 'http://localhost:8080/api/x', method, writing: true }), true)
    for (const url of REMOTE) assert.equal(allowRequest({ url: `${new URL(url).origin}/api/login`, method, writing: true }), false, `${method} ${url}`)
  }
  for (const method of ['GET', 'head', 'OPTIONS']) assert.equal(allowRequest({ url: 'https://backend-staging-e3a6.up.railway.app/', method, writing: false }), true, method)
  for (const method of ['POST', 'put', 'PATCH', 'DELETE', 'TRACE']) assert.equal(allowRequest({ url: 'https://backend-staging-e3a6.up.railway.app/api/x', method, writing: false }), false, method)
})

test('estructura: las pruebas por perfil se omiten fuera de bucle local y login() comprueba y bloquea ANTES de escribir; las públicas filtran peticiones', () => {
  const roles = read('../tests/roles.spec.ts'), publico = read('../tests/publico.spec.ts'), config = read('../playwright.config.ts')
  assert.ok(roles.includes('test.beforeEach(() => { test.skip(!isLoopback(resolveBaseUrl()), WRITES_REFUSED) })'))
  const login = roles.slice(roles.indexOf('async function login('), roles.indexOf('const token ='))
  const guard = login.indexOf('assertWritesAllowed()'), block = login.indexOf("page.context().route('**/*'"), goto = login.indexOf("page.goto('/login'")
  assert.ok(guard > 0 && block > guard && goto > block, 'primero la guarda, luego el bloqueo y solo después el acceso')
  assert.ok(login.includes('writing: true'))
  assert.ok(!roles.includes('route.continue()'), 'continue() se saltaría el bloqueo: se usa fallback()')
  // Toda prueba por perfil inicia sesión a través de login(): no hay otro camino que rellene el acceso.
  assert.equal((roles.match(/input\[type="password"\]/g) || []).length, 1)
  // E415-1/2/3: el cierre en la red (redirecciones, WebSocket, page.request). Su comportamiento real lo prueba tests/guarda.spec.ts (necesita navegador).
  assert.ok(roles.includes(NL + 'test.use({ proxy: LOOPBACK_ONLY_PROXY })'), 'las pruebas que escriben usan el proxy que solo deja pasar bucle local')
  assert.deepEqual(LOOPBACK_ONLY_PROXY, { server: 'http://127.0.0.1:9', bypass: '<-loopback>,localhost,127.0.0.1,[::1]' })
  assert.ok(publico.includes('writing: false'))
  assert.ok(!/railway[.]app/.test(config), 'la configuración no trae ningún destino remoto')
  assert.ok(!/DEFAULT_STAGING/.test(read('../lib/target.ts') + config))
})

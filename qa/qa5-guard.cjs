// [QA-Claude] Guarda de destinos de los scripts qa5-* (ES-408; P-01 de ES-40). El «staging» de Railway y app.elevation-ia.com son hoy el entorno del PILOTO: no se escribe en ellos.
// Lista de PERMITIDOS, no de prohibidos, y sin variable para saltarla.
//   require('./qa5-guard.cjs').local()                → solo bucle local. Cualquier otro destino sale con código 2 ANTES de abrir la conexión.
//   require('./qa5-guard.cjs').readOnly(['host', …])  → solo lectura: además del bucle local, los hosts nombrados y únicamente GET, HEAD y OPTIONS.
// Tres capas: (1) las variables de entorno con una URL; (2) toda conexión de red de este proceso Node (http, https, fetch, pg, smtp: todas pasan por net.Socket.connect);
// (3) el navegador de Playwright (Chromium no resuelve otros nombres; en modo lectura aborta lo que no sea GET/HEAD/OPTIONS). No cubre procesos hijos que no carguen la guarda.
'use strict'
const net = require('net'); const http = require('http'); const https = require('https'); const Module = require('module')
const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '[::1]'])
// Reservado por RFC 2606/6761: nunca resuelve; algunos scripts lo usan como base ficticia de enlaces.
const isLocal = (host) => { const h = String(host || '').toLowerCase(); return LOOPBACK.has(h) || (net.isIPv4(h) && h.startsWith('127.')) || h.endsWith('.localhost') || h.endsWith('.invalid') } // 127.0.0.0/8 solo como IP literal, no como nombre
// Tipografías de terceros que las pantallas cargan; se dejan solo para el NAVEGADOR (no cambian nada de ningún entorno).
const BROWSER_STATIC = ['fonts.googleapis.com', 'fonts.gstatic.com']
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS'])
const stop = (what) => { process.stderr.write(`GUARDA qa5: destino no permitido (${what}). Los scripts que escriben solo corren contra el bucle local (localhost, 127.0.0.1, [::1]). Nunca contra el piloto ni staging.\n`); process.exit(2) }
const URLISH = /^\s*(https?|wss?|postgres(ql)?|smtps?|redis):\/\//i
const IGNORED_ENV = /^(npm_|ANTHROPIC_|CLAUDE|GIT_|GH_|GITHUB_)|PROXY$/i // del entorno de la herramienta, no del script
const hostOf = (value) => { try { return new URL(String(value).trim()).hostname } catch { return null } }

function checkEnv(allowed) {
  for (const [name, value] of Object.entries(process.env)) {
    if (!value || IGNORED_ENV.test(name) || !URLISH.test(value)) continue
    const host = hostOf(value)
    if (!host || !(isLocal(host) || allowed.includes(host.toLowerCase()))) stop(`la variable ${name} apunta a ${host || 'una URL no válida'}`)
  }
}

const hostFromConnect = (args) => {
  let a = args[0]; if (Array.isArray(a)) a = a[0] // forma normalizada interna de Node
  if (a && typeof a === 'object') return a.path ? null : (a.host || 'localhost') // `path` = tubería o socket local
  if (typeof a === 'number' || /^\d+$/.test(String(a))) return typeof args[1] === 'string' ? args[1] : 'localhost'
  return null // ruta de socket local
}

let installed = null
function install(mode, allowedHosts) {
  const allowed = allowedHosts.map((h) => String(h).toLowerCase())
  if (installed) { if (installed !== mode) stop('dos modos de guarda en el mismo proceso'); return }
  installed = mode
  checkEnv(allowed)

  const connect = net.Socket.prototype.connect
  net.Socket.prototype.connect = function guardedConnect(...args) {
    const host = hostFromConnect(args)
    if (host !== null && !isLocal(host) && !allowed.includes(String(host).toLowerCase())) stop(`conexión a ${host}`)
    return connect.apply(this, args)
  }

  if (mode === 'ro') {
    const checkMethod = (host, method) => { if (!isLocal(host) && !SAFE.has(String(method || 'GET').toUpperCase())) stop(`${method} a ${host} en modo solo lectura`) }
    // E408-2: se mira lo que de verdad se va a enviar (línea de petición y host ya resueltos por Node), no los argumentos: así da igual si se usó
    // http.request, http.get, new http.ClientRequest o una URL pisada por `options`. https usa la misma cabecera saliente.
    const storeHeader = http.OutgoingMessage.prototype._storeHeader
    if (typeof storeHeader !== 'function') stop('esta versión de Node no permite vigilar el método en modo solo lectura')
    http.OutgoingMessage.prototype._storeHeader = function guardedStoreHeader(firstLine, ...rest) {
      if (this instanceof http.ClientRequest) checkMethod(this.host, String(firstLine).split(' ')[0])
      return storeHeader.call(this, firstLine, ...rest)
    }
    const h2 = require('http2'); const h2connect = h2.connect
    h2.connect = function guardedHttp2(authority, ...rest) { const host = new URL(String(authority)).hostname; if (!isLocal(host)) stop(`HTTP/2 a ${host} en modo solo lectura`); return h2connect.call(this, authority, ...rest) }
    const RealWebSocket = globalThis.WebSocket
    if (RealWebSocket) globalThis.WebSocket = class extends RealWebSocket { constructor(url, ...rest) { const host = new URL(String(url)).hostname; if (!isLocal(host)) stop(`WebSocket a ${host} en modo solo lectura`); super(url, ...rest) } }
    const realFetch = globalThis.fetch
    if (realFetch) globalThis.fetch = (input, init) => { const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url); checkMethod(url.hostname, (init && init.method) || (input && input.method)); return realFetch(input, init) }
  }

  const rules = ['MAP * ~NOTFOUND', 'EXCLUDE localhost', 'EXCLUDE 127.0.0.1', 'EXCLUDE [::1]', ...[...BROWSER_STATIC, ...allowed].map((h) => 'EXCLUDE ' + h)].join(', ')
  // E408-3: un hilo nuevo no hereda los parches de este; ningún script qa5 usa hilos, así que se rechazan.
  const threads = require('worker_threads')
  threads.Worker = class BlockedWorker { constructor() { stop('un hilo (worker_threads), que no heredaría la guarda') } }

  const guardContext = async (context) => {
    if (mode === 'ro') {
      await context.route('**/*', (route) => { const r = route.request(); const host = new URL(r.url()).hostname; return !isLocal(host) && !SAFE.has(r.method()) ? route.abort('blockedbyclient') : route.fallback() })
      if (typeof context.routeWebSocket !== 'function') stop('esta versión de Playwright no permite vigilar WebSocket en modo solo lectura')
      await context.routeWebSocket((url) => !isLocal(new URL(url).hostname), (socket) => socket.close({ code: 4001, reason: 'guarda qa5' }))
    }
    return context
  }
  const roOptions = (o) => (mode === 'ro' ? { ...(o || {}), serviceWorkers: 'block' } : o) // un service worker se saltaría el filtro de peticiones
  const wrapBrowser = (browser) => {
    if (mode !== 'ro') return browser
    const newContext = browser.newContext.bind(browser)
    browser.newContext = async (o) => guardContext(await newContext(roOptions(o)))
    browser.newPage = async (...a) => { const context = await browser.newContext(...a); return context.newPage() }
    return browser
  }
  const patched = new WeakSet()
  const patchPlaywright = (mod) => {
    for (const name of ['chromium', 'firefox', 'webkit']) {
      const type = mod && mod[name]
      if (!type || typeof type.launch !== 'function' || patched.has(type)) continue
      patched.add(type)
      const launch = type.launch.bind(type); const persistent = type.launchPersistentContext.bind(type)
      // E408-1: Firefox y WebKit no admiten las reglas de resolución; se rechazan (ningún script qa5 los usa).
      if (name !== 'chromium') { for (const method of ['launch', 'launchPersistentContext', 'launchServer', 'connect', 'connectOverCDP']) type[method] = () => stop(`el navegador ${name}, que la guarda no puede restringir (usa chromium)`); continue }
      const withRules = (o = {}) => ({ ...o, args: [...(o.args || []).filter((x) => !String(x).startsWith('--host-resolver-rules')), '--host-resolver-rules=' + rules] })
      type.launch = async (o) => wrapBrowser(await launch(withRules(o)))
      type.launchPersistentContext = async (dir, o) => guardContext(await persistent(dir, roOptions(withRules(o))))
      type.launchServer = () => stop('un servidor de navegador')
      type.connect = () => stop('conexión a un navegador remoto')
      type.connectOverCDP = () => stop('conexión a un navegador remoto')
    }
  }
  const load = Module._load
  Module._load = function guardedLoad(request, ...rest) { const loaded = load.call(this, request, ...rest); if (/playwright/i.test(String(request))) patchPlaywright(loaded); return loaded }
  Module.syncBuiltinESMExports() // que `import { Worker } from 'node:worker_threads'` o `import { connect } from 'node:http2'` vean los parches
}

module.exports = { local: () => install('local', []), readOnly: (hosts) => { if (!Array.isArray(hosts) || !hosts.length) stop('modo lectura sin lista de hosts'); install('ro', hosts) }, isLocal }

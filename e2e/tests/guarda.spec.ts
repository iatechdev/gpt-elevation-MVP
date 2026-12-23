import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test, expect, type Page } from '@playwright/test'
import { LOOPBACK_ONLY_PROXY } from '../lib/target'

// ES-415 (E415-1/2/3, QA-Claude-4): en las pruebas que escriben NADA sale de bucle local, tampoco por redirección (context.route no la ve), WebSocket ni page.request.
// No necesita la aplicación: levanta dos servidores propios. El «remoto» escucha en 127.0.0.2, que para la guarda NO es bucle local (en macOS requiere ese alias).
// Primero un CONTROL sin guarda: cada vector llega de verdad al «remoto»; así el resultado vacío con guarda no es un vector roto.
test.beforeEach(({}, info) => { test.skip(info.project.name !== 'escritorio', 'Solo se ejecuta en escritorio.') })
test.describe.configure({ mode: 'serial' })

const VECTORS = ['fetch con 307', 'formulario con 307', 'navegación con 302', 'fetch directo', 'sendBeacon', 'WebSocket', 'page.request absoluta', 'page.request con 307'] as const
type Vector = (typeof VECTORS)[number]

const listen = (server: Server, host: string) => new Promise<number>((resolve, reject) => { server.once('error', reject); server.listen(0, host, () => resolve((server.address() as AddressInfo).port)) })

async function servers() {
  const hits: string[] = []
  const remote = createServer((request, response) => { hits.push(`${request.method} ${request.url}`); response.writeHead(200, { 'content-type': 'text/html', 'access-control-allow-origin': '*' }); response.end('remoto') })
  remote.on('upgrade', (request: IncomingMessage, socket) => { hits.push(`UPGRADE ${request.url}`); socket.destroy() })
  const remoteOrigin = `http://127.0.0.2:${await listen(remote, '127.0.0.2')}`
  const local = createServer((request, response) => {
    const [, kind, code] = (request.url || '').split('/')
    if (kind === 'salta') { response.writeHead(Number(code), { location: `${remoteOrigin}/llego-por-${code}` }); return response.end() }
    response.writeHead(200, { 'content-type': 'text/html' })
    response.end('<form method="post" action="/salta/307"><input name="clave" value="sintetica"><button>Enviar</button></form>')
  })
  const localOrigin = `http://127.0.0.1:${await listen(local, '127.0.0.1')}`
  const close = () => { for (const server of [local, remote]) { server.closeAllConnections(); server.close() } }
  return { hits, localOrigin, remoteOrigin, close }
}

async function fire(page: Page, vector: Vector, localOrigin: string, remoteOrigin: string) {
  await page.goto(localOrigin)
  const quiet = (promise: Promise<unknown>) => promise.catch(() => {})
  if (vector === 'fetch con 307') await quiet(page.evaluate(() => fetch('/salta/307', { method: 'POST', body: 'clave-sintetica' })))
  if (vector === 'formulario con 307') await quiet(page.getByRole('button', { name: 'Enviar' }).click())
  if (vector === 'navegación con 302') await quiet(page.goto(`${localOrigin}/salta/302`))
  if (vector === 'fetch directo') await quiet(page.evaluate((url) => fetch(url, { method: 'POST', body: 'x', mode: 'no-cors' }), `${remoteOrigin}/directo`))
  if (vector === 'sendBeacon') await quiet(page.evaluate((url) => navigator.sendBeacon(url, 'x'), `${remoteOrigin}/beacon`))
  if (vector === 'WebSocket') await quiet(page.evaluate((url) => new Promise((resolve) => { const ws = new WebSocket(url); ws.onerror = ws.onclose = ws.onopen = () => resolve(null) }), `${remoteOrigin.replace('http', 'ws')}/canal`))
  if (vector === 'page.request absoluta') await quiet(page.request.post(`${remoteOrigin}/api-directa`, { data: 'x', timeout: 5_000 }))
  if (vector === 'page.request con 307') await quiet(page.request.post(`${localOrigin}/salta/307`, { data: 'x', timeout: 5_000 }))
  await page.waitForTimeout(800)
}

test.describe('control sin guarda', () => {
  for (const vector of VECTORS) {
    test(`sin guarda, «${vector}» SÍ llega al remoto`, async ({ page }) => {
      const s = await servers()
      try { await fire(page, vector, s.localOrigin, s.remoteOrigin); expect(s.hits.length, vector).toBeGreaterThan(0) } finally { s.close() }
    })
  }
})

test.describe('con la guarda de las pruebas que escriben', () => {
  test.use({ proxy: LOOPBACK_ONLY_PROXY })
  for (const vector of VECTORS) {
    test(`con guarda, «${vector}» NO llega al remoto`, async ({ page }) => {
      const s = await servers()
      try { await fire(page, vector, s.localOrigin, s.remoteOrigin); expect(s.hits, vector).toEqual([]) } finally { s.close() }
    })
  }
  test('con guarda, la aplicación local sigue respondiendo (página y page.request)', async ({ page }) => {
    const s = await servers()
    try {
      expect((await page.goto(s.localOrigin))?.status()).toBe(200)
      expect((await page.request.get(`${s.localOrigin}/`)).status()).toBe(200)
      expect(await page.evaluate(async () => (await fetch('/')).status)).toBe(200)
    } finally { s.close() }
  })
})

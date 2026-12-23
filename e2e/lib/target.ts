// ES-147 · Destino permitido de las pruebas: bucle local o, solo para las pruebas públicas de lectura y pidiéndolo a propósito, un staging. Nunca producción ni otro host.
// ES-415: el staging de Railway es hoy el entorno del PILOTO. Sin E2E_BASE_URL la suite va a bucle local (nunca a un remoto por defecto), y todo lo que inicia sesión o escribe
// solo corre contra bucle local. No hay ninguna variable para saltarse esta regla.
export const DEFAULT_TARGET = 'http://localhost:8080'

const STAGING_HOST = /^backend-staging-[a-z0-9-]+\.up\.railway\.app$/
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]']

export const WRITES_REFUSED = 'Las pruebas que inician sesión o escriben solo corren contra bucle local (localhost, 127.0.0.1 o [::1]). El staging de Railway es el entorno del piloto y no admite pruebas con escritura (ES-415).'

export function resolveBaseUrl(raw: string | undefined = process.env.E2E_BASE_URL): string {
  const value = (raw && raw.trim()) || DEFAULT_TARGET
  let url: URL
  try { url = new URL(value) } catch { throw new Error(`E2E_BASE_URL no es una URL válida.`) }
  const local = LOCAL_HOSTS.includes(url.hostname) && ['http:', 'https:'].includes(url.protocol)
  const staging = url.protocol === 'https:' && STAGING_HOST.test(url.hostname)
  if (!local && !staging) {
    throw new Error(`E2E_BASE_URL (${url.hostname}) no está permitido: solo localhost o, para las pruebas públicas de lectura, un staging https://backend-staging-*.up.railway.app.`)
  }
  return url.origin
}

/** ¿La dirección apunta a esta máquina? Cualquier cosa ilegible cuenta como que NO. */
export function isLoopback(address: string): boolean {
  try { return LOCAL_HOSTS.includes(new URL(address).hostname) } catch { return false }
}

// E415-1/2/3: `context.route` no ve las redirecciones, los WebSocket ni `page.request`. Esto cierra en la RED del navegador y de page.request: todo lo que no sea bucle local va a un proxy
// que no existe (puerto 9) y falla. Se aplica con `test.use({ proxy })` en las pruebas que escriben.
export const LOOPBACK_ONLY_PROXY = { server: 'http://127.0.0.1:9', bypass: '<-loopback>,localhost,127.0.0.1,[::1]' } // «<-loopback>» primero: sin él Chromium deja pasar todo 127.0.0.0/8 sin proxy

/** Lanza si el destino no es bucle local. Se llama antes de iniciar sesión o escribir. */
export function assertWritesAllowed(base: string = resolveBaseUrl()): void {
  if (!isLoopback(base)) throw new Error(`${WRITES_REFUSED} Destino: ${new URL(base).hostname}.`)
}

/** Qué hacer con una petición del navegador: en las pruebas que escriben, nada sale de la máquina; en las públicas contra un remoto, solo lecturas. */
export function allowRequest({ url, method, writing }: { url: string; method: string; writing: boolean }): boolean {
  if (isLoopback(url)) return true
  if (writing) return false
  return ['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())
}

// Cuentas de prueba: solo por variables de entorno. Nunca se imprimen ni se guardan en reportes. Contra un remoto no se entregan (ES-415).
export function credentialsFor(role: 'USER' | 'THERAPIST' | 'ADMIN' | 'SUPERADMIN', base: string = resolveBaseUrl()) {
  if (!isLoopback(base)) return null
  const email = process.env[`E2E_${role}_EMAIL`]
  const password = process.env[`E2E_${role}_PASSWORD`]
  return email && password ? { email, password } : null
}

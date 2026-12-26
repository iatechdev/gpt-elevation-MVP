// ES-468: llamadas de «Lo que entendimos». Nada se guarda en el navegador.
import { afterLostResponse, parseFacts, type Change, type Fact } from './understoodLogic'

const env = (import.meta as unknown as { env?: Record<string, string | boolean | undefined> }).env ?? {}
const backend = (env.VITE_BACKEND_URL as string | undefined) ?? (env.DEV ? 'http://localhost:8080' : '')

function request(path: string, init: RequestInit, signal?: AbortSignal): Promise<Response> {
  let token = ''
  try { token = localStorage.getItem('elevation_token') ?? '' } catch { /* almacenamiento bloqueado */ }
  // Se aborta al salir de la pantalla o a los 15 s (sin AbortSignal.any: Safari 16 no lo tiene).
  const controller = new AbortController()
  const abort = () => controller.abort()
  signal?.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, 15000)
  return fetch(backend + path, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) }, cache: 'no-store', signal: controller.signal })
    .finally(() => { clearTimeout(timer); signal?.removeEventListener('abort', abort) })
}

export async function readFacts(signal?: AbortSignal): Promise<Fact[]> {
  const response = await request('/api/user/resume-facts', { method: 'GET' }, signal)
  if (!response.ok) throw new Error(`facts_${response.status}`)
  const facts = parseFacts(await response.json())
  if (!facts) throw new Error('facts_shape')
  return facts
}

export type SaveResult =
  | { status: 'saved'; facts: Fact[] }
  | { status: 'changed' }
  | { status: 'contact' }
  | { status: 'duplicate' }
  | { status: 'error' }

/** Guarda todo lo decidido en una sola petición (todo o nada en el servidor). Si la respuesta se pierde, relee antes de decir que no se guardó. */
export async function saveReview(changes: readonly Change[], loaded: readonly Fact[]): Promise<SaveResult> {
  try {
    const response = await request('/api/user/resume-facts/review', { method: 'POST', body: JSON.stringify({ changes }) })
    const body = await response.json().catch(() => null) as { code?: string } | null
    if (response.ok) { const facts = parseFacts(body); if (facts) return { status: 'saved', facts } }
    else if (response.status === 409 && body?.code === 'changed_elsewhere') return { status: 'changed' }
    else if (response.status === 409 && body?.code === 'duplicate') return { status: 'duplicate' }
    else if (response.status === 404 && body?.code === 'fact_not_found') return { status: 'changed' }
    else if (response.status === 422 && body?.code === 'contact_not_allowed') return { status: 'contact' }
    else if (response.status < 500) return { status: 'error' }
  } catch { /* sin respuesta: se relee abajo */ }
  try {
    const fresh = await readFacts()
    const outcome = afterLostResponse(loaded, fresh, changes)
    if (outcome === 'saved') return { status: 'saved', facts: fresh }
    if (outcome === 'changed') return { status: 'changed' }
  } catch { /* tampoco se pudo leer */ }
  return { status: 'error' }
}

export type AddResult =
  | { status: 'added'; fact: Fact }
  | { status: 'duplicate' } | { status: 'contact' } | { status: 'limit' } | { status: 'invalid' } | { status: 'error' }

/** ES-532: agrega una experiencia como dato confirmado de la persona. Idempotente por `requestId`: reintentar tras un fallo de red no duplica. */
export async function addExperience(value: Fact['value'], requestId: string): Promise<AddResult> {
  try {
    const response = await request('/api/user/resume-facts', { method: 'POST', body: JSON.stringify({ requestId, kind: 'experience', value }) })
    const body = await response.json().catch(() => null) as { code?: string; fact?: unknown } | null
    if (response.ok) { const facts = parseFacts({ facts: [body?.fact] }); if (facts?.length === 1) return { status: 'added', fact: facts[0] } }
    else if (response.status === 409 && body?.code === 'duplicate') return { status: 'duplicate' }
    else if (response.status === 409 && body?.code === 'facts_limit') return { status: 'limit' }
    else if (response.status === 422 && body?.code === 'contact_not_allowed') return { status: 'contact' }
    else if (response.status === 400) return { status: 'invalid' }
  } catch { /* sin respuesta */ }
  return { status: 'error' }
}

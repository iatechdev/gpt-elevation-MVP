// ES-513: cliente de «Dirección» (paso 4). Solo habla con /api/skill-map/directions*; nunca manda un id de persona. Valida la forma de lo que llega y traduce los errores
// del servidor a tipos que la pantalla sabe explicar. Pedir sugerencias es la ÚNICA llamada que gasta IA; las demás no.
import { readResetsAt } from '../limitReset.ts'
export type DireccionFailure = 'expired' | 'consent' | 'budget' | 'few' | 'no_capacities' | 'busy' | 'gone' | 'unavailable' | 'provider' | 'not_found' | 'network' | 'error'
export class DireccionError extends Error {
  readonly kind: DireccionFailure
  readonly resetsAt: string | null
  constructor(kind: DireccionFailure, resetsAt: string | null = null) { super(kind); this.kind = kind; this.resetsAt = resetsAt }
}
export const ASK_TIMEOUT_MS = 60000

export type DireccionSkill = { skillKey: string; label: { es?: string; en?: string } }
// ES-559: estado de cada dirección (lo calcula el servidor): borrador, elegida, requiere revisión, confirmada o descartada.
export type DireccionStatus = 'draft' | 'chosen' | 'needs_review' | 'confirmed' | 'discarded'
export const STATUSES: readonly DireccionStatus[] = ['draft', 'chosen', 'needs_review', 'confirmed', 'discarded']
export type Direccion = { id: string; title: string; why: string; quotes: string[]; skills: DireccionSkill[]; status: DireccionStatus; confirmedAt: string | null; discardedAt: string | null }
/** ES-559: qué cambió desde que se leyó (solo conteos y etiquetas del catálogo; nunca texto de la conversación). null = no hay detalle (filas antiguas). */
export type DireccionChanges = { answers: { added: number; edited: number; removed: number }; capacities: { added: DireccionSkill[]; removed: DireccionSkill[] }; links: { talk: boolean; map: boolean } }
export type DireccionState = {
  consent: boolean; answers: number; minAnswers: number; capacities: number; decided: boolean
  state: 'none' | 'ready' | 'for_review'; directions: Direccion[]; chosenId: string | null; changes: DireccionChanges | null
}
type Opts = { baseUrl: string; token: string; signal?: AbortSignal; fetcher?: typeof fetch }

const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0

export function failureOf(status: number, code: string): DireccionFailure {
  if (status === 401) return 'expired'
  if (status === 403 && (code === 'source_consent_required' || code === 'source_consent_revoked' || code === 'consent_required')) return 'consent'
  if (status === 404) return 'not_found'
  if (status === 409) return 'busy'
  if (status === 410) return 'gone'
  if (status === 429 && code === 'ai_budget_exhausted') return 'budget' // un 429 rate_limited NO es el límite de análisis: no habla de renovación (error genérico con reintento)
  if (status === 422 && (code === 'no_talk_answers' || code === 'too_few_answers')) return 'few'
  if (status === 422 && code === 'no_capacities') return 'no_capacities'
  if (status === 503) return 'unavailable'
  if (status === 502) return 'provider'
  return 'error'
}

/** Devuelve el estado o null si la respuesta no tiene la forma esperada (se trata como error: nunca se inventa una dirección). */
export function parseState(value: unknown): DireccionState | null {
  if (!object(value) || typeof value.consent !== 'boolean' || typeof value.decided !== 'boolean' || !Array.isArray(value.directions)) return null
  if (!['none', 'ready', 'for_review'].includes(value.state as string)) return null
  const directions: Direccion[] = []
  for (const raw of value.directions) {
    if (!object(raw) || !text(raw.id) || !text(raw.title) || !text(raw.why) || !Array.isArray(raw.quotes) || !Array.isArray(raw.skills)) return null
    const quotes = raw.quotes.map(item => (object(item) && text(item.quote) ? item.quote : null))
    if (quotes.includes(null)) return null
    const skills = raw.skills.flatMap(item => (object(item) && text(item.skillKey) ? [{ skillKey: item.skillKey, label: object(item.label) ? { es: text(item.label.es) ? item.label.es : undefined, en: text(item.label.en) ? item.label.en : undefined } : {} }] : []))
    const status = STATUSES.includes(raw.status as DireccionStatus) ? (raw.status as DireccionStatus) : 'draft'
    directions.push({ id: raw.id, title: raw.title, why: raw.why, quotes: quotes as string[], skills, status, confirmedAt: text(raw.confirmedAt) ? raw.confirmedAt : null, discardedAt: text(raw.discardedAt) ? raw.discardedAt : null })
  }
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0)
  const skillList = (x: unknown): DireccionSkill[] => (Array.isArray(x) ? x.flatMap(item => (object(item) && text(item.skillKey) ? [{ skillKey: item.skillKey, label: object(item.label) ? { es: text(item.label.es) ? item.label.es : undefined, en: text(item.label.en) ? item.label.en : undefined } : {} }] : [])) : [])
  const ch = value.changes
  const changes: DireccionChanges | null = object(ch) && object(ch.answers) && object(ch.capacities) && object(ch.links)
    ? { answers: { added: n(ch.answers.added), edited: n(ch.answers.edited), removed: n(ch.answers.removed) }, capacities: { added: skillList(ch.capacities.added), removed: skillList(ch.capacities.removed) }, links: { talk: ch.links.talk === true, map: ch.links.map === true } }
    : null
  return {
    consent: value.consent, answers: n(value.answers), minAnswers: n(value.minAnswers) || 3, capacities: n(value.capacities), decided: value.decided,
    state: value.state as DireccionState['state'], directions, chosenId: text(value.chosenId) ? value.chosenId : null, changes,
  }
}

async function call(path: string, { baseUrl, token, signal, fetcher = fetch }: Opts, init: { method: string; body?: unknown; timeout?: number }): Promise<unknown> {
  if (!token) throw new DireccionError('expired')
  const timeout = init.timeout ? AbortSignal.timeout(init.timeout) : undefined
  const signals = [signal, timeout].filter((s): s is AbortSignal => Boolean(s))
  let response: Response
  try {
    response = await fetcher(`${baseUrl.replace(/\/$/, '')}/api/skill-map/directions${path}`, {
      method: init.method, cache: 'no-store', signal: signals.length > 1 ? AbortSignal.any(signals) : signals[0],
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    })
  } catch (error) { if (signal?.aborted) throw error; throw new DireccionError('network') }
  const value: unknown = await response.json().catch(() => null)
  if (!response.ok) throw new DireccionError(failureOf(response.status, object(value) && typeof value.code === 'string' ? value.code : ''), response.status === 429 && object(value) && value.code === 'ai_budget_exhausted' ? readResetsAt(value) : null)
  return value
}

export async function readDirecciones(opts: Opts): Promise<DireccionState> {
  const state = parseState(await call('', opts, { method: 'GET' }))
  if (!state) throw new DireccionError('error')
  return state
}

/** Pide sugerencias (gasta IA solo si no hay resultado guardado o `force`). Mismo `requestId` en un reintento: el servidor no cobra dos veces. */
export async function askDirecciones(opts: Opts, input: { requestId: string; locale: 'es' | 'en'; force?: boolean }): Promise<DireccionState> {
  const state = parseState(await call('', opts, { method: 'POST', body: input.force ? input : { requestId: input.requestId, locale: input.locale }, timeout: ASK_TIMEOUT_MS }))
  if (!state) throw new DireccionError('error')
  return state
}

/** Elegir una dirección (o `null` para quitar la elección). Devuelve el id elegido y si ya hay decisión. */
export async function chooseDireccion(opts: Opts, directionId: string | null): Promise<{ chosenId: string | null; decided: boolean }> {
  const value = await call('/choice', opts, { method: 'PUT', body: { directionId } })
  if (!object(value) || typeof value.decided !== 'boolean') throw new DireccionError('error')
  return { chosenId: text(value.chosenId) ? value.chosenId : null, decided: value.decided }
}

/** ES-539: «Confirmar esta dirección» (sin IA): renueva lo que la persona vio cuando confirma la que YA eligió. Solo funciona con la dirección elegida. */
export async function confirmDireccion(opts: Opts, directionId: string): Promise<void> {
  const value = await call('/choice', opts, { method: 'PUT', body: { directionId, reconfirm: true } })
  if (!object(value) || value.chosenId !== directionId) throw new DireccionError('error')
}

/** ES-559: «No me representa» guardado (o recuperar con `discarded: false`). Sin IA. 409 = es la elegida; 404 = ya no existe. */
export async function discardDireccion(opts: Opts, directionId: string, discarded: boolean): Promise<string | null> {
  const value = await call('/discard', opts, { method: 'PUT', body: { directionId, discarded } })
  if (!object(value) || value.discarded !== discarded) throw new DireccionError('error')
  return text(value.discardedAt) ? value.discardedAt : null
}

/** «Seguir sin dirección»: decide sin IA y sin permiso. */
export async function skipDirecciones(opts: Opts): Promise<void> {
  const value = await call('/skip', opts, { method: 'POST', body: {} })
  if (!object(value) || value.decided !== true) throw new DireccionError('error')
}

export function newRequestId(): string {
  const c = globalThis.crypto
  return c && typeof c.randomUUID === 'function' ? c.randomUUID() : `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`
}

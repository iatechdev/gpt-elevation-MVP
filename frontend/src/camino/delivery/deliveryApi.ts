// ES-471: lectura de la vista previa y descarga del PDF de «Entrega». Lo que se muestra es lo que el servidor armó con datos confirmados; aquí solo se comprueba la forma.
// El contacto viaja en el cuerpo del POST (nunca en la URL) y no se guarda en ningún lado.
import { SpaceError } from '../../space/api.ts'

export type DeliveryLang = 'es' | 'en'
export type FactSource = { factId: number; origin: 'resume' | 'person' }
// ES-489/491: orígenes y bloques nuevos, solo detrás de `enriched`.
export type EvidenceSource = { evidenceId: number; version: number; origin: 'talk' | 'map' }
export type SkillSource = { skillKey: string; origin: 'map' }
export type Source = FactSource | EvidenceSource | SkillSource
export type Block =
  | { kind: 'entry'; title: string; detail: string; dates: string; emphasis: boolean; sources: Source[] }
  | { kind: 'inline'; text: string; heading?: string; generated?: boolean; sources: Source[] }
  | { kind: 'bullet'; text: string; sources: Source[] }
  | { kind: 'story'; title: string; lines: string[]; sources: Source[] }
  | { kind: 'card'; title: string; text: string; sources: Source[] }
export type Section = { key: string; heading: string; blocks: Block[] }
export type DeliveryDocument = { lang: DeliveryLang; header: { name: string; headline: { text: string; sources: Source[] } | null }; sections: Section[]; counts: DocumentCounts; omitted: number }
export type DocumentCounts = { confirmed: number; achievements?: number; achievementsOmitted?: number; skills?: number; contributions?: number }
export type DeliveryCounts = { confirmed: number; pending: number; needsReview: number }
export type Delivery = { state: 'ready'; document: DeliveryDocument; counts: DeliveryCounts } | { state: 'blocked'; document: null; counts: DeliveryCounts }
export type Contact = { city: string; email: string; phone: string; link: string }
export const EMPTY_CONTACT: Contact = { city: '', email: '', phone: '', link: '' }

const env = (import.meta as unknown as { env?: Record<string, string | boolean | undefined> }).env ?? {}
export const backend = (env.VITE_BACKEND_URL as string | undefined) ?? (env.DEV ? 'http://localhost:8080' : '')
const isCount = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 0
const isText = (v: unknown) => typeof v === 'string'
const isSource = (s: unknown, enriched: boolean) => {
  const x = s as Record<string, unknown> | null
  if (!x || typeof x !== 'object') return false
  if (Number.isSafeInteger(x.factId)) return x.origin === 'resume' || x.origin === 'person'
  if (!enriched) return false // sin enriched, solo el contrato de ES-471
  if (Number.isSafeInteger(x.evidenceId)) return Number.isSafeInteger(x.version) && (x.origin === 'talk' || x.origin === 'map')
  return isText(x.skillKey) && x.skillKey !== '' && x.origin === 'map'
}
const isSources = (v: unknown, enriched = false) => Array.isArray(v) && v.length > 0 && v.every(s => isSource(s, enriched))

function parseBlock(raw: unknown, enriched: boolean): Block {
  const b = raw as Record<string, unknown> | null
  if (!b || !isSources(b.sources, enriched)) throw new SpaceError(502)
  if (b.kind === 'entry' && isText(b.title) && isText(b.detail) && isText(b.dates) && typeof b.emphasis === 'boolean') return b as unknown as Block
  if (b.kind === 'bullet' && isText(b.text)) return b as unknown as Block
  if (b.kind === 'inline' && isText(b.text)) {
    if (!enriched && (b.heading !== undefined || b.generated !== undefined)) throw new SpaceError(502)
    if ((b.heading !== undefined && !isText(b.heading)) || (b.generated !== undefined && typeof b.generated !== 'boolean')) throw new SpaceError(502)
    return b as unknown as Block
  }
  if (enriched && b.kind === 'story' && isText(b.title) && Array.isArray(b.lines) && b.lines.every(isText)) return b as unknown as Block
  if (enriched && b.kind === 'card' && isText(b.title) && isText(b.text)) return b as unknown as Block
  throw new SpaceError(502)
}

function parseDocCounts(raw: unknown, confirmed: number, enriched: boolean): DocumentCounts {
  const out: DocumentCounts = { confirmed }
  if (!enriched || raw === undefined) return out
  const c = raw as Record<string, unknown> | null
  if (!c || typeof c !== 'object') throw new SpaceError(502)
  for (const key of ['achievements', 'achievementsOmitted', 'skills', 'contributions'] as const) {
    if (c[key] === undefined) continue
    if (!isCount(c[key])) throw new SpaceError(502)
    out[key] = c[key] as number
  }
  return out
}

/** Forma esperada de GET /api/user/delivery; cualquier otra cosa se trata como error (nunca se inventa contenido). */
export function parseDelivery(value: unknown, lang: DeliveryLang, { enriched = false }: { enriched?: boolean } = {}): Delivery {
  const body = value as { state?: unknown; lang?: unknown; document?: unknown; counts?: unknown } | null
  const c = body?.counts as Record<string, unknown> | undefined
  if (!body || body.lang !== lang || !c || !isCount(c.confirmed) || !isCount(c.pending) || !isCount(c.needsReview)) throw new SpaceError(502)
  const counts = { confirmed: c.confirmed as number, pending: c.pending as number, needsReview: c.needsReview as number }
  if (body.state === 'blocked' && body.document === null) return { state: 'blocked', document: null, counts }
  const d = body.document as { counts?: unknown; omitted?: unknown; lang?: unknown; header?: { name?: unknown; headline?: { text?: unknown; sources?: unknown } | null }; sections?: unknown } | null
  if (body.state !== 'ready' || !d || !d.header || !isText(d.header.name) || !Array.isArray(d.sections)) throw new SpaceError(502)
  if (d.omitted !== undefined && !isCount(d.omitted)) throw new SpaceError(502)
  const headline = d.header.headline
  if (headline && (!isText(headline.text) || !isSources(headline.sources, enriched))) throw new SpaceError(502)
  const sections = d.sections.map((s: { key?: unknown; heading?: unknown; blocks?: unknown }) => {
    if (!s || !isText(s.key) || !isText(s.heading) || !Array.isArray(s.blocks)) throw new SpaceError(502)
    return { key: s.key as string, heading: s.heading as string, blocks: s.blocks.map(b => parseBlock(b, enriched)) }
  })
  return { state: 'ready', counts, document: { lang, header: { name: d.header.name as string, headline: headline ? { text: headline.text as string, sources: headline.sources as Source[] } : null }, sections, counts: parseDocCounts(d.counts, counts.confirmed, enriched), omitted: (d.omitted as number | undefined) ?? 0 } }
}

export const tokenOf = () => { try { return localStorage.getItem('elevation_token') ?? '' } catch { return '' } }
// Aborta al salir de la pantalla o a los `ms` (sin AbortSignal.any: Safari 16 no lo tiene).
export async function timed(url: string, init: RequestInit, signal: AbortSignal | undefined, ms: number): Promise<Response> {
  const controller = new AbortController(); const abort = () => controller.abort()
  signal?.addEventListener('abort', abort, { once: true }); const timer = setTimeout(abort, ms)
  try { return await fetch(url, { ...init, cache: 'no-store', signal: controller.signal }) } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort) }
}
export const codeOf = async (response: Response) => { try { const data = await response.json(); return typeof data?.code === 'string' ? data.code : '' } catch { return '' } }

export type ReadOptions = { enriched?: boolean; profile?: boolean; contributions?: boolean }
/** Sin opciones es la lectura de ES-471; con `enriched` suma logros y palabras clave (ES-489) y, si se pide, Perfil y Aportes (ES-491). */
export async function readDelivery(lang: DeliveryLang, signal: AbortSignal, options: ReadOptions = {}): Promise<Delivery> {
  const query = new URLSearchParams({ lang })
  if (options.enriched) {
    query.set('enriched', '1')
    if (options.profile === false) query.set('profile', '0')
    if (options.contributions === false) query.set('contributions', '0')
  }
  const response = await timed(`${backend}/api/user/delivery?${query}`, { headers: { Authorization: `Bearer ${tokenOf()}` } }, signal, 15000)
  if (!response.ok) throw new SpaceError(response.status, await codeOf(response))
  return parseDelivery(await response.json().catch(() => null), lang, { enriched: Boolean(options.enriched) })
}

/** Solo manda los campos que la persona llenó; vacío = no se envía. */
export function contactBody(contact: Contact): Partial<Contact> {
  const out: Partial<Contact> = {}
  for (const key of ['city', 'email', 'phone', 'link'] as const) { const v = contact[key].trim(); if (v) out[key] = v }
  return out
}

/** Línea de contacto de la vista previa: igual que la del PDF (el servidor la valida al generar). */
export const contactPreview = (contact: Contact) => [contact.city, contact.email, contact.phone, contact.link].map(v => v.trim()).filter(Boolean).join(' · ')

export async function downloadResume(lang: DeliveryLang, contact: Contact): Promise<void> {
  const response = await timed(`${backend}/api/user/delivery/resume.pdf`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenOf()}` }, body: JSON.stringify({ lang, contact: contactBody(contact) }),
  }, undefined, 45000)
  if (!response.ok) throw new SpaceError(response.status, await codeOf(response))
  if (!(response.headers.get('content-type') ?? '').startsWith('application/pdf')) throw new SpaceError(502)
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url; link.download = lang === 'en' ? 'resume.pdf' : 'hoja-de-vida.pdf'; link.rel = 'noopener'
  document.body.appendChild(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

// ES-471: lectura de la vista previa y descarga del PDF de «Entrega». Lo que se muestra es lo que el servidor armó con datos confirmados; aquí solo se comprueba la forma.
// El contacto viaja en el cuerpo del POST (nunca en la URL) y no se guarda en ningún lado.
import { SpaceError } from '../../space/api.ts'

export type DeliveryLang = 'es' | 'en'
export type FactSource = { factId: number; origin: 'resume' | 'person' }
// ES-489/491: orígenes y bloques nuevos, solo detrás de `enriched`.
export type EvidenceSource = { evidenceId: number; version: number; origin: 'talk' | 'map' }
export type SkillSource = { skillKey: string; origin: 'map' }
// ES-544: un término del cargo que la persona marcó (de catálogo o escrito por ella).
export type TermSource = { term: string; origin: 'catalog' | 'person' }
export type Source = FactSource | EvidenceSource | SkillSource | TermSource
export type ProfileParts = { role: string; organization: string; years: string; skills: string[] }
// ES-554: una línea confirmada de la experiencia (lo que la hoja subida decía bajo su cargo), con su origen.
export type EntryLine = { text: string; sources: Source[] }
export type Block =
  | { kind: 'entry'; title: string; detail: string; dates: string; emphasis: boolean; lines?: EntryLine[]; sources: Source[] }
  | { kind: 'inline'; text: string; heading?: string; generated?: boolean; fromSummary?: boolean; parts?: ProfileParts; sources: Source[] }
  | { kind: 'bullet'; text: string; sources: Source[] }
  | { kind: 'story'; title: string; lines: string[]; sources: Source[] }
  | { kind: 'card'; title: string; text: string; sources: Source[] }
export type Section = { key: string; heading: string; blocks: Block[] }
export type DeliveryDocument = { lang: DeliveryLang; header: { name: string; headline: { text: string; sources: Source[] } | null; objective?: { label: string; text: string } }; sections: Section[]; counts: DocumentCounts; omitted: number }
export type DocumentCounts = { confirmed: number; achievements?: number; achievementsOmitted?: number; skills?: number; contributions?: number }
export type DeliveryCounts = { confirmed: number; pending: number; needsReview: number }
// ES-494: todo lo elegible, con su clave por origen (f{id} hoja, e{id} logro, k{skillKey} palabra clave) y si hoy está fuera. El nivel es solo informativo y nunca entra en la hoja.
export type SelFact = { key: string; section: string; label: string; excluded: boolean }
export type SelStory = { key: string; title: string; origin: 'talk' | 'map'; excluded: boolean }
export type SelKeyword = { key: string; label: string; territory: { id: string; label: string } | null; backers: { key: string; title: string; origin: 'talk' | 'map' }[]; backerCount: number; level: number | null; excluded: boolean; withoutBacking: boolean }
export type Selection = { facts: SelFact[]; stories: SelStory[]; keywords: SelKeyword[]; storiesOmitted: number }
export type Delivery = { state: 'ready'; pages?: number | null; document: DeliveryDocument; counts: DeliveryCounts; selection: Selection | null } | { state: 'blocked'; document: null; counts: DeliveryCounts; selection: null }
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
  if (isText(x.term)) return x.term !== '' && (x.origin === 'catalog' || x.origin === 'person')
  if (Number.isSafeInteger(x.evidenceId)) return Number.isSafeInteger(x.version) && (x.origin === 'talk' || x.origin === 'map')
  return isText(x.skillKey) && x.skillKey !== '' && x.origin === 'map'
}
const isSources = (v: unknown, enriched = false) => Array.isArray(v) && v.length > 0 && v.every(s => isSource(s, enriched))

function parseBlock(raw: unknown, enriched: boolean): Block {
  const b = raw as Record<string, unknown> | null
  if (!b || !isSources(b.sources, enriched)) throw new SpaceError(502)
  if (b.kind === 'entry' && isText(b.title) && isText(b.detail) && isText(b.dates) && typeof b.emphasis === 'boolean') {
    if (b.lines !== undefined && !(Array.isArray(b.lines) && b.lines.every(line => { const x = line as Record<string, unknown> | null; return !!x && isText(x.text) && isSources(x.sources, enriched) }))) throw new SpaceError(502)
    return b as unknown as Block
  }
  if (b.kind === 'bullet' && isText(b.text)) return b as unknown as Block
  if (b.kind === 'inline' && isText(b.text)) {
    if (!enriched && (b.heading !== undefined || b.generated !== undefined)) throw new SpaceError(502)
    if ((b.heading !== undefined && !isText(b.heading)) || (b.generated !== undefined && typeof b.generated !== 'boolean') || (b.fromSummary !== undefined && typeof b.fromSummary !== 'boolean')) throw new SpaceError(502)
    return b as unknown as Block
  }
  if (enriched && b.kind === 'story' && isText(b.title) && Array.isArray(b.lines) && b.lines.every(isText)) return b as unknown as Block
  if (enriched && b.kind === 'card' && isText(b.title) && isText(b.text)) return b as unknown as Block
  throw new SpaceError(502)
}

const isKey = (v: unknown) => typeof v === 'string' && /^(?:[fe][1-9]\d{0,9}|k[a-z0-9_.-]{1,48})$/.test(v)
const isOrigin = (v: unknown) => v === 'talk' || v === 'map'
/** Lo elegible que describe ES-494; una forma distinta es error (la pantalla nunca ofrece lo que el servidor no dijo). */
export function parseSelection(raw: unknown): Selection {
  const r = raw as { facts?: unknown; stories?: unknown; keywords?: unknown; storiesOmitted?: unknown } | null
  if (!r || !Array.isArray(r.facts) || !Array.isArray(r.stories) || !Array.isArray(r.keywords) || !isCount(r.storiesOmitted)) throw new SpaceError(502)
  const keys = new Set<string>()
  const once = (k: unknown) => { if (!isKey(k) || keys.has(k as string)) throw new SpaceError(502); keys.add(k as string) }
  const facts = r.facts.map((x: Record<string, unknown>) => { if (!x || !isText(x.section) || !isText(x.label) || typeof x.excluded !== 'boolean' || !String(x.key).startsWith('f')) throw new SpaceError(502); once(x.key); return x as unknown as SelFact })
  const stories = r.stories.map((x: Record<string, unknown>) => { if (!x || !isText(x.title) || !isOrigin(x.origin) || typeof x.excluded !== 'boolean' || !String(x.key).startsWith('e')) throw new SpaceError(502); once(x.key); return x as unknown as SelStory })
  const keywords = r.keywords.map((x: Record<string, unknown>) => {
    const t = x?.territory as { id?: unknown; label?: unknown } | null
    const level = x?.level
    if (!x || !isText(x.label) || !String(x.key).startsWith('k') || !Array.isArray(x.backers) || !isCount(x.backerCount) || typeof x.excluded !== 'boolean' || typeof x.withoutBacking !== 'boolean'
      || (t !== null && (!t || !isText(t.id) || !isText(t.label))) || (level !== null && !(Number.isInteger(level) && (level as number) >= 1 && (level as number) <= 4))) throw new SpaceError(502)
    if (!x.backers.every((b: Record<string, unknown>) => b && isKey(b.key) && String(b.key).startsWith('e') && isText(b.title) && isOrigin(b.origin))) throw new SpaceError(502)
    once(x.key); return x as unknown as SelKeyword
  })
  return { facts, stories, keywords, storiesOmitted: r.storiesOmitted as number }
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
  if (body.state === 'blocked' && body.document === null) return { state: 'blocked', document: null, counts, selection: null }
  const d = body.document as { counts?: unknown; omitted?: unknown; lang?: unknown; header?: { name?: unknown; headline?: { text?: unknown; sources?: unknown } | null; objective?: { label?: unknown; text?: unknown } }; sections?: unknown } | null
  if (body.state !== 'ready' || !d || !d.header || !isText(d.header.name) || !Array.isArray(d.sections)) throw new SpaceError(502)
  if (d.omitted !== undefined && !isCount(d.omitted)) throw new SpaceError(502)
  const headline = d.header.headline
  const obj = d.header.objective
  if (obj !== undefined && (!enriched || !obj || !isText(obj.label) || !isText(obj.text))) throw new SpaceError(502)
  if (headline && (!isText(headline.text) || !isSources(headline.sources, enriched))) throw new SpaceError(502)
  const sections = d.sections.map((s: { key?: unknown; heading?: unknown; blocks?: unknown }) => {
    if (!s || !isText(s.key) || !isText(s.heading) || !Array.isArray(s.blocks)) throw new SpaceError(502)
    return { key: s.key as string, heading: s.heading as string, blocks: s.blocks.map(b => parseBlock(b, enriched)) }
  })
  const rawPages = (body as { pages?: unknown }).pages
  const pages = enriched && typeof rawPages === 'number' && Number.isInteger(rawPages) && rawPages > 0 ? rawPages : null // ES-530: null = el servidor no pudo calcularlo; no se avisa
  return { state: 'ready', pages, counts, selection: enriched ? parseSelection((body as { selection?: unknown }).selection) : null, document: { lang, header: { name: d.header.name as string, headline: headline ? { text: headline.text as string, sources: headline.sources as Source[] } : null, ...(obj ? { objective: { label: obj.label as string, text: obj.text as string } } : {}) }, sections, counts: parseDocCounts(d.counts, counts.confirmed, enriched), omitted: (d.omitted as number | undefined) ?? 0 } }
}

export const tokenOf = () => { try { return localStorage.getItem('elevation_token') ?? '' } catch { return '' } }
// Aborta al salir de la pantalla o a los `ms` (sin AbortSignal.any: Safari 16 no lo tiene).
export async function timed(url: string, init: RequestInit, signal: AbortSignal | undefined, ms: number): Promise<Response> {
  const controller = new AbortController(); const abort = () => controller.abort()
  signal?.addEventListener('abort', abort, { once: true }); const timer = setTimeout(abort, ms)
  try { return await fetch(url, { ...init, cache: 'no-store', signal: controller.signal }) } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort) }
}
export const codeOf = async (response: Response) => { try { const data = await response.json(); return typeof data?.code === 'string' ? data.code : '' } catch { return '' } }

export type ReadOptions = { enriched?: boolean; profile?: boolean; contributions?: boolean; exclude?: string[] }
/** Sin opciones es la lectura de ES-471; con `enriched` suma logros y palabras clave (ES-489) y, si se pide, Perfil y Aportes (ES-491). */
export async function readDelivery(lang: DeliveryLang, signal: AbortSignal, options: ReadOptions = {}): Promise<Delivery> {
  const query = new URLSearchParams({ lang })
  if (options.enriched) {
    query.set('enriched', '1')
    if (options.profile === false) query.set('profile', '0')
    if (options.contributions === false) query.set('contributions', '0')
    if (options.exclude && options.exclude.length > 0) query.set('exclude', [...options.exclude].sort().join(','))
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

/** ES-493: lo que la v2 suma al cuerpo del PDF. Todo opcional; sin nada, el cuerpo es el de ES-471. */
export type PdfExtras = { enriched?: boolean; exclude?: string[]; profile?: { include?: boolean; text?: string }; contributions?: { include?: boolean }; translation?: { sourceHash: string; sourceLang: DeliveryLang; reviewed: true; items: { id: string; text: string }[] } }
export function pdfBody(lang: DeliveryLang, contact: Contact, extras: PdfExtras = {}) {
  const body: Record<string, unknown> = { lang, contact: contactBody(contact) }
  if (!extras.enriched) return body
  body.enriched = true
  if (extras.exclude && extras.exclude.length > 0) body.exclude = [...extras.exclude].sort()
  if (extras.profile) body.profile = extras.profile
  if (extras.contributions) body.contributions = extras.contributions
  if (extras.translation) body.translation = extras.translation
  return body
}

export async function downloadResume(lang: DeliveryLang, contact: Contact, extras: PdfExtras = {}): Promise<void> {
  const response = await timed(`${backend}/api/user/delivery/resume.pdf`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenOf()}` }, body: JSON.stringify(pdfBody(lang, contact, extras)),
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

/** ES-534: la selección de la hoja se conserva. El servidor la resuelve (valor por defecto y logros nuevos incluidos) y es de la persona de la sesión. */
// ES-544: el cargo que busca y los términos que marcó se guardan junto a la selección (solo referencias y texto suyo; el servidor pone las etiquetas del catálogo).
export type TermRole = { kind: 'direction' } | { kind: 'catalog'; occupationId: string } | { kind: 'own'; text: string }
export type TermItem = { kind: 'catalog'; occupationId: string; competencyId: string } | { kind: 'own'; text: string }
export type SavedTerms = { role: TermRole | null; items: TermItem[] }
export const NO_TERMS: SavedTerms = { role: null, items: [] }
export type SavedSelection = { saved: boolean; exclude: string[]; terms: SavedTerms | null }
const ID = /^[A-Za-z0-9_:.-]{1,80}$/
const parseTerms = (raw: unknown): SavedTerms | null => {
  if (raw === null || raw === undefined) return null
  const t = raw as { role?: unknown; items?: unknown }
  if (typeof t !== 'object' || !Array.isArray(t.items)) throw new SpaceError(502)
  const r = t.role as Record<string, unknown> | null
  let role: TermRole | null = null
  if (r) {
    if (r.kind === 'direction') role = { kind: 'direction' }
    else if (r.kind === 'catalog' && typeof r.occupationId === 'string' && ID.test(r.occupationId)) role = { kind: 'catalog', occupationId: r.occupationId }
    else if (r.kind === 'own' && typeof r.text === 'string') role = { kind: 'own', text: r.text }
    else throw new SpaceError(502)
  }
  const items = t.items.map((x: Record<string, unknown>): TermItem => {
    if (x && x.kind === 'catalog' && typeof x.occupationId === 'string' && ID.test(x.occupationId) && typeof x.competencyId === 'string' && ID.test(x.competencyId)) return { kind: 'catalog', occupationId: x.occupationId, competencyId: x.competencyId }
    if (x && x.kind === 'own' && typeof x.text === 'string') return { kind: 'own', text: x.text }
    throw new SpaceError(502)
  })
  return { role, items }
}
const KEY = /^(?:[fe][1-9]\d{0,9}|k[a-z0-9_.-]{1,48})$/
const parseSaved = (body: unknown): SavedSelection => {
  const b = body as { saved?: unknown; exclude?: unknown; terms?: unknown } | null
  if (!b || typeof b.saved !== 'boolean' || !Array.isArray(b.exclude) || b.exclude.some(k => typeof k !== 'string' || !KEY.test(k))) throw new SpaceError(502)
  return { saved: b.saved, exclude: b.exclude as string[], terms: parseTerms(b.terms) }
}
export async function readSelection(signal: AbortSignal): Promise<SavedSelection> {
  const response = await timed(`${backend}/api/user/delivery/selection`, { headers: { Authorization: `Bearer ${tokenOf()}` } }, signal, 15000)
  if (!response.ok) throw new SpaceError(response.status, await codeOf(response))
  return parseSaved(await response.json().catch(() => null))
}
/** Reemplazo completo (idempotente). `keepalive` deja que el último cambio llegue aunque la persona cierre o salga de la pantalla. */
/** `seen` = las claves de logro que la pantalla mostró: el servidor las valida contra los logros de la persona (un logro que no vio sigue la regla de «nuevo»). */
export async function saveSelection(exclude: string[], seen: string[], signal?: AbortSignal, keepalive = false, terms?: SavedTerms | null): Promise<SavedSelection> {
  const response = await timed(`${backend}/api/user/delivery/selection`, { method: 'PUT', keepalive, headers: { Authorization: `Bearer ${tokenOf()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ exclude: [...exclude].sort(), seen: [...seen].sort(), ...(terms === undefined ? {} : { terms: terms && (terms.role || terms.items.length > 0) ? terms : null }) }) }, signal, 15000)
  if (!response.ok) throw new SpaceError(response.status, await codeOf(response))
  return parseSaved(await response.json().catch(() => null))
}

// ES-544: el catálogo esm_* (borrador editorial, solo lectura). Cargos con su título ES/EN y, por cargo, sus competencias con etiqueta ES/EN; una etiqueta que falta (null) en un idioma no se ofrece.
export type CatalogOccupation = { id: string; title: { es: string | null; en: string | null } }
export type CatalogCompetency = { id: string; label: { es: string | null; en: string | null } }
const pair = (v: unknown): { es: string | null; en: string | null } => {
  const p = v as { es?: unknown; en?: unknown } | null
  if (!p || typeof p !== 'object') throw new SpaceError(502)
  const one = (x: unknown) => (typeof x === 'string' && x.trim() ? x : null)
  return { es: one(p.es), en: one(p.en) }
}
export async function readOccupations(signal: AbortSignal): Promise<CatalogOccupation[]> {
  const response = await timed(`${backend}/api/esm/occupations`, { headers: { Authorization: `Bearer ${tokenOf()}` } }, signal, 15000)
  if (!response.ok) throw new SpaceError(response.status, await codeOf(response))
  const body = (await response.json().catch(() => null)) as { occupations?: unknown } | null
  if (!body || !Array.isArray(body.occupations)) throw new SpaceError(502)
  return body.occupations.map((o: { id?: unknown; title?: unknown }) => { if (!o || typeof o.id !== 'string' || !ID.test(o.id)) throw new SpaceError(502); return { id: o.id, title: pair(o.title) } })
}
export async function readCompetencies(occupationId: string, signal: AbortSignal): Promise<CatalogCompetency[]> {
  const response = await timed(`${backend}/api/esm/occupations/${encodeURIComponent(occupationId)}`, { headers: { Authorization: `Bearer ${tokenOf()}` } }, signal, 15000)
  if (!response.ok) throw new SpaceError(response.status, await codeOf(response))
  const body = (await response.json().catch(() => null)) as { competencies?: unknown } | null
  if (!body || !Array.isArray(body.competencies)) throw new SpaceError(502)
  return body.competencies.map((c: { id?: unknown; label?: unknown }) => { if (!c || typeof c.id !== 'string' || !ID.test(c.id)) throw new SpaceError(502); return { id: c.id, label: pair(c.label) } })
}

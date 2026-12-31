// ES-493 · Entrega v2: traducción con IA revisada por la persona (contrato de ES-490). Nada se guarda: el estado vive en memoria (deliveryStore).
// Aquí solo hay forma de los datos, llamada al servidor y reglas puras (qué estado muestra cada código de error, cuándo una traducción quedó vieja).
import { SpaceError } from '../../space/api.ts'
import { backend, timed, tokenOf, type DeliveryLang } from './deliveryApi.ts'

export type TranslationItem = { id: string; original: string; translation: string }
export type Proposal = { sourceHash: string; sourceLang: DeliveryLang; targetLang: DeliveryLang; items: TranslationItem[] }
export const MAX_ITEMS = 120 // igual que el servidor (translation.MAX_ITEMS)

const isLang = (v: unknown): v is DeliveryLang => v === 'es' || v === 'en'

/** Forma estricta de la propuesta: cualquier otra cosa es error (nunca se inventa texto). */
export function parseProposal(value: unknown, sourceLang: DeliveryLang, targetLang: DeliveryLang): Proposal {
  const v = value as { sourceHash?: unknown; sourceLang?: unknown; targetLang?: unknown; items?: unknown } | null
  if (!v || typeof v.sourceHash !== 'string' || !v.sourceHash || v.sourceLang !== sourceLang || v.targetLang !== targetLang || !isLang(v.sourceLang) || !Array.isArray(v.items) || v.items.length === 0 || v.items.length > MAX_ITEMS) throw new SpaceError(502)
  const seen = new Set<string>()
  const items = v.items.map((raw: unknown) => {
    const i = raw as Record<string, unknown> | null
    if (!i || typeof i.id !== 'string' || !i.id || seen.has(i.id) || typeof i.original !== 'string' || typeof i.translation !== 'string' || !i.translation.trim()) throw new SpaceError(502)
    seen.add(i.id)
    return { id: i.id, original: i.original, translation: i.translation }
  })
  return { sourceHash: v.sourceHash, sourceLang, targetLang, items }
}

/** `approveAi` va siempre en true aquí: la casilla de la pantalla es la que decide si se llama. `exclude` (ES-494) se suma cuando exista. */
export async function proposeTranslation(sourceLang: DeliveryLang, targetLang: DeliveryLang, opts: { enriched: boolean; exclude?: string[] }, signal?: AbortSignal): Promise<Proposal> {
  const body: Record<string, unknown> = { sourceLang, targetLang, approveAi: true, enriched: opts.enriched }
  if (opts.exclude && opts.exclude.length > 0) body.exclude = opts.exclude
  const response = await timed(`${backend}/api/user/delivery/translation`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenOf()}` }, body: JSON.stringify(body),
  }, signal, 90000)
  if (!response.ok) {
    let data: { code?: unknown; retryable?: unknown; scope?: unknown; resetsAt?: unknown } | null = null
    try { data = await response.json() } catch { /* sin cuerpo */ }
    const text = (v: unknown) => (typeof v === 'string' ? v : '')
    throw new SpaceError(response.status, text(data?.code), data?.retryable === true, text(data?.scope), text(data?.resetsAt))
  }
  return parseProposal(await response.json().catch(() => null), sourceLang, targetLang)
}

export type TranslationFailure = 'limit' | 'unavailable' | 'rate' | 'failed' | 'tooLong' | 'nothing' | 'stale' | 'empty'
/** Qué estado de la maqueta le toca a cada código del servidor (ES-490). El texto de la persona nunca se pierde por un error. */
export function failureOf(status: number, code: string): TranslationFailure {
  if (code === 'ai_budget_exhausted') return 'limit'
  if (code === 'ai_budget_not_configured') return 'unavailable'
  if (code === 'rate_limited' || (status === 429 && !code)) return 'rate'
  if (code === 'translation_too_long') return 'tooLong'
  if (code === 'nothing_to_translate') return 'nothing'
  if (code === 'source_changed') return 'stale'
  if (code === 'nothing_confirmed') return 'empty'
  return 'failed' // provider_unavailable, invalid_model_output, 5xx, red, timeout, y lo que no se reconoce
}

/** Huella local de lo que entró en la traducción: si cambia, la traducción está desactualizada (el 409 del servidor lo confirma). */
export function fingerprint(parts: { enriched: boolean; excluded: string[]; sourceLang: DeliveryLang; targetLang: DeliveryLang }): string {
  return JSON.stringify([parts.enriched, [...parts.excluded].sort(), parts.sourceLang, parts.targetLang])
}

/** Textos que la persona cambió respecto a la propuesta; vacío = se queda el original (contrato de ES-490). */
export function reviewedItems(proposal: Proposal, edits: Record<string, string>): { id: string; text: string }[] {
  return proposal.items.map(i => ({ id: i.id, text: (edits[i.id] ?? i.translation).trim() }))
}
/** Largo máximo que acepta el servidor por ítem: min(1000, ceil(original*2.5)+40). */
export const maxChars = (original: string) => Math.min(1000, Math.ceil(original.length * 2.5) + 40)

/** Mismo reparto que el servidor (resumeTranslation.listChunks): entradas completas, ≤ 600 caracteres por tramo. */
export function listChunks(text: string): string[] {
  const chunks: string[] = []; let cur: string[] = []; let len = 0
  for (const part of text.split(' · ')) { if (cur.length && len + 3 + part.length > 600) { chunks.push(cur.join(' · ')); cur = []; len = 0 } len += (cur.length ? 3 : 0) + part.length; cur.push(part) }
  if (cur.length) chunks.push(cur.join(' · '))
  return chunks
}
// ── Vista previa con el texto traducido (misma regla que el servidor: ids por ORIGEN del bloque; el PDF lo arma el servidor) ──
import type { Block, DeliveryDocument, ProfileParts } from './deliveryApi.ts'
const blockId = (b: Block) => { const s = b.sources[0] as { factId?: number; evidenceId?: number }; return s.factId !== undefined ? `f${s.factId}` : s.evidenceId !== undefined ? `e${s.evidenceId}` : null }
/** Frase fija del perfil (igual que el servidor, ES-491): ninguna IA la escribe. */
export function profileSentence(lang: DeliveryLang, { role, organization, years, skills }: ProfileParts): string {
  const where = organization ? (lang === 'es' ? ` con experiencia en ${organization}` : ` with experience at ${organization}`) : ''
  const when = years ? ` (${years})` : ''
  const backed = skills && skills.length ? (lang === 'es' ? ` Capacidades: ${skills.join(', ')}.` : ` Skills: ${skills.join(', ')}.`) : ''
  return `${role}${where}${when}.${backed}`
}
/** Copia del documento con los textos (id → texto) aplicados. Lo que no esté en el mapa queda en su idioma original. */
export function applyTexts(doc: DeliveryDocument, texts: Map<string, string>): DeliveryDocument {
  const out = structuredClone(doc)
  for (const section of out.sections) for (const block of section.blocks) {
    if (block.kind === 'card') { const ev = block.sources.find((x): x is { evidenceId: number; version: number; origin: 'talk' | 'map' } => 'evidenceId' in x); const ck = ev ? [...texts.keys()].find(k => k.startsWith(`c${ev.evidenceId}_`)) : undefined; const ct = ck ? texts.get(ck) : undefined; if (ct !== undefined) block.text = ct; continue } // ES-537: el texto de la tarjeta se traduce por su cuenta
    const id = blockId(block); if (!id) continue
    const t = texts.get(`${id}t`)
    if (block.kind === 'inline' && (section.key === 'skill' || section.key === 'language')) { block.text = listChunks(block.text).map((chunk, k) => texts.get(`${id}L${k}`) ?? chunk).join(' · '); continue } // ES-555: competencias e idiomas (lo que la persona revisó es suyo)
    if (block.kind === 'inline' && block.fromSummary) { if (t !== undefined) block.text = t; continue } // ES-554: el resumen de la hoja sí se traduce
    if (block.kind === 'entry' && block.lines) block.lines = block.lines.map(line => { const lid = (line.sources[0] as { factId?: number }).factId; const lt = lid === undefined ? undefined : texts.get(`f${lid}t`); return lt === undefined ? line : { ...line, text: lt } }) // ES-554: líneas de la experiencia
    if (t !== undefined) { if (block.kind === 'bullet') block.text = t; else if (block.kind === 'entry' || block.kind === 'story') block.title = t }
    if (block.kind === 'story') block.lines = block.lines.map((line, k) => texts.get(`${id}l${k}`) ?? line)
  }
  const head = out.header.headline; const hs = head?.sources[0] as { factId?: number } | undefined
  if (head && hs) for (const section of out.sections) for (const block of section.blocks) if (block.kind === 'entry' && (block.sources[0] as { factId?: number }).factId === hs.factId) head.text = block.title
  const titles = new Map<number, string>()
  for (const section of out.sections) for (const block of section.blocks) if (block.kind === 'story') titles.set((block.sources[0] as { evidenceId: number }).evidenceId, block.title)
  for (const section of out.sections) for (const block of section.blocks) {
    if (section.key === 'profile' && block.kind === 'inline' && block.generated && block.parts) block.text = profileSentence(out.lang, { ...block.parts, role: out.header.headline ? out.header.headline.text : block.parts.role })
  }
  return out
}
export const textsOf = (proposal: Proposal, edits: Record<string, string>) => new Map(reviewedItems(proposal, edits).filter(i => i.text).map(i => [i.id, i.text]))

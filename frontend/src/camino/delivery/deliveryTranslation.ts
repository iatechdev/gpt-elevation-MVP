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

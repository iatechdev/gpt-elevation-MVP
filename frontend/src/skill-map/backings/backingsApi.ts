// ES-470: cliente de los respaldos del Mapa (ver, quitar, declaración de liderazgo, borrador por confirmar). Todo lo calcula el servidor; aquí solo se lee,
// se valida la forma de la respuesta y se envía lo que la persona decide. Ninguna de estas rutas llama a la IA.
import { request, SpaceError } from '../../space/api.ts'
import { parseSkillMap, type SkillMap } from '../model.ts'

export type Level = 1 | 2 | 3 | 4
export type Backing = {
  evidenceId: number; version: number; source: 'conversation' | 'direct'; date: string | null
  sentence: string; quote: string | null; saysWhatYouDid: boolean; experienceId: number
}
export type BackingsView = { skillKey: string; level: Level | null; ceiling: { max: number; distinct: number }; leadsDeclared: boolean; backings: Backing[] }
export type Proposal = { skillKey: string; label: { es?: string; en?: string }; sentence: string; quote: string | null }
export type Draft = { proposals: Proposal[]; expiresAt: string | null }

const bad = () => new SpaceError(502)
const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const asLevel = (value: unknown): Level | null => (value === 1 || value === 2 || value === 3 || value === 4 ? value : null)
const text = (value: unknown) => typeof value === 'string'

function parseCeiling(value: unknown): { max: number; distinct: number } {
  if (!object(value) || !Number.isSafeInteger(value.max) || !Number.isSafeInteger(value.distinct)) throw bad()
  return { max: Number(value.max), distinct: Number(value.distinct) }
}

export function parseBackings(value: unknown): BackingsView {
  if (!object(value) || !text(value.skillKey) || typeof value.leadsDeclared !== 'boolean' || !Array.isArray(value.backings) || value.backings.length > 200) throw bad()
  const backings = value.backings.map((item): Backing => {
    if (!object(item) || !Number.isSafeInteger(item.evidenceId) || !Number.isSafeInteger(item.version) || !text(item.sentence)
      || (item.source !== 'conversation' && item.source !== 'direct') || typeof item.saysWhatYouDid !== 'boolean'
      || (item.quote !== null && !text(item.quote)) || (item.date !== null && !text(item.date)) || !Number.isSafeInteger(item.experienceId)) throw bad()
    return { evidenceId: Number(item.evidenceId), version: Number(item.version), source: item.source, date: item.date as string | null, sentence: item.sentence, quote: item.quote as string | null, saysWhatYouDid: item.saysWhatYouDid, experienceId: Number(item.experienceId) }
  })
  return { skillKey: value.skillKey, level: asLevel(value.level), ceiling: parseCeiling(value.ceiling), leadsDeclared: value.leadsDeclared, backings }
}

export function parseDraft(value: unknown): Draft {
  if (!object(value) || !Array.isArray(value.proposals) || value.proposals.length > 16 || (value.expiresAt !== null && !text(value.expiresAt))) throw bad()
  const proposals = value.proposals.map((item): Proposal => {
    if (!object(item) || !text(item.skillKey) || !text(item.sentence) || (item.quote !== null && !text(item.quote))) throw bad()
    const label = object(item.label) ? { es: text(item.label.es) ? String(item.label.es) : undefined, en: text(item.label.en) ? String(item.label.en) : undefined } : {}
    return { skillKey: item.skillKey, label, sentence: item.sentence, quote: item.quote as string | null }
  })
  return { proposals, expiresAt: value.expiresAt as string | null }
}

const path = (skillKey: string) => `/api/skill-map/skills/${encodeURIComponent(skillKey)}`
const json = (body: unknown) => JSON.stringify(body)
export const newRequestId = () => crypto.randomUUID().replace(/-/g, '')

export const readSkills = async (token: string): Promise<SkillMap> => { try { return parseSkillMap(await request(token, '/api/skill-map')) } catch (error) { throw error instanceof SpaceError ? error : bad() } }
export const readBackings = async (token: string, skillKey: string) => parseBackings(await request(token, `${path(skillKey)}/backings`))
export const removeBacking = async (token: string, skillKey: string, evidenceId: number) => parseBackings(await request(token, `${path(skillKey)}/backings/${evidenceId}`, { method: 'DELETE' }))
/** «Corregir»: cambia solo la frase del respaldo (la escribe la persona). Un `requestId` por intento: el servidor responde igual al mismo y no vuelve a aplicar uno distinto. */
export const correctBacking = async (token: string, skillKey: string, evidenceId: number, sentence: string, requestId: string) =>
  parseBackings(await request(token, `${path(skillKey)}/backings/${evidenceId}`, { method: 'PATCH', body: json({ sentence, requestId }) }))
export const setLeadership = async (token: string, skillKey: string, declared: boolean) => { await request(token, `${path(skillKey)}/leadership`, { method: 'POST', body: json({ declared, requestId: newRequestId() }) }) }
export const readDraft = async (token: string) => parseDraft(await request(token, '/api/skill-map/backing/draft'))
export const discardDraft = async (token: string) => { await request(token, '/api/skill-map/backing/draft', { method: 'DELETE' }) }

/** Confirma desde el borrador (sin IA). El servidor guarda, recalcula el nivel de cada capacidad y solo entonces consume el borrador (todo idempotente por `requestId`, que se reutiliza al reintentar). */
/** ES-530: `edits` = frase que la persona editó antes de confirmar, por capacidad aceptada (el servidor la valida y limpia como al corregir un respaldo). */
export async function confirmDraft(token: string, accept: readonly string[], requestId: string, edits: Readonly<Record<string, string>> = {}): Promise<void> {
  const sent = Object.fromEntries(accept.filter(key => typeof edits[key] === 'string').map(key => [key, edits[key]]))
  await request(token, '/api/skill-map/backing/confirm', { method: 'POST', body: json({ fromDraft: true, accept, requestId, ...(Object.keys(sent).length > 0 ? { edits: sent } : {}) }) })
}

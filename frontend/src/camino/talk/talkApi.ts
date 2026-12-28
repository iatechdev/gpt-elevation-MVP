// ES-469: lectura y acciones de «Hablar». Los mensajes de la persona van por usePersonalChat (modo `guided`); aquí, el estado de la pantalla, la primera pregunta y «Saltar».
import { request, SpaceError, type ChatMessage, type SummaryState } from '../../space/api'
export type { SummaryState }
import type { Fact } from '../understood/understoodLogic'

export type TalkFact = Pick<Fact, 'id' | 'kind' | 'value'>
// ES-540: lo que la persona eligió al empezar. `goalText` es lo que escribió; las etiquetas fijas se traducen en la pantalla. contextKind null = sin elegir.
export const GOAL_KINDS = ['strengths', 'job_search', 'one_experience', 'continue'] as const
export type GoalKind = typeof GOAL_KINDS[number]
export type ContextKind = 'suggested' | 'other' | 'none'
export type TalkPlan = { goalKind: GoalKind | null; goalText: string | null; contextKind: ContextKind | null; contextFactId: number | null }
export type PlanInput = { goal?: { kind: GoalKind | null; text: string | null }; context?: { kind: ContextKind; factId?: number } }
export type PlanResult = { saved: true; plan: TalkPlan } | { saved: false; reply: string }
// ES-526: `answers`/`maxAnswers` alimentan el contador «n de 12»; si faltan (servidor anterior) la pantalla no muestra contador.
export type Talk = { facts: TalkFact[]; messages: ChatMessage[]; ready: boolean; answers: number | null; maxAnswers: number | null; skips: number | null; maxSkips: number | null; focus: { index: number; total: number } | null; skillsConfirmed: number; plan: TalkPlan | null; suggestedFactId: number | null; contextUnavailable: boolean; limited: boolean }
// ES-529/ES-533: saltos dados y tope, «Experiencia k de n» y capacidades confirmadas vienen del servidor (también tras recargar); si faltan, la pantalla no muestra esos elementos.

/** ES-540: lo que el servidor guardó; algo que no encaja se descarta (la persona vuelve a elegir) en vez de romper la pantalla. */
export function parsePlan(value: unknown): TalkPlan | null {
  const p = value as { goalKind?: unknown; goalText?: unknown; contextKind?: unknown; contextFactId?: unknown } | null
  if (!p || typeof p !== 'object') return null
  const goalKind = (GOAL_KINDS as readonly unknown[]).includes(p.goalKind) ? p.goalKind as GoalKind : null
  const contextKind = p.contextKind === 'suggested' || p.contextKind === 'other' || p.contextKind === 'none' ? p.contextKind : null
  return { goalKind, goalText: typeof p.goalText === 'string' && p.goalText ? p.goalText : null, contextKind, contextFactId: Number.isSafeInteger(p.contextFactId) ? p.contextFactId as number : null }
}

/** ES-542: el resumen que el servidor ofrece confirmar o corregir; algo que no encaja se descarta (el mensaje se ve igual, sin acciones). */
function parseMessage(message: ChatMessage): ChatMessage {
  const s = (message as { summary?: unknown }).summary as { messageId?: unknown; status?: unknown; text?: unknown } | undefined
  const { summary: _ignored, ...rest } = message as ChatMessage & { summary?: unknown }; void _ignored
  if (!s || typeof s !== 'object' || !Number.isSafeInteger(s.messageId) || (s.messageId as number) <= 0) return rest
  const status = s.status === 'confirmed' || s.status === 'corrected' ? s.status : null
  return { ...rest, summary: { messageId: s.messageId as number, status, text: typeof s.text === 'string' && s.text ? s.text : null } }
}

export function parseTalk(value: unknown): Talk {
  const body = value as { facts?: unknown; messages?: unknown; ready?: unknown; answers?: unknown; maxAnswers?: unknown; skips?: unknown; maxSkips?: unknown; focus?: unknown; skillsConfirmed?: unknown; limited?: unknown; plan?: unknown; suggestedFactId?: unknown; contextUnavailable?: unknown } | null
  if (!body || !Array.isArray(body.facts) || !Array.isArray(body.messages) || typeof body.ready !== 'boolean') throw new SpaceError(502)
  if (body.messages.some(m => !m || !['user', 'bot'].includes(m.role) || typeof m.text !== 'string')) throw new SpaceError(502)
  if (body.facts.some(f => !f || !Number.isSafeInteger(f.id) || typeof f.kind !== 'string' || !f.value || typeof f.value !== 'object')) throw new SpaceError(502)
  const count = (n: unknown) => (Number.isSafeInteger(n) && (n as number) >= 0 ? (n as number) : null)
  const f = body.focus as { index?: unknown; total?: unknown } | null | undefined
  const focus = f && Number.isSafeInteger(f.index) && Number.isSafeInteger(f.total) && (f.total as number) >= 2 && (f.index as number) >= 1 && (f.index as number) <= (f.total as number) ? { index: f.index as number, total: f.total as number } : null
  const plan = parsePlan(body.plan)
  return { contextUnavailable: body.contextUnavailable === true, plan, suggestedFactId: Number.isSafeInteger(body.suggestedFactId) && (body.suggestedFactId as number) > 0 ? (body.suggestedFactId as number) : null, facts: body.facts as TalkFact[], messages: (body.messages as ChatMessage[]).map(parseMessage), ready: body.ready, answers: count(body.answers), maxAnswers: count(body.maxAnswers), skips: count(body.skips), maxSkips: count(body.maxSkips), focus, skillsConfirmed: count(body.skillsConfirmed) ?? 0, limited: body.limited === true }
}

export const readTalk = async (token: string) => parseTalk(await request(token, '/api/user/talk'))

export async function talkAction(token: string, action: 'start' | 'skip', lang: string): Promise<void> {
  await request(token, '/api/chat', { method: 'POST', body: JSON.stringify({ mode: 'guided', action, lang, requestId: crypto.randomUUID() }) })
}

/** ES-540: guarda el objetivo y/o el contexto. Con riesgo en el texto el servidor no guarda nada y devuelve la ayuda (sin IA). */
export async function saveTalkPlan(token: string, input: PlanInput, lang: 'es' | 'en'): Promise<PlanResult> {
  const body = await request(token, '/api/user/talk/plan', { method: 'PUT', body: JSON.stringify({ ...input, lang }) }) as { saved?: unknown; plan?: unknown; reply?: unknown } | null
  if (body && body.saved === true) { const plan = parsePlan(body.plan); if (plan) return { saved: true, plan } }
  if (body && body.saved === false && typeof body.reply === 'string' && body.reply) return { saved: false, reply: body.reply }
  throw new SpaceError(502)
}

/** ES-542: confirmar o corregir el resumen de un mensaje de la IA. Con riesgo en el texto el servidor no guarda nada y devuelve la ayuda (sin IA). */
export type SummaryResult = { saved: true; status: 'confirmed' | 'corrected'; text: string | null } | { saved: false; reply: string }
export async function saveTalkSummary(token: string, messageId: number, input: { status: 'confirmed' } | { status: 'corrected'; text: string }, lang: 'es' | 'en'): Promise<SummaryResult> {
  const body = await request(token, `/api/user/talk/summary/${messageId}`, { method: 'PUT', body: JSON.stringify({ ...input, lang }) }) as { saved?: unknown; status?: unknown; text?: unknown; reply?: unknown } | null
  if (body && body.saved === true && (body.status === 'confirmed' || body.status === 'corrected')) return { saved: true, status: body.status, text: typeof body.text === 'string' ? body.text : null }
  if (body && body.saved === false && typeof body.reply === 'string' && body.reply) return { saved: false, reply: body.reply }
  throw new SpaceError(502)
}

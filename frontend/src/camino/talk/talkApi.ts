// ES-469: lectura y acciones de «Hablar». Los mensajes de la persona van por usePersonalChat (modo `guided`); aquí, el estado de la pantalla, la primera pregunta y «Saltar».
import { request, SpaceError, type ChatMessage } from '../../space/api'
import type { Fact } from '../understood/understoodLogic'

export type TalkFact = Pick<Fact, 'id' | 'kind' | 'value'>
// ES-526: `answers`/`maxAnswers` alimentan el contador «n de 12»; si faltan (servidor anterior) la pantalla no muestra contador.
export type Talk = { facts: TalkFact[]; messages: ChatMessage[]; ready: boolean; answers: number | null; maxAnswers: number | null; skips: number | null; maxSkips: number | null; focus: { index: number; total: number } | null; skillsConfirmed: number; limited: boolean }
// ES-529/ES-533: saltos dados y tope, «Experiencia k de n» y capacidades confirmadas vienen del servidor (también tras recargar); si faltan, la pantalla no muestra esos elementos.

export function parseTalk(value: unknown): Talk {
  const body = value as { facts?: unknown; messages?: unknown; ready?: unknown; answers?: unknown; maxAnswers?: unknown; skips?: unknown; maxSkips?: unknown; focus?: unknown; skillsConfirmed?: unknown; limited?: unknown } | null
  if (!body || !Array.isArray(body.facts) || !Array.isArray(body.messages) || typeof body.ready !== 'boolean') throw new SpaceError(502)
  if (body.messages.some(m => !m || !['user', 'bot'].includes(m.role) || typeof m.text !== 'string')) throw new SpaceError(502)
  if (body.facts.some(f => !f || !Number.isSafeInteger(f.id) || typeof f.kind !== 'string' || !f.value || typeof f.value !== 'object')) throw new SpaceError(502)
  const count = (n: unknown) => (Number.isSafeInteger(n) && (n as number) >= 0 ? (n as number) : null)
  const f = body.focus as { index?: unknown; total?: unknown } | null | undefined
  const focus = f && Number.isSafeInteger(f.index) && Number.isSafeInteger(f.total) && (f.total as number) >= 2 && (f.index as number) >= 1 && (f.index as number) <= (f.total as number) ? { index: f.index as number, total: f.total as number } : null
  return { facts: body.facts as TalkFact[], messages: body.messages as ChatMessage[], ready: body.ready, answers: count(body.answers), maxAnswers: count(body.maxAnswers), skips: count(body.skips), maxSkips: count(body.maxSkips), focus, skillsConfirmed: count(body.skillsConfirmed) ?? 0, limited: body.limited === true }
}

export const readTalk = async (token: string) => parseTalk(await request(token, '/api/user/talk'))

export async function talkAction(token: string, action: 'start' | 'skip', lang: string): Promise<void> {
  await request(token, '/api/chat', { method: 'POST', body: JSON.stringify({ mode: 'guided', action, lang, requestId: crypto.randomUUID() }) })
}

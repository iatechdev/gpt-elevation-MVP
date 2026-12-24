// ES-509: pide al servidor los respaldos propuestos desde «Hablar» (`POST /api/skill-map/backing/proposals`). El servidor guarda el borrador (7 días) y exige el permiso
// `insights_chat`; aquí solo se manda el idioma (nunca un id de persona) y se valida la forma de la respuesta. Nada de esto se confirma: eso es «Confirmar respaldos».
import { readResetsAt } from '../limitReset.ts'
export type ArmarFailure = 'expired' | 'consent' | 'budget' | 'no_talk' | 'unavailable' | 'provider' | 'invalid_output' | 'uncertain' | 'network' | 'error'
export class ArmarError extends Error {
  readonly kind: ArmarFailure
  readonly resetsAt: string | null
  constructor(kind: ArmarFailure, resetsAt: string | null = null) { super(kind); this.kind = kind; this.resetsAt = resetsAt }
}
export const PROPOSE_TIMEOUT_MS = 60000

const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

export function failureOf(status: number, code: string): ArmarFailure {
  if (status === 401) return 'expired'
  if (status === 403 && (code === 'source_consent_required' || code === 'source_consent_revoked' || code === 'consent_required')) return 'consent'
  if (status === 429) return 'budget'
  if (status === 422 && code === 'no_talk_answers') return 'no_talk'
  if (status === 503) return 'unavailable'
  if (status === 502) return code === 'invalid_model_output' ? 'invalid_output' : 'provider'
  if (status >= 500) return 'uncertain'
  return 'error'
}

/** Devuelve cuántos respaldos quedaron propuestos (0 = la IA no encontró nada). Sin respuesta (corte o 60 s): «network»; el servidor no deja nada a medias, así que reintentar es seguro. */
export async function proposeBackings({ baseUrl, token, locale, signal, fetcher = fetch }: {
  baseUrl: string; token: string; locale: 'es' | 'en'; signal?: AbortSignal; fetcher?: typeof fetch
}): Promise<number> {
  if (!token) throw new ArmarError('expired')
  const timeout = AbortSignal.timeout(PROPOSE_TIMEOUT_MS)
  let response: Response
  try {
    response = await fetcher(`${baseUrl.replace(/\/$/, '')}/api/skill-map/backing/proposals`, {
      method: 'POST', cache: 'no-store', signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ locale }),
    })
  } catch (error) { if (signal?.aborted) throw error; throw new ArmarError('network') }
  const value: unknown = await response.json().catch(() => null)
  if (!response.ok) throw new ArmarError(failureOf(response.status, object(value) && typeof value.code === 'string' ? value.code : ''), response.status === 429 ? readResetsAt(value) : null)
  if (!object(value) || !Array.isArray(value.proposals)) throw new ArmarError('error')
  return value.proposals.length
}

export type Next = 'confirm' | 'map' | 'consent' | 'propose'
/** Qué hacer al abrir la pantalla: con borrador vigente, a confirmar (sin gastar IA); con nivel ya calculado, al mapa; sin permiso, pedirlo; si no, proponer. */
export function nextStep(input: { draftCount: number; hasLevel: boolean; consent: boolean }): Next {
  if (input.draftCount > 0) return 'confirm'
  if (input.hasLevel) return 'map'
  return input.consent ? 'propose' : 'consent'
}

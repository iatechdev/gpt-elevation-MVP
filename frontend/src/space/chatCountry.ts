// ES-457 (QA-E2E-A1): el chat envía el país de la persona con el mismo origen que «Hoy»: el país de residencia del punto de partida (GET /api/user/context).
// Sin país, o si la consulta falla o tarda, no se envía ninguno: el servidor responde con el aviso genérico, sin número. Nunca se supone un país ni se infiere del idioma.
import { contextRequest } from '../context/participantContext.ts'
import { countryFor } from '../checkin/contactEntries.ts'

export const COUNTRY_WAIT_MS = 4000
type Fetcher = (token: string, signal: AbortSignal) => Promise<{ context?: { residenceCountry?: string | null } | null }>

/** Pide el país de residencia una sola vez por sesión; un fallo NO se recuerda (el siguiente envío lo intenta de nuevo). */
export function createCountryResolver(fetcher: Fetcher = (token, signal) => contextRequest(undefined, token, signal), waitMs = COUNTRY_WAIT_MS) {
  let done = false; let value: string | null = null; let inflight: Promise<string | null> | null = null
  const resolve = (token: string): Promise<string | null> => {
    if (done) return Promise.resolve(value)
    if (inflight) return inflight
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), waitMs)
    inflight = fetcher(token, controller.signal)
      .then(snapshot => { value = countryFor(snapshot?.context?.residenceCountry); done = true; return value })
      .catch(() => null)
      .finally(() => { clearTimeout(timer); inflight = null })
    return inflight
  }
  return { resolve }
}

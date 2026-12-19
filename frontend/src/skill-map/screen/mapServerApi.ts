// ES-497: lecturas del servidor de respaldos del Mapa (contrato ES-470, comentario 13322; PR 541). Solo lectura, sin IA. Un fallo aquí nunca rompe la pantalla: no se muestra el dato y no se inventa.
export type BackingsInfo = { distinct: number; leadsDeclared: boolean }
export type LoadBackings = (skillKey: string) => Promise<BackingsInfo | null>

const object = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

/** GET /api/skill-map/backing/draft → cuántos respaldos esperan confirmación. null si la forma no es la del contrato. */
export function parseDraftCount(value: unknown): number | null {
  if (!object(value) || !Array.isArray(value.proposals)) return null
  return value.proposals.length
}
/** GET /api/skill-map/skills/:skillKey/backings → respaldos distintos y si la persona declaró que lidera o enseña. */
export function parseBackings(value: unknown): BackingsInfo | null {
  if (!object(value) || !object(value.ceiling) || !count(value.ceiling.distinct) || typeof value.leadsDeclared !== 'boolean') return null
  return { distinct: value.ceiling.distinct, leadsDeclared: value.leadsDeclared }
}
/** «Falta declarar»: con 3 o más experiencias distintas el tope es 3 hasta que la persona dice que lidera o enseña (no se infiere). */
export const needsLeadFrom = (info: BackingsInfo) => info.distinct >= 3 && !info.leadsDeclared

async function get(path: string, { baseUrl, token, signal, fetcher = fetch }: { baseUrl: string; token: string; signal?: AbortSignal; fetcher?: typeof fetch }): Promise<unknown> {
  if (!token) return null
  const response = await fetcher(`${baseUrl.replace(/\/$/, '')}/api/skill-map${path}`, { method: 'GET', headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, cache: 'no-store', signal })
  if (!response.ok || response.headers.get('content-type')?.includes('text/html')) return null
  return response.json().catch(() => null)
}
type Opts = Parameters<typeof get>[1]
export const readDraftCount = async (opts: Opts) => parseDraftCount(await get('/backing/draft', opts))
export const readBackings = async (skillKey: string, opts: Opts) => parseBackings(await get(`/skills/${encodeURIComponent(skillKey)}/backings`, opts))

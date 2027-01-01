// ES-467: lectura del estado del camino. El estado lo calcula el servidor; aquí solo se comprueba la forma de la respuesta.
export type StepKey = 'resume' | 'talk' | 'map' | 'direction' | 'delivery'
export type ServerStepState = 'done' | 'now' | 'review' | 'pending' | 'blocked' // ES-558: «review» = requiere revisión (su dependencia cambió)
export type StepReason = null | 'nothing_confirmed' | 'for_review' | 'waits_for_resume' | 'waits_for_talk' | 'waits_for_map' | 'waits_for_direction'
export type CaminoStep = { key: StepKey; state: ServerStepState; reason: StepReason }
export type Camino = { steps: CaminoStep[]; next: StepKey | null }

export const STEP_KEYS: readonly StepKey[] = ['resume', 'talk', 'map', 'direction', 'delivery']
export const STEP_ROUTES: Record<StepKey, string> = { resume: '/app/context/resumes', talk: '/app/talk', map: '/app/skill-map', direction: '/app/skill-map/direccion', delivery: '/app/delivery' }
/** ES-509: arma los respaldos con lo hablado (pide el permiso, llama a la IA y lleva a confirmar). */
export const MAP_BUILD_ROUTE = '/app/skill-map/armar'
/** ES-509: dónde se retira el permiso de leer lo respondido en «Hablar». Ruta única: hoy El Puente; la pantalla v7 de permisos de IA la cambiará aquí, sin tocar textos. */
export const AI_PERMISSIONS_ROUTE = '/app/permisos'
/** ES-496: adonde lleva el paso 3 mientras faltan respaldos por confirmar (la pantalla la registra el PR de respaldos). */
export const MAP_CONFIRM_ROUTE = '/app/skill-map/confirmar'
/** ES-468: adonde lleva el paso 1 cuando ya hay hoja pero ningún dato confirmado. */
export const REVIEW_ROUTE = '/app/context/resumes/review'
const STATES: readonly string[] = ['done', 'now', 'review', 'pending', 'blocked']
const REASONS: readonly unknown[] = [null, 'nothing_confirmed', 'for_review', 'waits_for_resume', 'waits_for_talk', 'waits_for_map', 'waits_for_direction']

/** Devuelve el camino o null si la respuesta no tiene la forma esperada (se trata como error: nunca se inventa un paso). */
export function parseCamino(value: unknown): Camino | null {
  const body = value as { steps?: unknown; next?: unknown } | null
  if (!body || !Array.isArray(body.steps) || body.steps.length !== STEP_KEYS.length) return null
  const steps: CaminoStep[] = []
  for (const [index, raw] of body.steps.entries()) {
    const step = raw as { key?: unknown; state?: unknown; reason?: unknown } | null
    if (!step || step.key !== STEP_KEYS[index] || !STATES.includes(step.state as string) || !REASONS.includes(step.reason)) return null
    steps.push({ key: step.key as StepKey, state: step.state as ServerStepState, reason: step.reason as StepReason })
  }
  if (body.next !== null && !STEP_KEYS.includes(body.next as StepKey)) return null
  return { steps, next: body.next as StepKey | null }
}

// `import.meta.env` no existe fuera de Vite (pruebas en Node): se lee con tolerancia.
const env = (import.meta as unknown as { env?: Record<string, string | boolean | undefined> }).env ?? {}
const backend = (env.VITE_BACKEND_URL as string | undefined) ?? (env.DEV ? 'http://localhost:8080' : '')

export async function readCamino(signal: AbortSignal): Promise<Camino> {
  let token = ''
  try { token = localStorage.getItem('elevation_token') ?? '' } catch { /* almacenamiento bloqueado */ }
  // Se aborta al salir de la pantalla o a los 15 s (sin AbortSignal.any: Safari 16 no lo tiene).
  const controller = new AbortController()
  const abort = () => controller.abort()
  signal.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, 15000)
  let response: Response
  try {
    response = await fetch(`${backend}/api/user/camino`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: controller.signal })
  } finally { clearTimeout(timer); signal.removeEventListener('abort', abort) }
  if (!response.ok) throw new Error(`camino_${response.status}`)
  const camino = parseCamino(await response.json())
  if (!camino) throw new Error('camino_shape')
  return camino
}

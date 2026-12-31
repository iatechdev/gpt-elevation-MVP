// ES-556 · A dónde lleva «Siguiente paso» tras guardar el contexto. Puro: decide con lo que ya leyó el servidor, nunca abre el mapa a ciegas.
//  - Hay datos de la hoja por revisar (sugeridos o marcados «para revisión») → «Lo que entendimos».
//  - Si los datos se leyeron bien, no hay nada que revisar y el camino dice que sigue el mapa → el mapa.
//  - En cualquier otro caso (o si no se pudo leer) → «Mi camino», que siempre ofrece el paso que sigue: nunca un callejón.
import { REVIEW_ROUTE, STEP_ROUTES, type Camino } from '../camino/caminoApi.ts'

export type NextStep = { kind: 'review' | 'map' | 'path'; to: string }
export const PATH_ROUTE = '/app/camino'

/** `facts` = los datos de la hoja de la persona (null si no se pudieron leer); `camino` = el estado de sus pasos (null si no se pudo leer). */
export function nextStepAfterSave(facts: readonly { status: string; needsReview?: boolean }[] | null, camino: Camino | null): NextStep {
  const toReview = facts !== null && facts.some(fact => fact.status === 'suggested' || fact.needsReview === true)
  const resume = camino?.steps.find(step => step.key === 'resume')
  if (toReview || (facts === null && resume?.state === 'now' && resume.reason === 'nothing_confirmed')) return { kind: 'review', to: REVIEW_ROUTE }
  if (facts !== null && camino !== null && camino.next === 'map') return { kind: 'map', to: STEP_ROUTES.map }
  return { kind: 'path', to: PATH_ROUTE }
}

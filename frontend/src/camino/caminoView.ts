// ES-467: del estado del servidor a lo que se dibuja. Puro, para probarlo en `npm test`. No decide nada: solo elige textos.
import type { Camino, CaminoStep, StepKey } from './caminoApi'
import type { CaminoCopy } from './copy'
import type { StepState, TrackerStep } from './components'

export const UI_STATE: Record<CaminoStep['state'], StepState> = { done: 'done', now: 'now', review: 'review', pending: 'next', blocked: 'locked' }

export const stepName = (c: CaminoCopy, key: StepKey) => ({ resume: c.pathResume, talk: c.pathTalk, map: c.pathMap, direction: c.pathDirection, delivery: c.pathDelivery })[key]

export function trackerSteps(c: CaminoCopy, camino: Camino): TrackerStep[] {
  return camino.steps.map(step => ({ key: step.key, label: stepName(c, step.key), state: UI_STATE[step.state] }))
}

export function stepBody(c: CaminoCopy, step: CaminoStep): string {
  if (step.state === 'done') return { resume: c.doneResume, talk: c.doneTalk, map: c.doneMap, direction: c.doneDirection, delivery: c.doneDelivery }[step.key]
  if (step.state === 'review') return step.key === 'delivery' ? c.reviewDeliveryBody : c.reviewDirectionBody // ES-552 / ES-558
  if (step.reason === 'nothing_confirmed') return step.state === 'blocked' ? c.blockedNothing : c.nowNothing
  if (step.state === 'now') return { resume: c.aboutResume, talk: c.aboutTalk, map: c.aboutMap, direction: c.aboutDirection, delivery: c.aboutDelivery }[step.key]
  return { waits_for_resume: c.waitsResume, waits_for_talk: c.waitsTalk, waits_for_map: c.waitsMap, waits_for_direction: c.waitsDirection }[(step.reason === null || step.reason === 'for_review' ? 'waits_for_resume' : step.reason) as 'waits_for_resume']
}

/** ES-506: primer nombre de quien tiene la sesión (dato real del inicio de sesión); vacío si no hay. */
export const firstName = (): string => { try { return (localStorage.getItem('elevation_name') ?? '').trim().split(/\s+/)[0] ?? '' } catch { return '' } }

export type CaminoVariant = 'first' | 'ongoing' | 'blocked' | 'finished'

export function variantOf(camino: Camino): CaminoVariant {
  if (camino.next === null) return 'finished'
  if (camino.steps.some(step => step.state === 'blocked')) return 'blocked'
  return camino.steps.some(step => step.state === 'done') ? 'ongoing' : 'first'
}

/** `em` = tramo del título que se dibuja en cursiva (igual que la maqueta). */
export function heading(c: CaminoCopy, camino: Camino, name?: string): { title: string; lede: string; em?: string } {
  const variant = variantOf(camino)
  const hello = name ? `${c.greeting.replace('{name}', name)} ` : '' // ES-506: «Hola, Ana.» solo con nombre real; sin nombre, el título de siempre
  if (variant === 'finished') return { title: c.finishedTitle, lede: c.finishedLede }
  if (variant === 'blocked') return { title: c.blockedTitle, lede: c.blockedLede }
  if (variant === 'first') return { title: `${hello}${c.firstTitle}`, em: c.firstEm, lede: c.firstLede }
  if (camino.next === 'map') return { title: c.ongoingMapTitle, em: c.ongoingMapEm, lede: c.ledeMap }
  if (camino.next === 'direction') return { title: c.directionTitle, em: c.directionEm, lede: c.ledeDirection }
  if (camino.next === 'delivery') return { title: c.lastStepTitle, em: c.lastStepEm, lede: c.ledeDelivery }
  return { title: `${hello}${c.ongoingTitle}`, lede: { resume: c.ledeResume, talk: c.ledeTalk, map: c.ledeMap, direction: c.ledeDirection, delivery: c.ledeDelivery }[camino.next!] }
}

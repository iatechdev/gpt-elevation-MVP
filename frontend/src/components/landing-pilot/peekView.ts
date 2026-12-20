// ES-508: estado de la demo de «Mi camino» y su anuncio por texto. Funciones puras (se prueban sin navegador).
import type { PilotCopy } from './pilotCopy'

export type PeekStatus = 'done' | 'now' | 'pending'
export const peekStatus = (index: number, step: number): PeekStatus => (index < step ? 'done' : index === step ? 'now' : 'pending')

/** Texto del <p role="status">: vacío al inicio; «Listo el paso N. Ahora: X.»; al terminar, el cierre del ejemplo. */
export function peekAnnouncement(c: PilotCopy, step: number): string {
  if (step <= 0) return ''
  if (step >= c.peek.length) return c.peekEnd
  return c.peekStep.replace('{n}', String(step)).replace('{name}', c.peek[step].title)
}

// ES-470: de la respuesta del servidor a lo que dicen las pantallas de respaldos. Puro y probable en `npm test`: no calcula niveles ni techos, solo los lee (la regla es del servidor, ES-160).
import { fill, type BackingsCopy } from './backingsCopy.ts'
import type { BackingsView, Level, Proposal } from './backingsApi.ts'

export const MAP_ROUTE = '/app/skill-map'
export const TALK_ROUTE = '/app/talk'
export const PERMISSIONS_ROUTE = '/app/skill-map/avanzado'

export const levelText = (c: BackingsCopy, level: Level | null) => (level === null ? c.noEvidence : fill(c.levelOf, { n: level }))
export const backingsText = (c: BackingsCopy, count: number) => (count === 1 ? c.backing1 : fill(c.backingN, { n: count }))

/** Frase de qué significa el nivel de hoy, según el techo que calculó el servidor. */
export function ledeFor(c: BackingsCopy, view: BackingsView): string {
  const { max, distinct } = view.ceiling
  if (view.backings.length === 0) return c.noneBody
  if (max >= 4) return fill(c.ledeL4, { n: distinct })
  if (max === 3) return fill(distinct >= 3 && !view.leadsDeclared ? c.ledeL3NeedsLead : c.ledeL3, { n: distinct })
  if (max === 2) return c.ledeL2
  return c.ledeL1
}

/** La declaración de liderazgo solo se ofrece cuando ya podría cambiar el nivel (3 respaldos distintos) o cuando ya está dicha (para poder quitarla). */
export const showLeadership = (view: BackingsView) => view.ceiling.distinct >= 3 || view.leadsDeclared
export const showNeedLevel4 = (view: BackingsView) => view.backings.length > 0 && view.ceiling.max < 4 && !showLeadership(view)

export const skillName = (labels: { es?: string; en?: string } | undefined, lang: 'es' | 'en') => (labels ? labels[lang] ?? labels.es ?? labels.en ?? '' : '')

export function dateText(iso: string | null, lang: 'es' | 'en'): string {
  if (!iso) return ''
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

/** Nombre de cada propuesta del borrador en el idioma activo; sin etiqueta, el nombre del catálogo del mapa y, si tampoco está, no se inventa uno. */
export const proposalName = (proposal: Proposal, catalog: Map<string, { es?: string; en?: string }>, lang: 'es' | 'en') =>
  skillName(proposal.label, lang) || skillName(catalog.get(proposal.skillKey), lang)

export const confirmLabel = (c: BackingsCopy, count: number) => (count === 1 ? c.confirmN1 : fill(c.confirmNMany, { n: count }))

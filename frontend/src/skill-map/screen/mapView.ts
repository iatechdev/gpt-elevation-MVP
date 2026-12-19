// ES-495: del mapa del servidor a lo que dibuja la pantalla «Tu mapa». Puro (se prueba en `npm test`); no calcula niveles: solo los lee.
import { radarItems, MAX_LABELS } from '../radar'
import type { SkillMap } from '../model'
import { fill, type MapCopy } from './mapCopy'

export type Level = 1 | 2 | 3 | 4
export type MapRow = { key: string; n: number; name: string; level: Level | null; backings: number; needsLead: boolean; distinct: number | null }
/** Datos que no vienen de GET /api/skill-map: llegan con el contrato del servidor de respaldos (ES-470, otro desarrollador). Todo es opcional: sin él, la pantalla no inventa nada. */
export type MapExtras = { pendingBackings?: number; perSkill?: Record<string, { backings?: number; needsLead?: boolean; distinct?: number }> }

const label = (labels: { es?: string; en?: string }, lang: 'es' | 'en') => labels[lang] ?? labels.es ?? labels.en ?? ''
const asLevel = (value: number | null): Level | null => (value === 1 || value === 2 || value === 3 || value === 4 ? value : null)

/** Una fila por capacidad del catálogo, en el orden del catálogo (el mismo número en el dibujo, la lista y el detalle). El nivel es el de la autoevaluación vigente (regla única de ES-160). */
export function mapRows(map: SkillMap, lang: 'es' | 'en', extras: MapExtras = {}): MapRow[] {
  return radarItems(map.skills).map(item => {
    const extra = extras.perSkill?.[item.skill.skillKey]
    const level = asLevel(item.level)
    return { key: item.skill.skillKey, n: item.index + 1, name: label(item.skill.labels, lang), level, backings: level === null ? 0 : extra?.backings ?? item.skill.backingCount ?? item.evidence, needsLead: level === 3 && extra?.needsLead === true, distinct: extra?.distinct ?? null }
  })
}

export const withLevel = (rows: readonly MapRow[]) => rows.filter(row => row.level !== null)
export const withoutLevel = (rows: readonly MapRow[]) => rows.filter(row => row.level === null)
/** Con más capacidades que esto los nombres no caben alrededor del dibujo: solo números y la lista los lleva. */
export const showNames = (rows: readonly MapRow[]) => rows.length <= MAX_LABELS

export const levelText = (c: MapCopy, level: Level | null) => (level === null ? c.noEvidence : fill(c.levelOf, { n: level }))
export const backingsText = (c: MapCopy, count: number) => (count === 1 ? c.backing1 : fill(c.backingN, { n: count }))
export const rowAria = (c: MapCopy, row: MapRow) => `${row.name}: ${levelText(c, row.level)}`

/** Frase de qué significa el nivel de esta capacidad. */
export function levelMeaning(c: MapCopy, row: MapRow): string {
  if (row.level === null) return c.noneDetail
  if (row.level === 3 && row.needsLead) return fill(c.lv3NeedsLead, { n: row.distinct ?? row.backings })
  return ({ 1: c.lv1, 2: c.lv2, 3: c.lv3, 4: c.lv4 } as const)[row.level]
}
export const noneCountText = (c: MapCopy, count: number) => (count === 1 ? c.noneCount1 : fill(c.noneCountN, { n: count }))
export const pendingText = (c: MapCopy, count: number) => (count === 1 ? c.pendingTitle1 : fill(c.pendingTitleN, { n: count }))

// ES-530: 1–2 páginas por defecto.
/** ES-530: de las claves de logro `e{id}`, las que quedan fuera por defecto: todas salvo las `max` más recientes (id mayor = creada después). */
export const DEFAULT_ACHIEVEMENTS = 6
export function defaultAchievementExclusions(keys: string[], max = DEFAULT_ACHIEVEMENTS): string[] {
  const byRecent = [...keys].sort((a, b) => Number(b.slice(1)) - Number(a.slice(1)))
  return byRecent.slice(max)
}

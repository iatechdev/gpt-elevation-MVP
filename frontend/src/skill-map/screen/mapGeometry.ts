// ES-495: geometría pura del dibujo del mapa (radar y relieve). Sin React: se prueba en `npm test`.
// Medidas de la maqueta aprobada (ES-470, pestaña A): radar en un lienzo de 450 × 402 con centro (225, 201) y anillos 1–4 hasta 165; relieve en 100 × 100.
export const RADAR = { w: 450, h: 402, cx: 225, cy: 201, r: 165, levels: 4 } as const
export type Pt = { x: number; y: number }
const f = (n: number) => n.toFixed(1)

export const axisAngle = (index: number, total: number) => -Math.PI / 2 + (2 * Math.PI * index) / Math.max(total, 1)

/** Punto del radar de un eje a un nivel (0 = centro, 4 = anillo exterior). */
export function radarPoint(index: number, total: number, level: number): Pt {
  const angle = axisAngle(index, total), radius = (RADAR.r * level) / RADAR.levels
  return { x: RADAR.cx + radius * Math.cos(angle), y: RADAR.cy + radius * Math.sin(angle) }
}

/** Anillos (1 a 4): un polígono por nivel, como cadena `points` de SVG. */
export function radarRing(total: number, level: number): string {
  return Array.from({ length: total }, (_, i) => { const p = radarPoint(i, total, level); return `${f(p.x)},${f(p.y)}` }).join(' ')
}

/** Posición del marcador de un eje, en % del lienzo, y de qué lado va su nombre. Los marcadores van sobre el anillo exterior: un eje sin nivel no se dibuja como cero. */
export function radarMarker(index: number, total: number): { left: number; top: number; h: 'l' | 'r' | 'c'; v: 't' | 'b' } {
  const tip = radarPoint(index, total, RADAR.levels), dx = tip.x - RADAR.cx
  return {
    left: Math.round((tip.x / RADAR.w) * 1000) / 10, top: Math.round((tip.y / RADAR.h) * 1000) / 10,
    h: Math.abs(dx) < 8 ? 'c' : dx > 0 ? 'r' : 'l', v: tip.y < RADAR.cy ? 't' : 'b',
  }
}

/** Trazo del radar: une, en orden, las capacidades CON nivel de dos en dos consecutivas. Las que no tienen nivel no tienen punto (no son cero). */
export function radarPath(levels: readonly (number | null)[]): { path: string; dots: Pt[] } {
  const total = levels.length
  const dots: Pt[] = []
  levels.forEach((level, i) => { if (level !== null) dots.push(radarPoint(i, total, level)) })
  const path = dots.slice(1).map((p, i) => `M${f(dots[i].x)} ${f(dots[i].y)}L${f(p.x)} ${f(p.y)}`).join('')
  return { path, dots }
}

/** Relieve: x de cada capacidad (7 % a 93 %) y altura (nivel 1 abajo, 4 arriba). Sin nivel = suelo, sin marca de altura. */
export const RELIEF = { left: 7, right: 93, ground: 86, step: 17 } as const
export const reliefX = (index: number, total: number) => (total <= 1 ? 50 : RELIEF.left + (index * (RELIEF.right - RELIEF.left)) / (total - 1))
export const reliefY = (level: number | null) => (level === null ? RELIEF.ground : RELIEF.ground - RELIEF.step * level)
export const reliefLine = (level: number) => reliefY(level)

/** Curva suave que pasa por todas las capacidades (tangente horizontal en cada cima o valle) y cierra por abajo. */
export function reliefPath(levels: readonly (number | null)[]): string {
  const total = levels.length
  if (total === 0) return ''
  const pts = levels.map((level, i) => ({ x: reliefX(i, total), y: reliefY(level) }))
  const edge = (y: number) => y + (RELIEF.ground - y) * 0.4
  const all = [{ x: 0, y: edge(pts[0].y) }, ...pts, { x: 100, y: edge(pts[pts.length - 1].y) }]
  const slope = (a: Pt, b: Pt) => (b.y - a.y) / (b.x - a.x)
  const tangent = all.map((p, i) => {
    if (i === 0 || i === all.length - 1) return 0
    const s0 = slope(all[i - 1], p), s1 = slope(p, all[i + 1])
    return s0 * s1 <= 0 ? 0 : (2 * s0 * s1) / (s0 + s1)
  })
  let d = `M0 100 L${f(all[0].x)} ${f(all[0].y)}`
  for (let i = 0; i < all.length - 1; i++) {
    const a = all[i], b = all[i + 1], dx = (b.x - a.x) / 3
    d += ` C${f(a.x + dx)} ${f(a.y + tangent[i] * dx)} ${f(b.x - dx)} ${f(b.y - tangent[i + 1] * dx)} ${f(b.x)} ${f(b.y)}`
  }
  return `${d} L100 100Z`
}

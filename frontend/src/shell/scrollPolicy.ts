// ES-448: qué hacer con el desplazamiento y el foco al navegar dentro de la aplicación. Sin React: se prueba sola.
export const PUBLIC_PATHS = ['/', '/login', '/forgot-password', '/reset-password', '/accept-invitation', '/profesionales', '/manifiesto', '/privacidad', '/terminos']

export type Step = { type: 'POP' | 'PUSH' | 'REPLACE'; from: string; to: string; hash: string }

/** «Atrás» y «adelante» no se tocan: el navegador conserva la posición (React 19 pinta la página dentro del mismo popstate).
 *  Con ancla en la misma página manda el ancla. Hacia otra página pública se empieza arriba (si trae ancla, useScrollToHash salta después). */
export function scrollStep({ type, from, to, hash }: Step): { top: boolean; focus: boolean } {
  const path = to.replace(/\/+$/, '') || '/'
  const changed = from !== to
  if (type === 'POP' || !PUBLIC_PATHS.includes(path)) return { top: false, focus: false }
  if (changed) return { top: true, focus: !hash }
  return { top: !hash, focus: false } // el enlace a la página en la que ya se está llega como REPLACE
}

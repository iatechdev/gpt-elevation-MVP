// ES-558: «pantalla abierta al día». Vuelve a leer al recuperar el foco o la visibilidad de la pestaña, como mucho una vez cada 5 s (sin parpadeo: quien lo usa no pasa a «cargando»).
import { useEffect, useRef } from 'react'

export const REFRESH_MIN_MS = 5000

/** Puro: ¿toca volver a leer? `last` = instante de la última lectura (0 si nunca). */
export const shouldRefresh = (last: number, now: number, min = REFRESH_MIN_MS) => now - last >= min

/** `read` debe ser estable (useCallback). */
export function useRefreshOnFocus(read: () => void): void {
  const last = useRef(0)
  useEffect(() => {
    last.current = Date.now() // la lectura inicial de la pantalla cuenta como la última
    const run = () => { if (document.visibilityState === 'hidden' || !shouldRefresh(last.current, Date.now())) return; last.current = Date.now(); read() }
    document.addEventListener('visibilitychange', run); window.addEventListener('focus', run)
    return () => { document.removeEventListener('visibilitychange', run); window.removeEventListener('focus', run) }
  }, [read])
}

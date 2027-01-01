// ES-467: estado del camino para una pantalla. Vuelve a leer al reintentar y cuando cambia `refreshKey` (p. ej. la ruta).
// ES-558: además al recuperar el foco (sin pasar por «cargando»); si esa lectura falla, se conserva lo último leído y se reintenta en la próxima.
import { useCallback, useEffect, useRef, useState } from 'react'
import { readCamino, type Camino } from './caminoApi'
import { useRefreshOnFocus } from './useRefreshOnFocus'

export type CaminoRead = { status: 'loading' } | { status: 'error' } | { status: 'ready'; camino: Camino }

export function useCamino(refreshKey: string): [CaminoRead, () => void] {
  const [read, setRead] = useState<CaminoRead>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    readCamino(controller.signal).then(
      camino => { if (!controller.signal.aborted) setRead({ status: 'ready', camino }) },
      () => { if (!controller.signal.aborted) setRead({ status: 'error' }) },
    )
    return () => controller.abort()
  }, [refreshKey, attempt])
  const live = useRef<AbortController | null>(null)
  useEffect(() => () => live.current?.abort(), [])
  const silent = useCallback(() => {
    live.current?.abort(); const controller = new AbortController(); live.current = controller
    readCamino(controller.signal).then(camino => { if (!controller.signal.aborted) setRead({ status: 'ready', camino }) }, () => undefined)
  }, [])
  useRefreshOnFocus(silent)
  const retry = useCallback(() => { setRead({ status: 'loading' }); setAttempt(value => value + 1) }, [])
  return [read, retry]
}

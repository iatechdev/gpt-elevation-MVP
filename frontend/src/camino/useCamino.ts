// ES-467: estado del camino para una pantalla. Vuelve a leer al reintentar y cuando cambia `refreshKey` (p. ej. la ruta).
import { useCallback, useEffect, useState } from 'react'
import { readCamino, type Camino } from './caminoApi'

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
  const retry = useCallback(() => { setRead({ status: 'loading' }); setAttempt(value => value + 1) }, [])
  return [read, retry]
}

// ES-503: respaldos por confirmar (borrador de 7 días) para el paso 3 de «Mi camino». Solo lectura, sin IA; si falla, null y la pantalla no muestra nada.
import { useEffect, useState } from 'react'
import { readDraftCount } from '../skill-map/screen/mapServerApi'

const backend = import.meta.env.VITE_BACKEND_URL ?? (import.meta.env.DEV ? 'http://localhost:8080' : '')
const readToken = () => { try { return localStorage.getItem('elevation_token') ?? '' } catch { return '' } }

export function useDraftCount(enabled: boolean, refreshKey: string): number | null {
  const [count, setCount] = useState<number | null>(null)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    readDraftCount({ baseUrl: backend, token: readToken(), signal: controller.signal }).then(n => { if (!controller.signal.aborted) setCount(n) }, () => { if (!controller.signal.aborted) setCount(null) })
    return () => controller.abort()
  }, [enabled, refreshKey])
  return enabled ? count : null
}

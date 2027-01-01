// ES-513: contexto y utilidades de la dirección dentro de Entrega (los componentes viven en direction.tsx).
import { createContext, useContext } from 'react'

export type DirectionInfo = { status: 'loading' | 'ready' | 'unknown'; decided: boolean; chosen: { id: string; title: string } | null; stale?: boolean } // stale (ES-539): la elegida se hizo con respuestas o mapa que ya cambiaron
export const DirectionContext = createContext<{ info: DirectionInfo; skip: () => Promise<boolean>; confirm: () => Promise<boolean>; retry: () => void; refresh: () => void } | null>(null)

/** Frase base del perfil con la dirección elegida. Texto fijo, sin IA; la persona la edita. */
export const focusSentence = (lang: 'es' | 'en', title: string) => `${lang === 'es' ? 'Orientación profesional hacia' : 'Professional focus toward'}: ${title.replace(/[.\s]+$/, '')}.`

/** ES-558: un 409 `direction_for_review` de Entrega (vista previa, descarga o traducción) significa que la dirección cambió con la pantalla abierta. */
export const isDirectionReviewError = (error: unknown): boolean => { const e = error as { status?: unknown; code?: unknown } | null; return !!e && e.status === 409 && e.code === 'direction_for_review' }

export function useDirection() {
  const value = useContext(DirectionContext)
  if (!value) throw new Error('useDirection fuera de DirectionProvider')
  return value
}

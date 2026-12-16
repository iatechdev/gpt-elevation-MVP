// ES-467: en qué rutas de /app se dibuja el indicador del camino. «Mi camino» dibuja el suyo. Puro, para probarlo en `npm test`.
import { STEP_ROUTES } from './caminoApi.ts'

export const showCaminoTracker = (pathname: string, role: string | null) =>
  role === 'user' && Object.values(STEP_ROUTES).some(route => pathname === route || pathname.startsWith(`${route}/`))

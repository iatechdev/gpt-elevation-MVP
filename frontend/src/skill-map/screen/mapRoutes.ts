// ES-495: destinos de los enlaces de «Tu mapa». «Ver respaldos» y «Confirmar respaldos» son la pantalla del otro desarrollador (ES-470, servidor y respaldos):
// los nombres están acordados con él (mensaje del 19-dic) y las rutas las registra su PR. Cambiar un nombre es cambiar aquí.
import { MAP_BUILD_ROUTE, STEP_ROUTES } from '../../camino/caminoApi.ts'

export const MAP_ROUTES = {
  backings: (skillKey: string) => `/app/skill-map/respaldos/${encodeURIComponent(skillKey)}`,
  confirm: '/app/skill-map/confirmar',
  build: MAP_BUILD_ROUTE, // ES-527: «Armar» (permiso + propuestas) es la salida del mapa vacío
  tell: STEP_ROUTES.talk,
  next: STEP_ROUTES.direction,
  path: '/app/camino',
  legacy: '/app/skill-map/avanzado',
} as const

// ES-359 (PR2): modelo de navegación por GRUPOS y por rol (diseño aprobado en ES-359, comentario 12752). Lo reutilizan la barra lateral de escritorio (SideNav),
// el cajón móvil (PR3) y los marcos de profesional y administración (PR5). Cada ruta existe en App.tsx; `label` es una clave de ShellCopy. Un grupo sin enlaces visibles para el rol no se dibuja.
import type { GroupKey, NavItem } from './nav.ts'
import { visibleFor } from './nav.ts'
import type { Role } from './access.ts'

export type NavGroup = { title: GroupKey | null; items: NavItem[] }

/** ES-359: pantallas cuyas APIs solo abre el servidor a la persona usuaria: superadministración (que comparte el marco de persona) no ve el enlace, igual que la compuerta no le deja entrar. */
const ONLY_PERSON: readonly Role[] = ['user']

/** ES-506: EL menú de persona del piloto (diseño aprobado en ES-466, sección 5): los 5 pasos, en este orden. Lo usan el cabecero de escritorio y el cajón móvil; no hay otra lista.
 *  Las demás pantallas (Mi panel, Hoy, Conversación, Diario, El Puente, Herramientas, Ejercicios, Evidencias, Siguiente paso, Brújula, Catálogo, Progreso, Plan, Profesional, Revisiones)
 *  siguen existiendo en App.tsx y se abren por su dirección; solo dejaron de listarse en el marco hasta que el piloto las vuelva a pedir (ES-466 no las trae). */
export const PILOT_PERSON_MENU: NavItem[] = [
  { to: '/app/context/resumes', label: 'pathCv', roles: ONLY_PERSON }, { to: '/app/talk', label: 'pathTalk', roles: ONLY_PERSON }, { to: '/app/skill-map', label: 'pathMap' }, { to: '/app/skill-map/direccion', label: 'pathDirection', roles: ONLY_PERSON }, { to: '/app/delivery', label: 'pathDelivery', roles: ONLY_PERSON },
]

/** Persona: un solo grupo sin título con los 5 pasos del piloto (ES-506; antes 22 enlaces en 5 grupos). */
export const PERSON_GROUPS: NavGroup[] = [{ title: null, items: PILOT_PERSON_MENU }]

/** Profesional (PR5): un grupo «Principal»; «Revisiones profesionales» pasa del menú de cuenta a la barra lateral. */
export const PROFESSIONAL_GROUPS: NavGroup[] = [
  { title: 'grpHome', items: [{ to: '/therapist/dashboard', label: 'proPanel' }, { to: '/facilitation', label: 'proFacilitation' }, { to: '/app/professional-reviews', label: 'reviews' }] },
]

/** Administración y superadministración (misma navegación; en el diseño aprobado el grupo «Junta» lo ven ambas): Resumen, Personas, Contenido y Junta. */
export const ADMIN_GROUPS: NavGroup[] = [
  { title: 'grpOverview', items: [{ to: '/admin/dashboard', label: 'adPanel' }, { to: '/admin/metrics', label: 'adMetrics' }, { to: '/admin/pilot-metrics', label: 'adPilot' }] },
  { title: 'grpPeople', items: [{ to: '/admin/users', label: 'adUsers' }] },
  { title: 'grpContent', items: [{ to: '/admin/prompts', label: 'adGuides' }, { to: '/admin/content', label: 'adContent' }, { to: '/admin/route-catalog', label: 'adRoutes' }, { to: '/admin/skill-catalog', label: 'adSkills' }] },
  { title: 'boardGroup', items: [{ to: '/admin/manifest', label: 'adManifestManage' }] },
]

/** Junta ética: solo el manifiesto (página pública). */
export const BOARD_GROUPS: NavGroup[] = [{ title: null, items: [{ to: '/manifiesto', label: 'adManifest' }] }]

/** Filtra por rol y descarta los grupos vacíos. */
export const visibleGroups = (groups: NavGroup[], role: Role): NavGroup[] => groups.map(group => ({ ...group, items: visibleFor(group.items, role) })).filter(group => group.items.length > 0)

/** Grupos que ve un rol en SU marco: persona y superadministración en /app (la superadministración usa ADMIN_GROUPS dentro de /admin); profesional, administración y junta, los suyos (PR5). */
export const groupsFor = (role: Role): NavGroup[] => {
  const groups = role === 'therapist' ? PROFESSIONAL_GROUPS : role === 'admin' ? ADMIN_GROUPS : role === 'board' ? BOARD_GROUPS : PERSON_GROUPS
  return visibleGroups(groups, role)
}

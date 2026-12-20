// ES-153 (paso 1): layout de ruta de la persona. El marco (encabezado, menú de usuario, «Saltar al contenido», <main> con foco y pie) NO se desmonta
// al cambiar de pantalla: el Suspense y el límite de error van dentro del <main>. La sala de sesión (/app/session/:id) queda fuera de este layout.
import { lazy, Suspense } from 'react'
import { showCaminoTracker } from '../camino/caminoPaths'
import { Outlet, useLocation } from 'react-router-dom'
import { RouteErrorBoundary } from '../components/RouteErrorBoundary'
import { MemberChrome, PersonChrome } from './frames'
import { isMigratedPersonPath, PersonLayoutContext, personFooterHidden, usesRoleFrame } from './personLayoutState'
import { useShellCopy } from './useShellCopy'

// ES-467: se carga solo en las pantallas del camino (no pesa en el resto).
const CaminoTracker = lazy(() => import('../camino/CaminoTracker').then(m => ({ default: m.CaminoTracker })))
const storedRole = () => { try { return localStorage.getItem('elevation_role') } catch { return null } }

function ScreenLoading() {
  const { c } = useShellCopy()
  return <div className="cg-screen-loading" role="status" aria-live="polite"><span>{c.loadingScreen}</span><i aria-hidden="true" /><i aria-hidden="true" /><i aria-hidden="true" /></div>
}

export function PersonLayout() {
  const { pathname } = useLocation(); const Chrome = usesRoleFrame(pathname, storedRole()) ? MemberChrome : PersonChrome // ES-359 (PR5): Revisiones (y Mis datos de profesional, administración y junta) en el marco del rol; ES-507: Mis datos de la persona, en el suyo
  return (
    <PersonLayoutContext.Provider value>
      <Chrome migrated={isMigratedPersonPath(pathname)} footer={!personFooterHidden(pathname)}>
        {showCaminoTracker(pathname, storedRole()) && <Suspense fallback={<div className="elv-v7 cm-trackbar" aria-hidden="true" />}><CaminoTracker /></Suspense>}
        <RouteErrorBoundary resetKey={pathname}><Suspense fallback={<ScreenLoading />}><Outlet /></Suspense></RouteErrorBoundary>
      </Chrome>
    </PersonLayoutContext.Provider>
  )
}

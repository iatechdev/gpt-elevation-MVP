// ES-467: indicador de los 5 pasos sobre las pantallas del camino (Hoja de vida, Hablar, Mapa, Dirección, Entrega). Acompaña: si la lectura falla, lo dice en una línea
// con «Intentar de nuevo» y la pantalla sigue funcionando. El enlace «Mi camino» lleva a la pantalla con el botón «Continuar».
import { useLocation } from 'react-router-dom'
import { CaminoButton, CaminoScope, StepIndicator } from './components'
import { trackerSteps } from './caminoView'
import { useCamino } from './useCamino'
import { useCaminoCopy } from './useCaminoCopy'

export function CaminoTracker() {
  const { c } = useCaminoCopy(); const { pathname } = useLocation()
  const [read, retry] = useCamino(pathname)
  return (
    <CaminoScope className="cm-trackbar">
      {read.status === 'ready' && <><StepIndicator steps={trackerSteps(c, read.camino)} /><CaminoButton to="/app/camino" variant="quiet">{c.pageTitle}</CaminoButton></>}
      {read.status === 'loading' && <p className="cm-trackbar__note" role="status">{c.loadingSteps}</p>}
      {read.status === 'error' && <><p className="cm-trackbar__note" role="alert">{c.errorTitle}</p><CaminoButton variant="quiet" onClick={retry}>{c.tryAgain}</CaminoButton></>}
    </CaminoScope>
  )
}

// ES-474: «Entrega» (paso 4 del camino). Marcador mientras ES-471 construye la pantalla: existe para que la sección del menú tenga destino y dice, con el estado
// «todavía no disponible» del diseño aprobado (ES-466), que esta parte se abre más adelante. No genera ni descarga nada.
import { useShellCopy } from '../shell/useShellCopy'
import { CaminoScope, CaminoButton, StateMessage } from './components'
import { useCaminoCopy } from './useCaminoCopy'

export function DeliveryPage() {
  const { c } = useCaminoCopy(); const { c: shell } = useShellCopy()
  return (
    <CaminoScope>
      <div className="cm-page">
        <h1 className="cm-h1">{c.deliveryTitle}</h1>
        <p className="cm-lede">{c.deliveryLede}</p>
        <StateMessage kind="off" title={c.deliveryOffTitle} actions={<CaminoButton to="/app/dashboard" variant="secondary">{shell.goHome}</CaminoButton>}>{c.deliveryOffBody}</StateMessage>
      </div>
    </CaminoScope>
  )
}

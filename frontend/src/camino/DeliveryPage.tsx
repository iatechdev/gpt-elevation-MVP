// ES-493: «Entrega v2» (paso 4 del camino). Diseño aprobado: maqueta Entrega v2.1 (ES-471, comentario 13304; decisiones de ES-493). Sustituye la Entrega de ES-471.
// El servidor arma todo con datos confirmados; aquí se elige qué entra, se revisa la traducción y se descarga. Nada de esto se guarda (el estado vive en memoria).
import { Navigate, Route, Routes } from 'react-router-dom'
import { CaminoScope } from './components'
import { DeliveryProvider } from './delivery/deliveryStore'
import { DownloadPage } from './delivery/parts/DownloadPage'
import { KeySkills } from './delivery/parts/KeySkills'
import { PreviewPage } from './delivery/parts/PreviewPage'
import { ReviewPage } from './delivery/parts/ReviewPage'
import { WhatGoesIn } from './delivery/parts/WhatGoesIn'
import { useV2 } from './delivery/parts/shared'
import './delivery/delivery.css'

function Foot() { const { l } = useV2(); return <p className="dl-note dl-foot">{l.disclaimer} {l.youDecide}</p> }

export function DeliveryPage() {
  return (
    <DeliveryProvider>
      <CaminoScope>
        <div className="cm-page">
          <Routes>
            <Route index element={<Navigate to="entra" replace />} />
            <Route path="entra" element={<WhatGoesIn />} />
            <Route path="competencias" element={<KeySkills />} />
            <Route path="vista-previa" element={<PreviewPage />} />
            <Route path="descargar" element={<DownloadPage />} />
            <Route path="traduccion" element={<ReviewPage />} />
            <Route path="*" element={<Navigate to="entra" replace />} />
          </Routes>
          <Foot />
        </div>
      </CaminoScope>
    </DeliveryProvider>
  )
}

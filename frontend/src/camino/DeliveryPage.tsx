// ES-493: «Entrega v2» (paso 5 del camino desde ES-513, que añadió «Dirección»). Diseño aprobado: maqueta Entrega v2.1 (ES-471, comentario 13304; decisiones de ES-493). Sustituye la Entrega de ES-471.
// El servidor arma todo con datos confirmados; aquí se elige qué entra, se revisa la traducción y se descarga. Nada de esto se guarda (el estado vive en memoria).
import { Navigate, Route, Routes } from 'react-router-dom'
import { CaminoScope } from './components'
import { DeliveryProvider } from './delivery/deliveryStore'
import { DirectionGate, DirectionProvider } from './delivery/direction'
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
    <CaminoScope>
      <DirectionProvider>
        <div className="cm-page">
          <DirectionGate>
          <DeliveryProvider>{/* ES-552: la lectura de Entrega empieza solo cuando la dirección no está por revisar (el servidor responde 409 si no) */}
          <Routes>
            <Route index element={<Navigate to="entra" replace />} />
            <Route path="entra" element={<WhatGoesIn />} />
            <Route path="competencias" element={<KeySkills />} />
            <Route path="vista-previa" element={<PreviewPage />} />
            <Route path="descargar" element={<DownloadPage />} />
            <Route path="traduccion" element={<ReviewPage />} />
            <Route path="*" element={<Navigate to="entra" replace />} />
          </Routes>
          </DeliveryProvider>
          </DirectionGate>
          <Foot />
        </div>
      </DirectionProvider>
    </CaminoScope>
  )
}

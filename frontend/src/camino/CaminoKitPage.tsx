// ES-474: página interna con las piezas compartidas del camino y todos sus estados (sin datos ni servidor; no está en la navegación). Sirve para compararlas con la maqueta
// aprobada de ES-466 a 360/390/768/1280 px y como referencia de ES-467 a ES-472.
import { useState } from 'react'
import { PublicFrame } from '../shell/frames'
import { CaminoButton, CaminoScope, OfferField, StateMessage, StepCard, StepIndicator, StepList, type TrackerStep } from './components'
import { useCaminoCopy } from './useCaminoCopy'

export function CaminoKitPage() {
  const { c } = useCaminoCopy(); const [offer, setOffer] = useState('')
  const steps: TrackerStep[] = [
    { key: 'cv', label: c.kitStepCv, state: 'done' }, { key: 'talk', label: c.kitStepTalk, state: 'now' },
    { key: 'map', label: c.kitStepMap, state: 'next' }, { key: 'delivery', label: c.kitStepDelivery, state: 'locked' },
  ]
  return (
    <PublicFrame migrated footer={false}>
      <CaminoScope>
        <div className="cm-page cm-kit">
          <h1 className="cm-h1">{c.kitTitle}</h1>
          <p className="cm-lede">{c.kitLede}</p>

          <h2>{c.kitTracker}</h2>
          <StepIndicator steps={steps} />

          <h2>{c.kitSteps}</h2>
          <StepList>
            <StepCard number={1} state="done" title={c.kitStepCv}>{c.kitStepCvBody}</StepCard>
            <StepCard number={2} state="now" title={c.kitStepTalk} actions={<CaminoButton>{c.kitPrimary}</CaminoButton>}>{c.kitStepTalkBody}</StepCard>
            <StepCard number={3} state="next" title={c.kitStepMap}>{c.kitStepMapBody}</StepCard>
            <StepCard number={4} state="locked" title={c.kitStepDelivery}>{c.kitLockedWhy}</StepCard>
          </StepList>

          <h2>{c.kitStates}</h2>
          <StateMessage kind="empty" title={c.kitEmpty}>{c.kitEmptyBody}</StateMessage>
          <StateMessage kind="loading" title={c.kitLoading} />
          <StateMessage kind="error" title={c.kitError} actions={<CaminoButton variant="secondary">{c.retry}</CaminoButton>}>{c.kitErrorBody}</StateMessage>
          <StateMessage kind="saved" title={c.kitSaved}>{c.kitSavedBody}</StateMessage>
          <StateMessage kind="info" title={c.kitInfo}>{c.kitInfoBody}</StateMessage>
          <StateMessage kind="off" title={c.kitOff}>{c.kitOffBody}</StateMessage>

          <h2>{c.kitButtons}</h2>
          <div className="cm-actions">
            <CaminoButton>{c.kitPrimary}</CaminoButton>
            <CaminoButton variant="secondary">{c.kitSecondary}</CaminoButton>
            <CaminoButton variant="quiet">{c.kitQuiet}</CaminoButton>
            <CaminoButton busy>{c.kitBusy}</CaminoButton>
            <CaminoButton disabled>{c.kitDisabled}</CaminoButton>
          </div>

          <h2>{c.kitOffer}</h2>
          <OfferField value={offer} onChange={setOffer} />
        </div>
      </CaminoScope>
    </PublicFrame>
  )
}

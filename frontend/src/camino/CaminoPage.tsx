// ES-467: «Mi camino» (diseño aprobado en ES-466, pantalla 1). El estado de cada paso viene del servidor; esta pantalla solo lee y lleva al paso siguiente con un único botón.
import { useLocation } from 'react-router-dom'
import { CaminoButton, CaminoScope, StateMessage, StepCard, StepIndicator, StepList } from './components'
import { MAP_BUILD_ROUTE, MAP_CONFIRM_ROUTE, REVIEW_ROUTE, STEP_ROUTES, type Camino } from './caminoApi'
import { firstName, heading, stepBody, stepName, trackerSteps, UI_STATE, variantOf } from './caminoView'
import { useCamino } from './useCamino'
import { useCaminoCopy } from './useCaminoCopy'
import { useDraftCount } from './useDraftCount'
import type { CaminoCopy } from './copy'

function Ready({ c, camino, refreshKey }: { c: CaminoCopy; camino: Camino; refreshKey: string }) {
  const pending = useDraftCount(camino.next === 'map', refreshKey) // ES-503
  const { title, lede, em } = heading(c, camino, firstName()); const variant = variantOf(camino)
  return (
    <>
      <StepIndicator steps={trackerSteps(c, camino)} />
      <p className="cm-eyebrow">{c.trackerLabel}</p>
      <h1 className="cm-h1">{em && title.includes(em) ? <>{title.slice(0, title.indexOf(em))}<em>{em}</em>{title.slice(title.indexOf(em) + em.length)}</> : title}</h1>
      <p className="cm-lede">{lede}</p>
      {variant === 'first' && <ul className="cm-chips">
        <li className="cm-chip">{c.chipNotTherapy}</li><li className="cm-chip">{c.chipNoJobPromise}</li><li className="cm-chip">{c.chipAdults}</li>
      </ul>}
      <h2 className="cm-sr">{c.stepsLabel}</h2>
      <StepList label={c.stepsLabel}>
        {camino.steps.map((step, index) => {
          const state = UI_STATE[step.state]
          const action = step.key === camino.next
            ? step.key === 'map'
              ? (pending !== null && pending > 0 ? <CaminoButton to={MAP_CONFIRM_ROUTE}>{c.confirmBackings}</CaminoButton> : <CaminoButton to={MAP_BUILD_ROUTE}>{c.continue}</CaminoButton>)
              : <CaminoButton to={step.reason === 'nothing_confirmed' ? REVIEW_ROUTE : STEP_ROUTES[step.key]}>{step.reason === 'nothing_confirmed' ? c.reviewAgain : step.state === 'review' ? c.reviewDirectionBtn : c.continue}</CaminoButton>
            : step.key === 'delivery' && step.state === 'review' ? <CaminoButton variant="secondary" to={STEP_ROUTES.direction}>{c.reviewDirectionBtn}</CaminoButton> // ES-558: la hoja se armó con la dirección anterior
            : step.key === 'map' && step.state === 'done' ? <CaminoButton variant="quiet" to={STEP_ROUTES.map}>{c.backToMap}</CaminoButton>
            : step.key === 'resume' && step.state === 'done' ? <CaminoButton variant="quiet" to={`${REVIEW_ROUTE}?agregar=experiencia`}>{c.addExperience}</CaminoButton> // ES-532
            : variant === 'finished' && step.key === 'delivery' ? <CaminoButton to={STEP_ROUTES.delivery}>{c.seeResume}</CaminoButton> : undefined
          return <StepCard key={step.key} number={index + 1} state={state} title={stepName(c, step.key)} actions={action}>{stepBody(c, step)}{step.key === 'map' && step.key === camino.next && pending !== null && pending > 0 && <p className="cm-pending" role="status">{pending === 1 ? c.pendingBackings1 : c.pendingBackingsN.replace('{n}', String(pending))}</p>}</StepCard>
        })}
      </StepList>
      {variant === 'first' && <details className="cm-why"><summary>{c.whoSees}</summary><div><p>{c.whoSeesBody}</p></div></details>}
    </>
  )
}

export function CaminoPage() {
  const { c } = useCaminoCopy(); const { key } = useLocation()
  const [read, retry] = useCamino(key)
  return (
    <CaminoScope>
      <div className="cm-page cm-page--camino">
        {read.status === 'ready' ? <Ready c={c} camino={read.camino} refreshKey={key} /> : <>
          <p className="cm-eyebrow">{c.trackerLabel}</p>
          <h1 className="cm-h1">{c.pageTitle}</h1>
          {read.status === 'loading'
            ? <StateMessage kind="loading" title={c.loadingSteps} />
            : <StateMessage kind="error" title={c.errorTitle} actions={<CaminoButton onClick={retry}>{c.tryAgain}</CaminoButton>}>{c.errorBody}</StateMessage>}
        </>}
      </div>
    </CaminoScope>
  )
}

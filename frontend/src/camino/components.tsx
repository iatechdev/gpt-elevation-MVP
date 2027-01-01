// ES-474: componentes compartidos del camino (Hoja de vida → Hablar → Mapa → Entrega). Solo presentación: ninguno calcula estado de negocio ni llama al servidor
// (el estado de cada paso lo calcula ES-467). Textos por i18n (copy.ts) o recibidos de quien los usa; todo cuelga de .elv-v7 (tokens --v7-*).
import { useId, type ComponentProps, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useCgTheme } from '../cartografia/themeState'
import { useCaminoCopy } from './useCaminoCopy'
import './camino.css'

/** Ámbito de los tokens del camino. Tema claro por defecto: «Auto» (sin elección guardada) NO sigue al sistema aquí; solo el modo oscuro elegido lo activa. */
export function CaminoScope({ children, className }: { children: ReactNode; className?: string }) {
  const [theme] = useCgTheme()
  return <div className={className ? `elv-v7 ${className}` : 'elv-v7'} data-theme={theme === 'dark' ? 'dark' : 'light'}>{children}</div>
}

export type StepState = 'done' | 'now' | 'review' | 'next' | 'locked'

/** Tarjeta de un paso. El estado llega de fuera; «now» se anuncia con aria-current="step". Va dentro de <StepList> (o de una <ol class="cm-path">). */
export function StepCard({ number, title, state, children, actions }: { number: number; title: ReactNode; state: StepState; children?: ReactNode; actions?: ReactNode }) {
  const { c } = useCaminoCopy()
  const label = { done: c.stepDone, now: c.stepNow, review: c.stepReview, next: c.stepNext, locked: c.stepLocked }[state] // ES-558: «Por revisar» es un estado propio
  const chip = state === 'done' ? 'cm-chip cm-chip--ok' : state === 'now' ? 'cm-chip cm-chip--now' : state === 'review' ? 'cm-chip cm-chip--rev' : state === 'locked' ? 'cm-chip cm-chip--off' : 'cm-chip'
  return (
    <li className={`cm-step cm-step--${state === 'next' ? 'next' : state}`} aria-current={state === 'now' ? 'step' : undefined}>
      <span className="cm-step__n" aria-hidden="true">{state === 'done' ? '✓' : state === 'review' ? '!' : number}</span>
      <h3 className="cm-step__t"><span className="cm-sr">{c.step} {number}: </span>{title} <span className={chip}>{label}</span></h3>
      {children && <p className="cm-step__d">{children}</p>}
      {actions && <div className="cm-actions">{actions}</div>}
    </li>
  )
}

export function StepList({ children, label }: { children: ReactNode; label?: string }) {
  const { c } = useCaminoCopy()
  return <ol className="cm-path" aria-label={label ?? c.trackerLabel}>{children}</ol>
}

export type TrackerStep = { key: string; label: string; state: StepState }

/** Indicador de pasos: solo el dibujo. Compacto («Paso 2 de 5» + barra) en un contenedor estrecho y de 5 columnas con nombres en uno ancho. */
export function StepIndicator({ steps, label }: { steps: TrackerStep[]; label?: string }) {
  const { c } = useCaminoCopy()
  const now = steps.findIndex(step => step.state === 'now' || step.state === 'review') // ES-558: el actual es el primero sin hacer (un paso por revisar cuenta)
  const doneCount = steps.filter(step => step.state === 'done').length
  const current = now >= 0 ? now + 1 : Math.min(doneCount + 1, steps.length)
  const cls = (state: StepState) => (state === 'done' ? 'is-done' : state === 'now' ? 'is-now' : state === 'review' ? 'is-review' : undefined)
  const name = label ?? c.trackerLabel
  return (
    <nav className="cm-tracker" aria-label={name}>
      <div className="cm-tr-c">
        <p><b>{c.step} {current} {c.trackerOf} {steps.length}</b> · {steps[current - 1]?.label}{steps[current - 1]?.state === 'review' ? ` · ${c.stepReview}` : ''}</p>
        <ol aria-hidden="true">{steps.map(step => <li key={step.key} className={cls(step.state)} />)}</ol>
        {steps[current] && <p className="cm-tr-next">{c.trackerNext}: {steps[current].label}</p>}
      </div>
      <ol className="cm-tr-w">
        {steps.map((step, index) => (
          <li key={step.key} className={cls(step.state)} aria-current={step.state === 'now' || (step.state === 'review' && index === now) ? 'step' : undefined}>
            <span className="cm-k">{c.step} {index + 1}{step.state === 'done' ? ' ✓' : step.state === 'review' ? ' !' : ''}</span>{step.label}{step.state === 'review' && <span className="cm-rv"> · {c.stepReview}</span>}
          </li>
        ))}
      </ol>
    </nav>
  )
}

export type StateKind = 'empty' | 'loading' | 'error' | 'saved' | 'info' | 'off'
const ICON: Record<StateKind, string> = { empty: '○', loading: '', error: '!', saved: '✓', info: 'i', off: '–' }

/** Estado de una pantalla o de un bloque: vacío, cargando, error, guardado, informativo o no disponible. El error se anuncia con role="alert"; los demás, con role="status". */
export function StateMessage({ kind, title, children, actions }: { kind: StateKind; title?: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  const { c } = useCaminoCopy()
  const heading = title ?? (kind === 'loading' ? c.loadingDefault : kind === 'saved' ? c.savedDefault : kind === 'error' ? c.errorDefault : undefined)
  return (
    <div className={`cm-msg cm-msg--${kind}`} role={kind === 'error' ? 'alert' : 'status'} aria-busy={kind === 'loading' || undefined}>
      <span className="cm-msg__ico" aria-hidden="true">{kind === 'loading' ? <i className="cm-spin" /> : ICON[kind]}</span>
      {heading && <strong>{heading}</strong>}
      {children && <p>{children}</p>}
      {kind === 'loading' && <><i className="cm-skel" aria-hidden="true" /><i className="cm-skel" aria-hidden="true" style={{ width: '70%' }} /></>}
      {actions && <div className="cm-actions">{actions}</div>}
    </div>
  )
}

type ButtonVariant = 'primary' | 'secondary' | 'quiet'
type Common = { variant?: ButtonVariant; busy?: boolean }
type CaminoButtonProps = Common & ({ to: string } & Omit<ComponentProps<typeof Link>, 'to' | 'className'> | ({ to?: undefined } & Omit<ComponentProps<'button'>, 'className'>))
const VARIANT = { primary: 'cm-btn cm-btn--p', secondary: 'cm-btn cm-btn--s', quiet: 'cm-btn cm-btn--q' }

/** Botón del camino. En cada pantalla hay UN solo `primary`; las demás acciones son `secondary` o `quiet`. Con `to` dibuja un enlace de la aplicación. `busy` lo desactiva y lo anuncia. */
export function CaminoButton({ variant = 'primary', busy = false, ...props }: CaminoButtonProps) {
  const cls = VARIANT[variant]
  if (props.to !== undefined) return <Link {...props} to={props.to} className={cls} />
  const { type = 'button', disabled, children, ...rest } = props
  return <button {...rest} type={type} className={cls} disabled={disabled || busy} aria-busy={busy || undefined}>{busy && <i className="cm-spin" aria-hidden="true" />}{children}</button>
}
export const PrimaryButton = (props: Omit<CaminoButtonProps, 'variant'>) => <CaminoButton {...(props as CaminoButtonProps)} variant="primary" />

/** Campo para pegar el texto de un anuncio de empleo (complemento opcional). Controlado; el error se asocia al campo con aria-describedby y aria-invalid. */
export function OfferField({ value, onChange, error, disabled, maxLength, label, hint, name }: {
  value: string; onChange: (value: string) => void; error?: string; disabled?: boolean; maxLength?: number; label?: string; hint?: string; name?: string
}) {
  const { c } = useCaminoCopy(); const id = useId(); const hintId = `${id}-hint`; const errId = `${id}-err`
  return (
    <div className="cm-field">
      <label htmlFor={id}>{label ?? c.offerLabel}</label>
      <span className="cm-field__hint" id={hintId}>{hint ?? c.offerHint}</span>
      <textarea id={id} name={name} className="cm-input" value={value} disabled={disabled} maxLength={maxLength} placeholder={c.offerPlaceholder}
        aria-invalid={error ? true : undefined} aria-describedby={error ? `${hintId} ${errId}` : hintId} onChange={event => onChange(event.target.value)} />
      {error && <p className="cm-field__err" id={errId} role="alert">{error}</p>}
      {maxLength !== undefined && <span className="cm-field__count" aria-hidden="true">{value.length} / {maxLength} {c.offerCount}</span>}
    </div>
  )
}

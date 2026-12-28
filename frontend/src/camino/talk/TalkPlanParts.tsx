// ES-540: objetivo y contexto de «Hablar» (diseño aprobado en el ticket). Tres piezas: los campos del objetivo, los campos del contexto y el editor compacto de la conversación.
// Los textos viven en talkPlanCopy.ts. Nada se preselecciona: la experiencia sugerida solo se ofrece. El texto libre del objetivo es un dato de la persona.
import { useEffect, useRef, useState } from 'react'
import { CaminoButton, StateMessage } from '../components'
import { GOAL_KINDS, type PlanInput, type TalkFact, type TalkPlan } from './talkApi'
import type { TalkPlanCopy } from './talkPlanCopy'
import { GOAL_MAX, contextInput, contextReady, draftOfGoal, experienceLabel, fill, goalInput, goalLabel, goalReady, type ContextDraft, type GoalDraft, type SavePlan } from './talkPlanLogic'

export function GoalFields({ p, value, onChange, disabled, withContinue, name }: { p: TalkPlanCopy; value: GoalDraft; onChange: (next: GoalDraft) => void; disabled?: boolean; withContinue: boolean; name: string }) {
  const kinds = GOAL_KINDS.filter(kind => withContinue || kind !== 'continue')
  return (
    <>
      <fieldset className="tp-group">
        <legend>{p.goalLegend}</legend>
        {kinds.map(kind => (
          <label key={kind} className="tp-opt"><input type="radio" name={`${name}-kind`} checked={value.kind === kind} disabled={disabled} onChange={() => onChange({ ...value, kind })} /><span>{p.kinds[kind]}</span></label>
        ))}
      </fieldset>
      <div className="cm-field">
        <label htmlFor={`${name}-text`}>{p.goalTextLabel}</label>
        <textarea id={`${name}-text`} className="cm-input" rows={3} maxLength={GOAL_MAX} value={value.text} disabled={disabled} aria-describedby={`${name}-help`} onChange={event => onChange({ ...value, text: event.target.value })} />
        <p className="cm-field__hint" id={`${name}-help`}>{p.goalTextHelp}</p>
      </div>
    </>
  )
}

export function ContextFields({ p, jobs, suggestedId, value, onChange, disabled, name }: { p: TalkPlanCopy; jobs: readonly TalkFact[]; suggestedId: number | null; value: ContextDraft; onChange: (next: ContextDraft) => void; disabled?: boolean; name: string }) {
  const suggested = jobs.find(job => job.id === suggestedId) ?? null
  const others = jobs.filter(job => job.id !== suggested?.id)
  const chosen = value.kind === 'suggested' ? suggested : value.kind === 'other' ? jobs.find(job => job.id === value.factId) ?? null : null
  const status = value.kind === 'none' ? p.willNot : chosen ? fill(p.willUse, { what: experienceLabel(chosen, p) }) : p.willPick
  return (
    <fieldset className="tp-group">
      <legend className="cm-sr">{p.pickLegend}</legend>
      {suggested && (
        <div className="tp-card">
          <h3>{p.suggestedTitle}</h3>
          <p className="tp-card__what">{experienceLabel(suggested, p)}</p>
          <p className="cm-muted">{p.suggestedWhy}</p>
          <label className="tp-opt"><input type="radio" name={`${name}-ctx`} checked={value.kind === 'suggested'} disabled={disabled} onChange={() => onChange({ kind: 'suggested', factId: suggested.id })} /><span>{p.useSuggested}</span></label>
        </div>
      )}
      {others.length > 0 && (
        <div>
          <label className="tp-opt"><input type="radio" name={`${name}-ctx`} checked={value.kind === 'other'} disabled={disabled} onChange={() => onChange({ kind: 'other', factId: value.kind === 'other' ? value.factId : null })} /><span>{p.other}</span></label>
          {value.kind === 'other' && (
            <fieldset className="tp-group tp-group--nested">
              <legend>{p.otherLegend}</legend>
              {others.map(job => (
                <label key={job.id} className="tp-opt"><input type="radio" name={`${name}-fact`} checked={value.factId === job.id} disabled={disabled} onChange={() => onChange({ kind: 'other', factId: job.id })} /><span>{experienceLabel(job, p)}</span></label>
              ))}
            </fieldset>
          )}
        </div>
      )}
      <label className="tp-opt"><input type="radio" name={`${name}-ctx`} checked={value.kind === 'none'} disabled={disabled} onChange={() => onChange({ kind: 'none', factId: null })} /><span>{p.none}</span></label>
      <p className="cm-muted" role="status" aria-live="polite">{status}</p>
    </fieldset>
  )
}

type Status = { s: 'idle' } | { s: 'saving' } | { s: 'error' } | { s: 'risk'; reply: string }
/** Guarda y devuelve el plan, o deja el aviso (error con reintento o la ayuda por riesgo) para quien lo pinta. */
function useSaver(save: SavePlan) {
  const [status, setStatus] = useState<Status>({ s: 'idle' }); const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const run = async (input: PlanInput): Promise<TalkPlan | null> => {
    setStatus({ s: 'saving' })
    try {
      const result = await save(input)
      if (!mounted.current) return null
      if (result.saved) { setStatus({ s: 'idle' }); return result.plan }
      setStatus({ s: 'risk', reply: result.reply }); return null
    } catch { if (mounted.current) setStatus({ s: 'error' }); return null }
  }
  return { status, run, clear: () => setStatus({ s: 'idle' }) }
}
function Notices({ p, status, retry }: { p: TalkPlanCopy; status: Status; retry: () => void }) {
  if (status.s === 'risk') return <StateMessage kind="info" title={p.riskTitle}>{status.reply}</StateMessage>
  if (status.s === 'error') return <StateMessage kind="error" actions={<CaminoButton variant="secondary" onClick={retry}>{p.saveRetry}</CaminoButton>}>{p.saveError}</StateMessage>
  return null
}

/** Pantallas 1 y 2 (antes de la primera pregunta): objetivo y luego contexto. Se guarda todo junto al empezar. */
export function PlanSetup({ p, jobs, suggestedId, plan, save, onSaved }: { p: TalkPlanCopy; jobs: readonly TalkFact[]; suggestedId: number | null; plan: TalkPlan | null; save: SavePlan; onSaved: (plan: TalkPlan) => void }) {
  const [step, setStep] = useState<'goal' | 'context'>('goal')
  const [goal, setGoal] = useState<GoalDraft>(() => draftOfGoal(plan))
  const [context, setContext] = useState<ContextDraft>({ kind: null, factId: null }) // nada preseleccionado
  const { status, run, clear } = useSaver(save); const heading = useRef<HTMLHeadingElement>(null); const first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; return } heading.current?.focus() }, [step])
  const saving = status.s === 'saving'
  // QA2-540-I2: el objetivo se guarda (y pasa por el filtro de riesgo) al pulsar «Continuar»: un texto con riesgo se rechaza aquí, antes de mostrarse en la pantalla siguiente.
  const validateGoal = async () => { const saved = await run(goalInput(goal)); if (saved) setStep('context') }
  const begin = async () => { const saved = await run({ ...goalInput(goal), ...contextInput(context, suggestedId) }); if (saved) onSaved(saved) }
  if (step === 'goal') return (
    <form onSubmit={event => { event.preventDefault(); if (goalReady(goal) && !saving) void validateGoal() }}>
      <h2 className="tp-h" ref={heading} tabIndex={-1}>{p.goalTitle}</h2>
      <GoalFields p={p} value={goal} onChange={setGoal} disabled={saving} withContinue={false} name="tp-goal" />
      <p className="cm-muted">{p.goalNote}</p>
      <Notices p={p} status={status} retry={() => void validateGoal()} />
      <div className="cm-actions"><CaminoButton type="submit" busy={saving} disabled={!goalReady(goal)}>{saving ? p.saving : p.next}</CaminoButton></div>
    </form>
  )
  return (
    <form onSubmit={event => { event.preventDefault(); if (contextReady(context, suggestedId) && !saving) void begin() }}>
      <p className="tp-line"><span>{fill(p.goalIs, { goal: goalLabel({ goalKind: goal.kind, goalText: goal.text.trim() || null, contextKind: null, contextFactId: null }, p) })}</span> <CaminoButton variant="quiet" onClick={() => { clear(); setStep('goal') }}>{p.goalChange}</CaminoButton></p>
      <h2 className="tp-h" ref={heading} tabIndex={-1}>{p.ctxTitle}</h2>
      <ContextFields p={p} jobs={jobs} suggestedId={suggestedId} value={context} onChange={setContext} disabled={saving} name="tp-ctx" />
      <p className="cm-muted">{p.ctxNote}</p>
      <Notices p={p} status={status} retry={() => void begin()} />
      <div className="cm-actions">
        <CaminoButton type="submit" busy={saving} disabled={!contextReady(context, suggestedId)}>{saving ? p.saving : p.begin}</CaminoButton>
        <CaminoButton variant="secondary" disabled={saving} onClick={() => { clear(); setStep('goal') }}>{p.back}</CaminoButton>
      </div>
    </form>
  )
}

/** Chips compactos del objetivo y del contexto, y el panel en línea para cambiarlos. No toca los mensajes. */
export function PlanBar({ p, unavailable, jobs, suggestedId, plan, hasAnswers, save, onSaved }: { p: TalkPlanCopy; unavailable: boolean; jobs: readonly TalkFact[]; suggestedId: number | null; plan: TalkPlan | null; hasAnswers: boolean; save: SavePlan; onSaved: (plan: TalkPlan) => void }) {
  const [open, setOpen] = useState<'goal' | 'context' | null>(null)
  const [goal, setGoal] = useState<GoalDraft>(() => draftOfGoal(plan)); const [context, setContext] = useState<ContextDraft>({ kind: null, factId: null })
  const { status, run, clear } = useSaver(save); const panel = useRef<HTMLHeadingElement>(null)
  const goalButton = useRef<HTMLButtonElement>(null); const contextButton = useRef<HTMLButtonElement>(null)
  const opened = useRef<'goal' | 'context' | null>(null)
  useEffect(() => { if (open) panel.current?.focus() }, [open])
  const close = () => { const back = opened.current === 'goal' ? goalButton : contextButton; clear(); setOpen(null); window.setTimeout(() => back.current?.focus(), 0) }
  const openPanel = (which: 'goal' | 'context') => { opened.current = which; clear(); if (which === 'goal') setGoal(draftOfGoal(plan)); else setContext({ kind: null, factId: null }); setOpen(which) }
  const saving = status.s === 'saving'
  const submit = async () => { const saved = await run(open === 'goal' ? goalInput(goal) : contextInput(context, suggestedId)); if (saved) { onSaved(saved); close() } }
  const goalText = goalLabel(plan, p)
  const fact = plan?.contextKind && plan.contextKind !== 'none' ? jobs.find(job => job.id === plan.contextFactId) ?? null : null
  const experience = unavailable ? p.unavailableChip : plan?.contextKind === 'none' ? p.chipNoHistory : fact ? fill(p.chipExp, { what: experienceLabel(fact, p) }) : p.chipAll
  const ready = open === 'goal' ? goalReady(goal) : contextReady(context, suggestedId)
  return (
    <section className="tp-bar" aria-label={`${p.chipGoal.split(':')[0]} / ${p.chipExp.split(':')[0]}`}>
      <div className="tp-chips">
        <span className="tp-chip">{goalText ? fill(p.chipGoal, { goal: goalText }) : p.chipNoGoal}</span>
        <CaminoButton ref={goalButton} variant="quiet" disabled={open !== null} onClick={() => openPanel('goal')}>{goalText ? p.editGoal : p.addGoal}</CaminoButton>
        <span className="tp-chip">{experience}</span>
        <CaminoButton ref={contextButton} variant="quiet" disabled={open !== null} onClick={() => openPanel('context')}>{p.changeExp}</CaminoButton>
      </div>
      {unavailable && !open && <StateMessage kind="info" title={p.unavailableTitle} actions={<CaminoButton variant="secondary" onClick={() => openPanel('context')}>{p.chooseAnother}</CaminoButton>}>{p.unavailableBody}</StateMessage>}
      {open && (
        <form className="tp-panel" onSubmit={event => { event.preventDefault(); if (ready && !saving) void submit() }}>
          <h2 className="tp-h" ref={panel} tabIndex={-1}>{open === 'goal' ? p.editGoalTitle : p.changeExpTitle}</h2>
          {open === 'goal'
            ? <GoalFields p={p} value={goal} onChange={setGoal} disabled={saving} withContinue={hasAnswers} name="tp-edit-goal" />
            : <ContextFields p={p} jobs={jobs} suggestedId={suggestedId} value={context} onChange={setContext} disabled={saving} name="tp-edit-ctx" />}
          <p className="cm-muted">{p.editNote}</p>
          <Notices p={p} status={status} retry={() => void submit()} />
          <div className="cm-actions">
            <CaminoButton type="submit" busy={saving} disabled={!ready}>{saving ? p.saving : p.save}</CaminoButton>
            <CaminoButton variant="secondary" disabled={saving} onClick={close}>{p.cancel}</CaminoButton>
          </div>
        </form>
      )}
    </section>
  )
}

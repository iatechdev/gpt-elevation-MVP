// ES-468: «Lo que entendimos» (diseño aprobado en ES-466, pantalla 3). La persona confirma, corrige o quita cada dato leído de su hoja; lo decidido se guarda todo junto
// (todo o nada en el servidor) con «Seguir con lo confirmado». Solo lo confirmado y lo corregido pasan al siguiente paso.
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CaminoButton, CaminoScope, StateMessage } from '../components'
import { NewExperienceForm } from './NewExperienceForm'
import { useLanguage } from '../../i18n/useLanguage'
import { readFacts, saveReview, type SaveResult } from './understoodApi'
import { understoodCopy, type UnderstoodCopy } from './understoodCopy'
import { changesOf, correctedValue, counts, detailText, isLine, mainText, maxOf, shownFact, type Decision, type Decisions, type Fact } from './understoodLogic'
import './understood.css'

const RESUMES_PATH = '/app/context/resumes'
const UPLOAD_PATH = '/app/context/resumes/update'
const fill = (text: string, values: Record<string, number>) => text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key]))

type Read = { status: 'loading' } | { status: 'error' } | { status: 'ready'; facts: Fact[] }
type Problem = Exclude<SaveResult['status'], 'saved'> | null

function Item({ l, fact, decision, editing, disabled, onDecide, onEdit, children }: {
  l: UnderstoodCopy; fact: Fact; decision: Decision | undefined; editing: boolean; disabled: boolean
  onDecide: (decision: Decision | null) => void; onEdit: (open: boolean) => void; children?: ReactNode
}) {
  const id = useId()
  const shown = shownFact(fact, decision)
  const [draft, setDraft] = useState('')
  const [empty, setEmpty] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const root = useRef<HTMLLIElement>(null)
  const refocus = useRef(false)
  useEffect(() => { if (editing) field.current?.focus() }, [editing])
  // Al decidir cambian los botones de la fila: el foco se queda en la fila (su primer botón) en vez de perderse.
  useEffect(() => {
    if (!refocus.current || editing) return
    refocus.current = false
    root.current?.querySelector<HTMLButtonElement>('button')?.focus()
  }, [decision, editing])
  const decide = (next: Decision | null) => { refocus.current = true; onDecide(next) }
  const open = () => { setDraft(mainText(fact.kind, shown.value)); setEmpty(false); onEdit(true) }
  const close = () => { refocus.current = true; onEdit(false) }
  const save = () => {
    const value = correctedValue(fact, draft)
    if (!value) { setEmpty(true); field.current?.focus(); return }
    decide({ action: 'correct', value }); onEdit(false)
  }
  const text = mainText(fact.kind, shown.value)
  const detail = detailText(fact.kind, shown.value, l.present)
  const about = (label: string) => `${label}: ${text}`
  const chip = shown.status === 'suggested' ? 'cm-chip cm-chip--now' : shown.status === 'removed' ? 'cm-chip cm-chip--off' : 'cm-chip cm-chip--ok'
  return (
    <li className="cm-item" ref={root} data-fact={fact.id} tabIndex={-1}>
      <p className="cm-item__kind" id={`${id}-kind`}>{isLine(fact) ? l.kinds.line : l.kinds[fact.kind]}</p>
      {editing ? <form onSubmit={event => { event.preventDefault(); save() }} noValidate>
        <div className="cm-field">
          <label htmlFor={`${id}-edit`}>{l.editLabel}</label>
          <textarea id={`${id}-edit`} ref={field} className="cm-input cm-input--edit" rows={3} maxLength={maxOf(fact)} value={draft}
            aria-describedby={`${id}-kind ${id}-hint${empty ? ` ${id}-err` : ''}`} aria-invalid={empty || undefined}
            onChange={event => { setDraft(event.target.value); setEmpty(false) }}
            onKeyDown={event => { if (event.key === 'Escape') close() }} />
          <span className="cm-field__hint" id={`${id}-hint`}>{l.editHint}</span>
          {empty && <p className="cm-field__err" id={`${id}-err`} role="alert">{l.editEmpty}</p>}
        </div>
        <div className="cm-actions cm-actions--item">
          <CaminoButton type="submit" variant="secondary">{l.editSave}</CaminoButton>
          <CaminoButton variant="quiet" onClick={close}>{l.cancel}</CaminoButton>
        </div>
      </form> : <>
        <p className={shown.status === 'removed' ? 'cm-item__text cm-item__text--was' : 'cm-item__text'}>{text}</p>
        {detail && <p className="cm-item__detail">{detail}</p>}
        {shown.before && <p className="cm-item__origin">{l.was} <s>{mainText(fact.kind, shown.before)}</s></p>}
        <p className="cm-item__meta">
          <span className={chip}>{l.status[shown.status]}</span>
          <span className="cm-item__origin">{fact.origin === 'person' || shown.status === 'corrected' ? l.fromYou : l.fromResume}</span>
        </p>
        <div className="cm-actions cm-actions--item">
          {shown.status === 'removed' ? <CaminoButton variant="secondary" disabled={disabled} aria-label={about(l.undo)} onClick={() => decide(null)}>{l.undo}</CaminoButton> : <>
            {shown.status === 'suggested' && <CaminoButton variant="secondary" disabled={disabled} aria-label={about(l.ok)} onClick={() => decide({ action: 'confirm' })}>{l.ok}</CaminoButton>}
            <CaminoButton variant={shown.status === 'suggested' ? 'secondary' : 'quiet'} disabled={disabled} aria-label={about(shown.status === 'corrected' ? l.editAgain : l.edit)} onClick={open}>{shown.status === 'corrected' ? l.editAgain : l.edit}</CaminoButton>
            <CaminoButton variant="quiet" disabled={disabled} aria-label={about(l.remove)} onClick={() => decide({ action: 'remove' })}>{l.remove}</CaminoButton>
          </>}
        </div>
      </>}
      {children}
    </li>
  )
}

export function UnderstoodPage() {
  const { lang } = useLanguage(); const l = understoodCopy[lang === 'en' ? 'en' : 'es']
  const navigate = useNavigate()
  const [read, setRead] = useState<Read>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [decisions, setDecisions] = useState<Decisions>({})
  const [editing, setEditing] = useState<ReadonlySet<number>>(new Set())
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<Problem>(null)
  const [savedNone, setSavedNone] = useState(false)
  // ES-532: «Agregar nueva experiencia». El formulario puede abrirse desde el camino con ?agregar=experiencia.
  const [params] = useSearchParams()
  const [adding, setAdding] = useState(params.get('agregar') === 'experiencia')
  const [added, setAdded] = useState<{ id: number; role: string } | null>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const addedItem = useRef<HTMLUListElement>(null)
  const refocusAdd = useRef(false)
  useEffect(() => {
    const controller = new AbortController()
    readFacts(controller.signal).then(
      facts => { if (!controller.signal.aborted) setRead({ status: 'ready', facts }) },
      () => { if (!controller.signal.aborted) setRead({ status: 'error' }) },
    )
    return () => controller.abort()
  }, [attempt])
  const reload = () => { setRead({ status: 'loading' }); setDecisions({}); setEditing(new Set()); setProblem(null); setSavedNone(false); setAttempt(value => value + 1) }

  const dirty = Object.keys(decisions).length > 0 || editing.size > 0
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const decide = useCallback((id: number, decision: Decision | null) => {
    setSavedNone(false)
    setDecisions(current => {
      const next: Record<number, Decision> = { ...current }
      if (decision) next[id] = decision; else delete next[id]
      return next
    })
  }, [])
  const edit = useCallback((id: number, open: boolean) => {
    setEditing(current => { const next = new Set(current); if (open) next.add(id); else next.delete(id); return next })
  }, [])

  const facts = read.status === 'ready' ? read.facts : []
  const { passing, toReview } = counts(facts, decisions)
  const changes = changesOf(facts, decisions)
  // Con cero datos que pasen solo se puede guardar si la persona está retirando algo que antes había confirmado.
  const savedPassing = facts.some(fact => fact.status !== 'suggested')
  const blocked = editing.size > 0 || adding || problem === 'changed' || (passing === 0 && !(changes.length > 0 && savedPassing))

  async function go() {
    if (blocked || saving) return
    if (changes.length === 0) { navigate('/app/talk'); return }
    setSaving(true); setProblem(null); setSavedNone(false)
    const result = await saveReview(changes, facts)
    setSaving(false)
    if (result.status !== 'saved') { setProblem(result.status); return }
    setRead({ status: 'ready', facts: result.facts }); setDecisions({})
    if (result.facts.some(fact => fact.status !== 'suggested' && !fact.needsReview)) navigate('/app/talk'); else setSavedNone(true)
  }

  // ES-554: las líneas van dentro de su experiencia; el resumen de la hoja, primero.
  const linesOf = (experienceId: number) => facts.filter(fact => isLine(fact) && fact.value.experienceId === experienceId)
  // una línea cuya experiencia se quitó no se lista suelta
  const topLevel = facts.filter(fact => !isLine(fact))
    .sort((a, b) => Number(b.kind === 'summary') - Number(a.kind === 'summary'))
  const confirmLines = (experienceId: number) => setDecisions(current => {
    const next: Record<number, Decision> = { ...current }
    for (const line of linesOf(experienceId)) if (shownFact(line, current[line.id]).status === 'suggested') next[line.id] = { action: 'confirm' }
    return next
  })
  const noLinesYet = facts.some(fact => fact.kind === 'experience' && fact.origin === 'resume') && !facts.some(fact => isLine(fact) || fact.kind === 'summary')
  const empty = read.status === 'ready' && facts.length === 0
  const onAdded = (fact: Fact) => {
    // Se suma a la lista sin recargarla: lo que la persona ya decidió y aún no guardó no se pierde.
    setRead(current => current.status === 'ready' ? { status: 'ready', facts: [...current.facts, fact] } : current)
    setAdding(false); setSavedNone(false); setAdded({ id: fact.id, role: mainText(fact.kind, fact.value) })
  }
  const closeAdd = () => { refocusAdd.current = true; setAdding(false) }
  // El foco se mueve cuando la pantalla ya cambió: al ítem nuevo tras agregar, o al botón al cerrar el formulario.
  useEffect(() => { if (added) (addedItem.current?.querySelector(`[data-fact="${added.id}"]`) as HTMLElement | null)?.focus() }, [added])
  useEffect(() => { if (!adding && refocusAdd.current) { refocusAdd.current = false; addButton.current?.focus() } }, [adding])
  const info = editing.size > 0 ? l.barEditing : problem && problem !== 'changed' ? fill(l.barUnsaved, { passing }) : passing === 0 ? l.barNone : fill(l.barCounts, { passing, review: toReview })
  return (
    <CaminoScope>
      <div className="cm-page cm-page--camino cm-page--understood">
        <p className="cm-eyebrow">{l.eyebrow}</p>
        <h1 className="cm-h1">{l.titleBefore}<em>{l.titleEm}</em>{l.titleAfter}</h1>
        {read.status === 'loading' && <StateMessage kind="loading" title={l.loading} />}
        {read.status === 'error' && <StateMessage kind="error" title={l.loadErrorTitle} actions={<CaminoButton onClick={reload}>{l.retry}</CaminoButton>}>{l.loadErrorBody}</StateMessage>}
        {empty && <StateMessage kind="info" title={l.emptyTitle} actions={<CaminoButton to={UPLOAD_PATH}>{l.emptyAction}</CaminoButton>}>{l.emptyBody}</StateMessage>}
        {read.status === 'ready' && !empty && <>
          <p className="cm-lede">{l.lede}</p>
          <div className="cm-flow" aria-hidden="true">
            <span className="cm-chip cm-chip--now">{l.flowReview}</span><span className="cm-flow__ar">→</span>
            <span className="cm-chip cm-chip--ok">{l.flowConfirmed}</span><span className="cm-flow__ar">→</span>
            <span className="cm-chip">{l.flowNext}</span>
          </div>
          <div className="cm-add">
            {!adding && <button ref={addButton} type="button" className="cm-btn cm-btn--s" disabled={saving || problem === 'changed'} onClick={() => { setAdded(null); setAdding(true) }}>{l.addButton}</button>}
          </div>
          {adding && <NewExperienceForm l={l} onAdded={onAdded} onClose={closeAdd} />}
          {added && <div className="cm-add"><p role="status">{l.addedLive.replace('{role}', added.role)}</p><CaminoButton variant="secondary" to="/app/talk">{l.addedTell}</CaminoButton></div>}
          {saving && <StateMessage kind="info" title={l.savingTitle}>{l.savingBody}</StateMessage>}
          {savedNone && <StateMessage kind="saved">{l.savedNone}</StateMessage>}
          {problem === 'changed' && <StateMessage kind="error" title={l.changedTitle} actions={<CaminoButton onClick={reload}>{l.changedAction}</CaminoButton>}>{l.changedBody}</StateMessage>}
          {problem && problem !== 'changed' && <StateMessage kind="error" title={l.saveErrorTitle} actions={problem === 'error' ? <CaminoButton variant="secondary" disabled={saving} onClick={() => void go()}>{l.retry}</CaminoButton> : undefined}>
            {problem === 'contact' ? l.contactBody : problem === 'duplicate' ? l.duplicateBody : l.saveErrorBody}
          </StateMessage>}
          {noLinesYet && <p className="cm-item__origin cm-lines__note">{l.noLinesYet} <Link to={UPLOAD_PATH}>{l.noLinesAction}</Link></p>}
          <ul className="cm-card cm-items" ref={addedItem}>
            {topLevel.map(fact => {
              const lines = fact.kind === 'experience' ? linesOf(fact.id) : []
              const pending = lines.some(line => shownFact(line, decisions[line.id]).status === 'suggested')
              return <Item key={`${fact.id}-${fact.version}`} l={l} fact={fact} decision={decisions[fact.id]} editing={editing.has(fact.id)} disabled={saving || problem === 'changed'}
                onDecide={decision => decide(fact.id, decision)} onEdit={open => edit(fact.id, open)}>
                {lines.length > 0 && <div className="cm-lines">
                  <p className="cm-lines__title">{l.linesTitle}</p>
                  <p className="cm-item__origin">{l.linesNote}</p>
                  {pending && <div className="cm-actions cm-actions--item"><CaminoButton variant="secondary" disabled={saving || problem === 'changed'} aria-label={`${l.confirmLines}: ${mainText(fact.kind, fact.value)}`} onClick={() => confirmLines(fact.id)}>{l.confirmLines}</CaminoButton></div>}
                  <ul className="cm-items cm-items--lines" aria-label={`${l.linesTitle}: ${mainText(fact.kind, fact.value)}`}>
                    {lines.map(line => <Item key={`${line.id}-${line.version}`} l={l} fact={line} decision={decisions[line.id]} editing={editing.has(line.id)} disabled={saving || problem === 'changed'}
                      onDecide={decision => decide(line.id, decision)} onEdit={open => edit(line.id, open)} />)}
                  </ul>
                </div>}
              </Item>
            })}
          </ul>
          {problem !== 'changed' && <div className="cm-bottom">
            {!saving && <>
              <span className="cm-bottom__info" role="status">{info}</span>
              <CaminoButton to={RESUMES_PATH} variant="secondary">{l.back}</CaminoButton>
            </>}
            <CaminoButton busy={saving} disabled={blocked} onClick={() => void go()}>{saving ? l.savingButton : l.next}</CaminoButton>
          </div>}
        </>}
      </div>
    </CaminoScope>
  )
}

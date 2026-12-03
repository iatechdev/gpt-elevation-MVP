import './register'
import { useEffect, useRef, useState } from 'react'
import { Banner, Button, Card, TextAreaField } from '../cartografia'
import { contextRequest, ContextError, emptyContext, type ContextSnapshot } from '../context/participantContext'
import { useLanguage } from '../i18n/useLanguage'
import { Notice } from '../space/PersonScreen'
import { registerEvidenceGuard } from './navigationGuard'
import { readEvidenceToken } from './session'

type Editor = {
  phase: 'ready' | 'saving' | 'saved' | 'save_error' | 'conflict' | 'comparing' | 'compare_error' | 'compared'
  snapshot: ContextSnapshot
  draft: string
}
type State = { phase: 'loading' | 'load_error' } | Editor

const statusKeys: Partial<Record<State['phase'], string>> = {
  loading: 'goal_loading', comparing: 'goal_loading', saving: 'goal_saving', saved: 'goal_saved',
}
const savedGoal = (snapshot: ContextSnapshot) => snapshot.context?.careerGoal ?? ''
const isCurrent = (token: string, signal: AbortSignal) => !signal.aborted && readEvidenceToken() === token

export function CareerGoalCard({ token }: { token: string }) {
  const { t } = useLanguage()
  const copy = (key: string) => t(`evidence.${key}`)
  const [state, setState] = useState<State>({ phase: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const session = useRef<AbortController | null>(null)
  const notice = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    session.current = controller
    void contextRequest(undefined, token, signal).then(snapshot => {
      if (isCurrent(token, signal)) setState({ phase: 'ready', snapshot, draft: savedGoal(snapshot) })
    }).catch(() => {
      if (isCurrent(token, signal)) setState({ phase: 'load_error' })
    })
    return () => controller.abort()
  }, [attempt, token])

  const editor = 'snapshot' in state ? state : undefined
  const dirty = !!editor && editor.draft.trim() !== savedGoal(editor.snapshot)
  const busy = state.phase === 'saving' || state.phase === 'comparing'
  const leaveMessage = copy('goal_leave')
  useEffect(() => {
    if (!dirty && !busy) return
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', beforeUnload)
    const unregister = registerEvidenceGuard(() => busy || !window.confirm(leaveMessage))
    return () => { unregister(); window.removeEventListener('beforeunload', beforeUnload) }
  }, [busy, dirty, leaveMessage])

  useEffect(() => { notice.current?.focus() }, [state.phase])

  async function save(current: Editor) {
    const signal = session.current?.signal
    if (!signal || !isCurrent(token, signal)) return
    const { snapshot, draft } = current
    setState({ ...current, phase: 'saving' })
    try {
      const result = await contextRequest({
        schemaVersion: 2,
        expectedVersion: snapshot.version,
        action: 'save_draft',
        context: { ...(snapshot.context ?? emptyContext), careerGoal: draft.trim() || null },
      }, token, signal)
      if (result.version !== snapshot.version + 1 || !result.context) throw new ContextError(503)
      if (isCurrent(token, signal)) setState({ phase: 'saved', snapshot: result, draft: savedGoal(result) })
    } catch (error) {
      const conflict = error instanceof ContextError && (error.status === 409 || error.code === 'schema_outdated')
      if (isCurrent(token, signal)) setState({ ...current, phase: conflict ? 'conflict' : 'save_error' })
    }
  }

  async function compare(current: Editor) {
    const signal = session.current?.signal
    if (!signal || !isCurrent(token, signal)) return
    setState({ ...current, phase: 'comparing' })
    try {
      const snapshot = await contextRequest(undefined, token, signal)
      if (isCurrent(token, signal)) setState({ ...current, snapshot, phase: 'compared' })
    } catch {
      if (isCurrent(token, signal)) setState({ ...current, phase: 'compare_error' })
    }
  }

  const needsComparison = state.phase === 'conflict' || state.phase === 'compare_error'
  const canSave = !!editor && dirty && !busy && !needsComparison
  const statusKey = statusKeys[state.phase]

  return <Card className="pg-card">
    <h2>{copy('goal_card')}</h2>
    <Notice text={statusKey ? copy(statusKey) : ''} />
    {state.phase === 'load_error' && <div ref={notice} className="pg-focus" tabIndex={-1}>
      <Banner kind="error" title={copy('goal_load_error')}>
        <Button variant="ghost" onClick={() => { setState({ phase: 'loading' }); setAttempt(value => value + 1) }}>{copy('retry')}</Button>
      </Banner>
    </div>}
    {editor && <form className="pg-form" onSubmit={event => { event.preventDefault(); if (canSave) void save(editor) }}>
      {state.phase === 'save_error' && <div ref={notice} className="pg-focus" tabIndex={-1}>
        <Banner kind="error" title={copy('goal_save_error')} />
      </div>}
      {needsComparison && <div ref={notice} className="pg-focus" tabIndex={-1}>
        <Banner kind="error" title={copy(state.phase === 'conflict' ? 'goal_conflict' : 'goal_compare_error')}>
          <Button variant="ghost" onClick={() => void compare(editor)}>{copy('goal_compare')}</Button>
        </Banner>
      </div>}
      {state.phase === 'compared' && <div ref={notice} className="pg-focus" tabIndex={-1}>
        <Banner title={copy('goal_current')}><p>{savedGoal(editor.snapshot) || copy('goal_unset')}</p></Banner>
      </div>}
      <TextAreaField
        label={copy('goal_label')} hint={copy('goal_hint')} name="careerGoal"
        rows={2} maxLength={500} value={editor.draft} readOnly={busy}
        onChange={event => setState({ ...editor, draft: event.target.value, phase: editor.phase === 'saved' || editor.phase === 'save_error' ? 'ready' : editor.phase })}
      />
      <div className="pg-actions"><Button type="submit" disabled={!canSave}>{copy('goal_save')}</Button></div>
    </form>}
  </Card>
}

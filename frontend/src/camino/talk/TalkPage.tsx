// ES-469: paso 2 «Hablar» (diseño aprobado en ES-466, pantalla 4). La conversación usa el chat de siempre en modo `guided`: mismo envío idempotente, mismo detector de crisis,
// historial propio. Cuándo se puede ofrecer el mapa lo decide el servidor (`ready`); la pantalla no sabe por qué no.
import { PrivacyDetailsLink } from '../../legal/PrivacyDetailsLink.tsx'
import { useCallback, useEffect, useRef, useState } from 'react'
import { CaminoButton, CaminoScope, StateMessage } from '../components'
import { MAP_BUILD_ROUTE, REVIEW_ROUTE, STEP_ROUTES } from '../caminoApi'
import { mainText } from '../understood/understoodLogic'
import { useLanguage } from '../../i18n/useLanguage'
import { SpaceError } from '../../space/api'
import { useSpaceToken } from '../../space/hooks'
import { usePersonalChat } from '../../space/usePersonalChat'
import { copy as spaceCopy } from '../../space/copy'
import { readTalk, saveTalkPlan, saveTalkSummary, talkAction, type PlanInput, type SummaryState, type TalkFact, type TalkPlan } from './talkApi'
import { talkCopy } from './talkCopy'
import { talkPlanCopy } from './talkPlanCopy'
import { PlanBar, PlanSetup } from './TalkPlanParts'
import { TalkSummaryActions, type SaveSummary } from './TalkSummaryActions'
import { talkSummaryCopy } from './talkSummaryCopy'
import type { SavePlan } from './talkPlanLogic'
import './talk.css'

type ActionState = { status: 'idle' } | { status: 'busy'; action: 'start' | 'skip' } | { status: 'error'; action: 'start' | 'skip'; code: string }

export function TalkPage() {
  const { lang } = useLanguage(); const l = talkCopy[lang === 'en' ? 'en' : 'es']
  const token = useSpaceToken()
  const [facts, setFacts] = useState<TalkFact[]>([])
  const [ready, setReady] = useState(false)
  const [count, setCount] = useState<{ answers: number; max: number } | null>(null) // ES-526: «n de 12»
  const [skips, setSkips] = useState<{ n: number; max: number } | null>(null) // ES-529: «Saltar» se desactiva con lo que dice el servidor, también tras recargar
  const [focus, setFocus] = useState<{ index: number; total: number } | null>(null) // ES-533: «Experiencia k de n»
  const [plan, setPlan] = useState<TalkPlan | null>(null) // ES-540: objetivo y contexto elegidos (null: sin elegir, o conversación de antes)
  const [suggestedId, setSuggestedId] = useState<number | null>(null)
  const [unavailable, setUnavailable] = useState(false) // QA2-540-E1: la experiencia elegida ya no está disponible; el servidor no envía historial a la IA hasta que la persona elija otra
  const [reviewed, setReviewed] = useState<Record<number, SummaryState>>({}) // ES-542: lo último que la persona hizo con cada resumen, hasta que la pantalla relee del servidor
  const [keepExploring, setKeepExploring] = useState(false) // ES-540: «Seguir explorando» oculta el aviso de «ya puedes revisar»; no cambia nada más
  const [directions, setDirections] = useState(false) // ES-533: tope o reserva alcanzado y con capacidades confirmadas
  const load = useCallback(async (session: string) => {
    const talk = await readTalk(session)
    setFacts(talk.facts); setReady(talk.ready)
    setCount(talk.answers !== null && talk.maxAnswers ? { answers: talk.answers, max: talk.maxAnswers } : null)
    setSkips(talk.skips !== null && talk.maxSkips ? { n: talk.skips, max: talk.maxSkips } : null)
    setPlan(talk.plan); setSuggestedId(talk.suggestedFactId); setUnavailable(talk.contextUnavailable)
    setFocus(talk.focus); setDirections(talk.limited && talk.skillsConfirmed >= 1)
    return talk.messages
  }, [])
  const chat = usePersonalChat(lang, true, 'guided', load)
  const { messages, loaded, reload } = chat
  const [loadFailed, setLoadFailed] = useState(false)
  useEffect(() => {
    if (loaded) return
    const timer = window.setTimeout(() => setLoadFailed(true), 15000)
    return () => window.clearTimeout(timer)
  }, [loaded])
  const retryLoad = () => { setLoadFailed(false); void reload().catch(() => setLoadFailed(true)) }

  const [action, setAction] = useState<ActionState>({ status: 'idle' })
  const lock = useRef(false)
  const run = useCallback(async (which: 'start' | 'skip') => {
    if (lock.current) return
    lock.current = true; setAction({ status: 'busy', action: which })
    try {
      await talkAction(token, which, lang)
      await reload()
      setAction({ status: 'idle' })
    } catch (error) {
      await reload().catch(() => {}) // si la respuesta se perdió pero el servidor sí contestó, la pregunta ya está en el historial
      setAction({ status: 'error', action: which, code: error instanceof SpaceError ? error.code : '' })
    } finally { lock.current = false }
  }, [token, lang, reload])

  const started = useRef(false)
  // ES-540: la primera pregunta espera a que la persona elija objetivo y contexto; una conversación ya empezada (con mensajes) sigue sin pedirle nada.
  const planChosen = plan?.contextKind != null
  const needsStart = loaded && facts.length > 0 && messages.length === 0 && !chat.intent && !chat.expired && planChosen
  useEffect(() => {
    if (!needsStart || started.current) return
    started.current = true
    void run('start')
  }, [needsStart, run])

  const last = useRef<HTMLDivElement>(null)
  const shown = messages.length + (chat.intent ? 1 : 0)
  const previous = useRef(0)
  useEffect(() => {
    if (previous.current > 0 && shown > previous.current) last.current?.scrollIntoView({ block: 'nearest' })
    previous.current = shown
  }, [shown])

  const field = useRef<HTMLTextAreaElement>(null); const refocus = useRef(false)
  const busy = chat.busy || action.status === 'busy'
  useEffect(() => { if (!busy && refocus.current) { refocus.current = false; field.current?.focus() } }, [busy])

  const code = action.status === 'error' ? action.code : chat.intent ? chat.failure : ''
  // ES-478: «no disponible» solo si fue el arranque de la conversación el que lo dijo; un envío rechazado después no quita la caja (la persona debe poder pedir ayuda).
  const off = action.status === 'error' && action.code === 'ai_budget_not_configured'
  const blocked = (loaded && facts.length === 0) || code === 'nothing_confirmed'
  const atLimit = count !== null && count.answers >= count.max // ES-526: al tope el servidor ya no llama a la IA; la caja se cierra y la salida es el mapa
  const skipsOut = skips !== null && skips.n >= skips.max
  const locked = busy || !loaded // ES-478: un envío anterior sin confirmar NO cierra la caja
  const p = talkPlanCopy[lang === 'en' ? 'en' : 'es']
  const jobs = facts.filter(fact => fact.kind === 'experience')
  const savePlan: SavePlan = useCallback(async (input: PlanInput) => saveTalkPlan(token, input, lang === 'en' ? 'en' : 'es'), [token, lang])
  const sc = talkSummaryCopy[lang === 'en' ? 'en' : 'es']
  const saveSummary: SaveSummary = useCallback(async (messageId, input) => saveTalkSummary(token, messageId, input, lang === 'en' ? 'en' : 'es'), [token, lang])
  const setupNeeded = messages.length === 0 && !chat.intent && !planChosen && action.status === 'idle'
  const submit = () => {
    if (locked || !chat.input.trim()) return
    refocus.current = true; setAction({ status: 'idle' }); void chat.send()
  }
  const pendingShown = chat.intent && (chat.sentBase === null || messages.length <= chat.sentBase)

  return (
    <CaminoScope>
      <div className="cm-page cm-page--camino cm-page--talk">
        <p className="cm-eyebrow">{l.eyebrow}</p>
        <h1 className="cm-h1">{l.titleBefore}<em>{l.titleEm}</em></h1>
        <div className={!loaded && !loadFailed && !chat.notice && !chat.expired ? 'cm-talk-body cm-talk-body--loading' : 'cm-talk-body'}>{/* ES-541: mientras carga se reserva la altura de la conversación para que el aviso de riesgo y la línea de privacidad no bajen ~160 px al llegar */}
        {chat.expired ? <StateMessage kind="error" title={spaceCopy[lang === 'en' ? 'en' : 'es'].session} actions={<CaminoButton to="/login">{spaceCopy[lang === 'en' ? 'en' : 'es'].login}</CaminoButton>} />
          : !loaded ? (loadFailed || chat.notice
            ? <StateMessage kind="error" title={l.loadErrorTitle} actions={<CaminoButton onClick={retryLoad}>{l.retry}</CaminoButton>}>{l.loadErrorBody}</StateMessage>
            : <StateMessage kind="loading" title={l.loading} />)
          : blocked ? <>
            {/* Si el último envío recibió respuesta sin IA (nota de ayuda por riesgo), se ve aunque ya no quede nada confirmado. */}
            {chat.announcement && <div className="cm-chat" role="log" aria-live="polite" aria-label={l.conversation}><div className="cm-bubble"><span className="cm-bubble__who">{l.ai}</span><p>{chat.announcement}</p></div></div>}
            <StateMessage kind="off" title={l.blockedTitle} actions={<CaminoButton to={REVIEW_ROUTE}>{l.toReview}</CaminoButton>}>{l.blockedBody}</StateMessage>
          </>
          : off ? <StateMessage kind="off" title={l.offTitle}>{l.offBody}</StateMessage>
          : <>
            <details className="cm-why"><summary>{l.howTitle}</summary><p>{l.howBody}</p></details>
            <details className="cm-why"><summary>{facts.length === 1 ? l.usesOne : l.usesMany.replace('{n}', String(facts.length))}</summary>
              <ul>{facts.map(fact => <li key={fact.id}>{mainText(fact.kind, fact.value)}</li>)}</ul>
              <p className="cm-why__note">{l.usesNote}</p>
            </details>
            {setupNeeded ? <PlanSetup p={p} jobs={jobs} suggestedId={suggestedId} plan={plan} save={savePlan} onSaved={setPlan} />
            : messages.length === 0 && !chat.intent && action.status !== 'error' ? <StateMessage kind="loading" title={l.starting} /> : <>
              <PlanBar p={p} unavailable={unavailable} jobs={jobs} suggestedId={suggestedId} plan={plan} hasAnswers={(count?.answers ?? 0) > 0} save={savePlan} onSaved={next => { setPlan(next); setUnavailable(false); void reload().catch(() => undefined) }} />
              <div className="cm-chat" role="log" aria-live="polite" aria-label={l.conversation}>
                {messages.map((message, index) => (
                  <div key={index} className={message.role === 'user' ? 'cm-bubble cm-bubble--me' : 'cm-bubble'}>
                    <span className="cm-bubble__who">{message.role === 'user' ? l.you : l.ai}</span><p id={message.summary ? `cm-sum-${message.summary.messageId}` : undefined}>{message.text}</p>
                    {message.summary && <TalkSummaryActions c={sc} summary={reviewed[message.summary.messageId] ?? message.summary} describedBy={`cm-sum-${message.summary.messageId}`} save={saveSummary} onSaved={next => setReviewed(current => ({ ...current, [next.messageId]: next }))} />}
                  </div>
                ))}
                {pendingShown && <div className="cm-bubble cm-bubble--me"><span className="cm-bubble__who">{l.you}</span><p>{chat.intent!.message}</p></div>}
                <div ref={last} />
              </div>
              {busy && <StateMessage kind="info" title={l.thinking} />}
              {!busy && chat.intent && (chat.failure === 'provider_unavailable'
                ? <StateMessage kind="error" title={l.aiErrorTitle} actions={<CaminoButton onClick={() => void chat.retry()}>{l.askAgain}</CaminoButton>}>{l.aiErrorBody}</StateMessage>
                : <StateMessage kind="error" title={chat.alert ? chat.notice : l.unknownTitle} actions={chat.alert ? undefined : <><CaminoButton onClick={() => void chat.check()}>{l.check}</CaminoButton>{chat.retryable && <CaminoButton variant="secondary" onClick={() => void chat.retry()}>{l.retry}</CaminoButton>}</>}>{chat.alert ? undefined : l.unknownBody}</StateMessage>)}
              {!busy && !chat.intent && action.status === 'error' && <StateMessage kind="error" title={l.aiErrorTitle} actions={<CaminoButton onClick={() => void run(action.action)}>{l.askAgain}</CaminoButton>}>{l.actionErrorBody}</StateMessage>}
              {ready && !keepExploring && !busy && !chat.intent && <StateMessage kind="saved" title={p.readyTitle} actions={<><CaminoButton to={MAP_BUILD_ROUTE}>{p.review}</CaminoButton><CaminoButton variant="secondary" onClick={() => { setKeepExploring(true); field.current?.focus() }}>{p.keep}</CaminoButton></>}>{p.readyBody}</StateMessage>}
              <form onSubmit={event => { event.preventDefault(); submit() }}>
                <div className="cm-field">
                  <label htmlFor="cm-talk-answer">{l.answer}</label>
                  <div className="cm-composer">
                    <textarea id="cm-talk-answer" ref={field} className="cm-input" rows={2} maxLength={4000} value={chat.input} disabled={locked || atLimit} onChange={event => chat.setInput(event.target.value)} />
                    <CaminoButton type="submit" variant={ready ? 'secondary' : 'primary'} disabled={locked || atLimit || !chat.input.trim()}>{l.send}</CaminoButton>
                  </div>
                  {focus && !atLimit && <p className="cm-field__hint" aria-live="polite">{l.focus.replace('{k}', String(focus.index)).replace('{n}', String(focus.total))}</p>}
                  {count && <p className="cm-field__hint" aria-live="polite">{atLimit ? l.limitReached : l.counter.replace('{n}', String(count.answers)).replace('{max}', String(count.max))}</p>}
                </div>
              </form>
              {directions && !busy && <div className="cm-actions"><CaminoButton to={STEP_ROUTES.direction}>{l.toDirections}</CaminoButton></div>}
              <div className="cm-actions">
                <CaminoButton variant="secondary" disabled={locked || skipsOut} aria-describedby={skipsOut ? 'cm-talk-skips' : undefined} onClick={() => { refocus.current = true; void run('skip') }}>{l.skip}</CaminoButton>
                <CaminoButton variant="quiet" to="/app/camino">{l.pause}</CaminoButton>
              </div>
              {skipsOut && <p id="cm-talk-skips" className="cm-field__hint">{l.skipsReached}</p>}
            </>}
          </>}
        </div>
        <p className="cm-risk">{l.risk}</p>
        <PrivacyDetailsLink className="cm-why__note" />{/* ES-541: al final, fuera de lo que se mueve al cargar (CLS a 390 px); siempre visible, también si la carga falla */}
      </div>
    </CaminoScope>
  )
}

// ES-513: «Dirección» (paso 4 de 5, entre «Mapa» y «Entrega»). La IA sugiere 2 o 3 direcciones hacia dónde apuntar la hoja de vida, solo con lo que la persona dijo en «Hablar»
// y las capacidades que confirmó. Son sugerencias, no un resultado: la persona elige una o sigue sin dirección (Entrega espera esa decisión). La IA solo se llama cuando la persona
// lo pide y con el permiso `insights_chat` vigente; abrir la pantalla nunca llama a la IA. Una sola petición a la vez.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { CaminoButton, CaminoScope, StateMessage } from '../../camino/components'
import { STEP_ROUTES } from '../../camino/caminoApi'
import { useLanguage } from '../../i18n/useLanguage'
import { grantPermission } from '../armar/armarConsent'
import { renewalText } from '../limitReset.ts'
import { askDirecciones, chooseDireccion, confirmDireccion, discardDireccion, DireccionError, newRequestId, readDirecciones, skipDirecciones, type Direccion, type DireccionFailure, type DireccionState } from './direccionApi'
import { direccionCopy, type DireccionCopy } from './direccionCopy'
import '../backings/backings.css'
import './direccion.css'

const readToken = () => { try { return localStorage.getItem('elevation_token') ?? '' } catch { return '' } }
const backend = import.meta.env?.VITE_BACKEND_URL || ''
const opts = () => ({ baseUrl: backend, token: readToken() })

const dateOf = (iso: string | null, lang: 'es' | 'en') => { const d = iso ? new Date(iso) : null; return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' }) : '' }

const answersText = (template: string, n: number, min: number, lang: 'es' | 'en') =>
  template.replace('{min}', String(min)).replace('{n}', lang === 'es' ? `${n} ${n === 1 ? 'respuesta' : 'respuestas'}` : `${n} ${n === 1 ? 'answer' : 'answers'}`)

function Card({ c, lang, item, index, chosen, busy, onPick, onDismiss }: { c: DireccionCopy; lang: 'es' | 'en'; item: Direccion; index: number; chosen: boolean; busy: boolean; onPick: () => void; onDismiss: () => void }) {
  const id = `dr-${index}`
  // ES-559: el estado va en texto (nunca solo color): elegida, confirmada con su fecha o requiere revisión.
  const statusText = item.status === 'confirmed' ? c.stConfirmed.replace('{date}', dateOf(item.confirmedAt, lang)) : item.status === 'needs_review' ? c.stReview : chosen ? c.picked : ''
  return (
    <article className={`cm-card dr-card${chosen ? ' is-chosen' : ''}`} aria-labelledby={id}>
      <p className="cm-eyebrow">{c.dir} {index + 1}{statusText ? ` · ${statusText}` : ''}</p>
      <h2 className="bk-h2" id={id}>{item.title}</h2>
      <p className="dr-k">{c.why}</p><p className="dr-p">{item.why}</p>
      <p className="dr-k">{c.said}</p>
      {item.quotes.map((quote, i) => <blockquote className="bk-quote" key={i}>“{quote}”</blockquote>)}
      {item.skills.length > 0 && <><p className="dr-k">{c.skills}</p><ul className="cm-chips">{item.skills.map(skill => <li className="cm-chip" key={skill.skillKey}>{skill.label[lang] ?? skill.label.es ?? skill.label.en ?? skill.skillKey}</li>)}</ul></>}
      <div className="cm-actions">
        <CaminoButton variant={chosen ? 'secondary' : 'primary'} onClick={onPick} disabled={busy} aria-pressed={chosen}>{chosen ? c.unpick : c.pick}</CaminoButton>
        {!chosen && <CaminoButton variant="quiet" onClick={onDismiss} disabled={busy}>{c.notMe}</CaminoButton>}
      </div>
    </article>
  )
}

export function DireccionPage() {
  const { lang: appLang } = useLanguage(); const lang = appLang === 'en' ? 'en' : 'es'; const c = direccionCopy[lang]
  const navigate = useNavigate()
  const [data, setData] = useState<DireccionState | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'consenting' | 'asking' | 'saving'>('idle')
  const [failure, setFailure] = useState<DireccionFailure | null>(null)
  const [resetsAt, setResetsAt] = useState<string | null>(null) // fecha de renovación del límite, solo si el servidor la mandó
  const [granted, setGranted] = useState(false) // acaba de autorizar en esta pantalla
  const [confirmFail, setConfirmFail] = useState<'retry' | 'changed' | null>(null) // ES-539 (O589-2): fallo al CONFIRMAR; su «Reintentar» repite la confirmación, nunca pide sugerencias con IA
  const [confirmed, setConfirmed] = useState(false) // ES-539: acaba de confirmar la dirección en esta pantalla
  const [actFail, setActFail] = useState(false) // ES-559: falló guardar un «No me representa» / «Recuperar»; la elección sigue igual
  const alive = useRef(true); const busy = useRef(false); const requestId = useRef<string | null>(null); const first = useRef(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const load = useCallback(async () => {
    setLoadFailed(false)
    try { const next = await readDirecciones(opts()); if (alive.current) setData(next) } catch { if (alive.current) setLoadFailed(true) }
  }, [])
  useEffect(() => { if (first.current) return; first.current = true; void load() }, [load])

  const ask = useCallback(async (force: boolean) => {
    if (busy.current) return // una sola petición a la vez: un doble clic no gasta presupuesto dos veces
    busy.current = true; setFailure(null); setPhase('asking')
    requestId.current = requestId.current ?? newRequestId()
    try {
      const next = await askDirecciones(opts(), { requestId: requestId.current, locale: lang, force })
      requestId.current = null
      if (alive.current) setData(next)
    } catch (error) {
      const kind = error instanceof DireccionError ? error.kind : 'error'
      if (kind !== 'network' && kind !== 'provider' && kind !== 'error' && kind !== 'unavailable') requestId.current = null // un reintento tras corte o fallo reutiliza el mismo requestId
      if (alive.current) { setFailure(kind); setResetsAt(error instanceof DireccionError ? error.resetsAt : null); if (kind === 'gone' || kind === 'consent') await load() }
    } finally { busy.current = false; if (alive.current) setPhase('idle') }
  }, [lang, load])

  const authorize = async () => {
    if (busy.current) return
    setPhase('consenting'); setFailure(null)
    try { await grantPermission(opts()); if (!alive.current) return; setGranted(true); setData(current => (current ? { ...current, consent: true } : current)); void ask(false) }
    catch { if (alive.current) { setFailure('error'); setPhase('idle') } }
  }

  // 403 (permiso retirado) conserva su aviso; 409/404 = la elegida cambió o ya no existe (otra pestaña); lo demás = reintentar la confirmación.
  const confirmFailed = (error: unknown) => {
    const kind = error instanceof DireccionError ? error.kind : 'error'
    if (kind === 'consent') setFailure(kind)
    else setConfirmFail(kind === 'busy' || kind === 'not_found' ? 'changed' : 'retry')
  }
  const confirmChosen = async () => {
    if (busy.current || !data?.chosenId) return
    busy.current = true; setPhase('saving'); setFailure(null); setConfirmFail(null)
    try { await confirmDireccion(opts(), data.chosenId); if (alive.current) { setConfirmed(true); setData({ ...data, state: 'ready' }); await load() } }
    catch (error) { if (alive.current) confirmFailed(error) }
    finally { busy.current = false; if (alive.current) setPhase('idle') }
  }

  // ES-559: «No me representa» se guarda (con fecha) y sobrevive a recargar; «Recuperar» lo deshace. Sin IA; si falla, la elección sigue igual.
  const setDiscard = async (item: Direccion, discarded: boolean) => {
    if (busy.current || !data) return
    busy.current = true; setPhase('saving'); setActFail(false)
    try {
      const at = await discardDireccion(opts(), item.id, discarded)
      if (alive.current) setData(current => (current ? { ...current, directions: current.directions.map(d => (d.id === item.id ? { ...d, status: discarded ? 'discarded' : 'draft', discardedAt: discarded ? at : null } : d)) } : current))
    } catch { if (alive.current) setActFail(true) }
    finally { busy.current = false; if (alive.current) setPhase('idle') }
  }

  const skip = async () => {
    if (busy.current) return
    busy.current = true; setPhase('saving'); setFailure(null)
    try { await skipDirecciones(opts()); if (alive.current) navigate(STEP_ROUTES.delivery) }
    catch (error) { if (alive.current) { setFailure(error instanceof DireccionError ? error.kind : 'error'); setPhase('idle') } }
    finally { busy.current = false }
  }

  const pick = async (item: Direccion) => {
    if (busy.current || !data) return
    busy.current = true; setPhase('saving'); setFailure(null); setConfirmFail(null)
    try {
      const result = await chooseDireccion(opts(), data.chosenId === item.id ? null : item.id)
      // ES-539: elegir una dirección es mirar lo de ahora: si estaba «por revisar», quedar elegida la confirma (sin IA).
      const review = data.state === 'for_review' && data.consent && result.chosenId !== null
      let state = data.state
      if (review) { try { await confirmDireccion(opts(), result.chosenId as string); state = 'ready' } catch (error) { if (alive.current) confirmFailed(error) } } // la elección ya quedó guardada: solo falló confirmarla
      if (alive.current) { setConfirmed(false); setData({ ...data, chosenId: result.chosenId, decided: result.decided, state }); await load() } // ES-559: estados y fechas salen del servidor
    } catch (error) { if (alive.current) setFailure(error instanceof DireccionError ? error.kind : 'error') }
    finally { busy.current = false; if (alive.current) setPhase('idle') }
  }

  // Foco en el aviso cuando cambia lo que se ve (error, permiso, resultado); no en la primera carga.
  const shown = loadFailed ? 'load' : !data ? 'loading' : phase === 'asking' ? 'asking' : failure ?? `${data.consent}-${data.state}-${data.decided}-${data.chosenId ?? ''}-${confirmed}`
  const lastShown = useRef(shown)
  useEffect(() => { if (lastShown.current !== shown && lastShown.current !== 'loading') box.current?.focus(); lastShown.current = shown }, [shown])

  const toDelivery = (variant: 'primary' | 'secondary' | 'quiet' = 'primary') => <CaminoButton variant={variant} to={STEP_ROUTES.delivery}>{c.toDelivery}</CaminoButton>
  const skipButton = (label = c.notNow) => <CaminoButton variant="quiet" onClick={() => void skip()} busy={phase === 'saving'}>{label}</CaminoButton>
  const askButton = (label: string, force = false) => <CaminoButton onClick={() => void ask(force)}>{label}</CaminoButton>
  const toMap = <CaminoButton to={STEP_ROUTES.map}>{c.toMap}</CaminoButton>
  const toTalk = <CaminoButton to={STEP_ROUTES.talk}>{c.toTalk}</CaminoButton>

  let body: ReactNode
  if (loadFailed) body = <StateMessage kind="error" title={c.netT} actions={<CaminoButton onClick={() => void load()}>{c.retry}</CaminoButton>}>{c.netB}</StateMessage>
  else if (!data) body = <StateMessage kind="loading" title={c.working} />
  else if (phase === 'asking') body = <>
    {granted && <StateMessage kind="saved">{c.granted}</StateMessage>}
    <StateMessage kind="loading" title={c.working}>{c.workingNote}</StateMessage>
  </>
  else {
    const list = data.directions.filter(item => item.status !== 'discarded')
    const discardedList = data.directions.filter(item => item.status === 'discarded')
    const chosen = list.find(item => item.id === data.chosenId) ?? null
    const stale = chosen !== null && data.state === 'for_review' && data.consent // ES-539: la elegida se hizo con entradas que ya cambiaron
    // ES-559: qué cambió desde que la elegiste, con enlace a la etapa que hay que revisar. Solo conteos y etiquetas del catálogo; sin IA.
    const ch = data.changes
    const skillNames = (items: { skillKey: string; label: { es?: string; en?: string } }[]) => items.map(skill => skill.label[lang] ?? skill.label.es ?? skill.label.en ?? skill.skillKey).join(', ')
    const changes = stale && ch && (ch.links.talk || ch.links.map)
      ? <section className="cm-card dr-changes" aria-labelledby="dr-chg"><h2 className="bk-h2" id="dr-chg">{c.chgT}</h2><ul className="dr-points">
        {ch.links.talk && <li>{c.chgAns(ch.answers.added, ch.answers.edited, ch.answers.removed)} <CaminoButton variant="quiet" to={STEP_ROUTES.talk}>{c.goTalk}</CaminoButton></li>}
        {ch.links.map && <li>{c.chgMap(skillNames(ch.capacities.added), skillNames(ch.capacities.removed))} <CaminoButton variant="quiet" to={STEP_ROUTES.map}>{c.goMap}</CaminoButton></li>}
      </ul></section>
      : null
    const fail = failure && (
      failure === 'budget' ? <StateMessage kind="error" title={c.budT} actions={<CaminoButton onClick={() => void skip()} busy={phase === 'saving'}>{c.skipBtn}</CaminoButton>}>{[c.budB, renewalText(resetsAt, lang, c.budReset)].filter(Boolean).join(' ')}</StateMessage>
      : failure === 'busy' ? <StateMessage kind="info" title={c.busyT}>{c.busyB}</StateMessage>
      : failure === 'gone' || failure === 'consent' ? <StateMessage kind="info" title={c.goneT} actions={<>{<CaminoButton onClick={() => void authorize()}>{c.allow}</CaminoButton>}{skipButton()}</>}>{c.goneB}</StateMessage>
      : failure === 'no_capacities' ? <StateMessage kind="info" title={c.nocapT} actions={<>{toMap}{skipButton()}</>}>{c.nocapB}</StateMessage>
      : failure === 'few' ? <StateMessage kind="info" title={c.fewT} actions={<>{toTalk}{skipButton()}</>}>{answersText(data.answers === 0 ? c.fewB0 : c.fewB, data.answers, data.minAnswers, lang)}</StateMessage>
      : failure === 'network' ? <StateMessage kind="error" title={c.netT} actions={askButton(c.retry, data.directions.length > 0)}>{c.netB}</StateMessage>
      : failure === 'not_found' ? <StateMessage kind="error" title={c.errT} actions={<CaminoButton onClick={() => { setFailure(null); void load() }}>{c.retry}</CaminoButton>}>{c.errB}</StateMessage>
      : <StateMessage kind="error" title={c.errT} actions={<>{data.consent && !data.decided && data.directions.length === 0 ? askButton(c.retry) : <CaminoButton onClick={() => { setFailure(null); void load() }}>{c.retry}</CaminoButton>}{skipButton()}</>}>{c.errB}</StateMessage>
    )
    if (fail && (failure === 'budget' || failure === 'busy' || failure === 'gone' || failure === 'consent' || failure === 'no_capacities' || failure === 'few' || failure === 'network' || data.directions.length === 0)) body = fail
    else if (data.directions.length > 0) body = <>
      {fail}
      {confirmFail && <StateMessage kind="error" title={confirmFail === 'changed' ? c.cfChgT : c.cfErrT} actions={confirmFail === 'changed' ? <CaminoButton onClick={() => { setConfirmFail(null); void load() }}>{c.cfReload}</CaminoButton> : <CaminoButton onClick={() => void confirmChosen()} busy={phase === 'saving'}>{c.retry}</CaminoButton>}>{confirmFail === 'changed' ? c.cfChgB : c.cfErrB}</StateMessage>}
      {stale
        ? <>
          <StateMessage kind="info" title={c.staleT} actions={<><CaminoButton onClick={() => void confirmChosen()} busy={phase === 'saving'}>{c.confirm}</CaminoButton><CaminoButton variant="secondary" onClick={() => void ask(true)}>{c.update}</CaminoButton></>}>{c.staleB}</StateMessage>
          {changes}
        </>
        : chosen
          ? <StateMessage kind="saved" title={chosen.status === 'confirmed' || confirmed ? c.confirmedT : c.pickedT} actions={<>{toDelivery()}{chosen.status === 'chosen' && <CaminoButton variant="secondary" onClick={() => void confirmChosen()} busy={phase === 'saving'}>{c.confirm}</CaminoButton>}</>}>{c.pickedB}</StateMessage>
          : data.decided && <StateMessage kind="info" title={c.skipT} actions={<>{toDelivery()}</>}>{c.skipNote}</StateMessage>}
      {data.state === 'for_review' && data.consent && !chosen && <StateMessage kind="info" title={c.reviewT} actions={askButton(c.update, true)}>{c.reviewB}</StateMessage>}
      {actFail && <StateMessage kind="error" title={c.actErr} />}
      {chosen && <p className="cm-muted">{c.diffNote}</p>}
      {list.map((item, index) => <Card key={item.id} c={c} lang={lang} item={item} index={index} chosen={item.id === data.chosenId} busy={phase === 'saving'} onPick={() => void pick(item)} onDismiss={() => void setDiscard(item, true)} />)}
      {discardedList.length > 0 && <details className="cm-card dr-disc"><summary>{c.discT.replace('{n}', String(discardedList.length))}</summary><ul className="dr-points">
        {discardedList.map(item => <li key={item.id}><b>{item.title}</b> · {c.discOn.replace('{date}', dateOf(item.discardedAt, lang))} <CaminoButton variant="quiet" onClick={() => void setDiscard(item, false)} disabled={phase === 'saving'}>{c.recover}</CaminoButton></li>)}
      </ul></details>}
      <p className="cm-muted">{c.foot}</p>
      <div className="cm-actions">
        {data.consent && data.state === 'ready' && <CaminoButton variant="secondary" onClick={() => void ask(true)}>{c.askAgain}</CaminoButton>}
        {!data.decided && skipButton(c.skipBtn)}
        {data.decided && !chosen && null}
      </div>
    </>
    else if (data.decided && data.state === 'none') body = <StateMessage kind="info" title={c.skipT} actions={<>{toDelivery()}{data.consent && data.answers >= data.minAnswers && data.capacities > 0 ? <CaminoButton variant="secondary" onClick={() => void ask(false)}>{c.ask}</CaminoButton> : null}</>}>{c.skipNote}</StateMessage>
    else if (!data.consent) body = <>
      <StateMessage kind="info" title={c.cTitle}>{c.cRead}</StateMessage>
      <ul className="cm-why__note dr-points">{c.pts.map((text, index) => <li key={index}>{text}</li>)}</ul>
      <div className="cm-actions"><CaminoButton onClick={() => void authorize()} busy={phase === 'consenting'}>{c.allow}</CaminoButton>{skipButton()}</div>
    </>
    else if (data.answers < data.minAnswers) body = <StateMessage kind="info" title={c.fewT} actions={<>{toTalk}{skipButton()}</>}>{answersText(data.answers === 0 ? c.fewB0 : c.fewB, data.answers, data.minAnswers, lang)}</StateMessage>
    else if (data.capacities === 0) body = <StateMessage kind="info" title={c.nomapT} actions={<>{toMap}{skipButton()}</>}>{c.nomapB}</StateMessage>
    else if (data.state === 'ready') body = <StateMessage kind="info" title={c.noneT} actions={<>{toTalk}{skipButton()}</>}>{c.noneB}</StateMessage>
    else body = <>
      <StateMessage kind="info">{c.granted}</StateMessage>
      <div className="cm-actions">{askButton(c.ask)}{skipButton()}</div>
    </>
  }
  return (
    <CaminoScope>
      <div className="cm-page bk-page">
        <p className="cm-eyebrow">{c.eyebrow}</p>
        <h1 className="cm-h1">{c.title}</h1>
        <p className="cm-lede">{c.lead}</p>
        <div ref={box} tabIndex={-1} className="dr-box">{body}</div>
      </div>
    </CaminoScope>
  )
}

// ES-509: «Armar tu mapa» (paso 3). Une «Hablar» con «Confirmar respaldos»: pide el permiso de usar lo que la persona respondió, pide los respaldos a la IA y lleva a confirmarlos.
// Sin permiso (o con «Ahora no») el camino sigue sin IA y sin llamar a nada. El permiso queda dado aunque proponer falle: «Reintentar» no lo vuelve a pedir.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CaminoButton, CaminoScope, StateMessage } from '../../camino/components'
import { AI_PERMISSIONS_ROUTE, STEP_ROUTES, MAP_CONFIRM_ROUTE } from '../../camino/caminoApi'
import { useLanguage } from '../../i18n/useLanguage'
import { listPermissions, grantPermission } from './armarConsent'
import { readDraft, readSkills } from '../backings/backingsApi'
import { trackView, type Skill } from '../model'
import { renewalText } from '../limitReset.ts'
import { ArmarError, nextStep, proposeBackings, type ArmarFailure } from './armarApi'
import { armarCopy } from './armarCopy'
import '../backings/backings.css'
import './armar.css'

const readToken = () => { try { return localStorage.getItem('elevation_token') ?? '' } catch { return '' } }
const backend = import.meta.env?.VITE_BACKEND_URL || ''
const hasLevel = (skill: Skill) => (skill.backingCount ?? 0) > 0 || trackView(skill.review).level !== null || trackView(skill.self).level !== null

type View = 'checking' | 'consent' | 'saving' | 'working' | 'none' | 'later' | { error: ArmarFailure | 'consent_save'; resetsAt?: string | null }

export function ArmarPage() {
  const { lang: appLang } = useLanguage(); const lang = appLang === 'en' ? 'en' : 'es'; const c = armarCopy[lang]
  const navigate = useNavigate()
  const [view, setView] = useState<View>('checking')
  const [granted, setGranted] = useState(false) // acaba de autorizar en esta pantalla: se dice mientras arma
  const alive = useRef(true)
  const busy = useRef(false) // una sola petición a la IA a la vez: un reintento rápido no gasta presupuesto dos veces
  const first = useRef(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  // Foco: «Autorizar» al abrir el consentimiento; el aviso (error, sin permiso, permiso retirado) al aparecer.
  useEffect(() => {
    if (view === 'consent') box.current?.querySelector<HTMLButtonElement>('button')?.focus()
    else if (typeof view === 'object' || view === 'later' || view === 'none') box.current?.focus()
  }, [view])

  const propose = useCallback(async () => {
    if (busy.current) return
    busy.current = true; setView('working')
    try {
      const count = await proposeBackings({ baseUrl: backend, token: readToken(), locale: lang })
      if (!alive.current) return
      if (count > 0) navigate(MAP_CONFIRM_ROUTE, { replace: true }); else setView('none')
    } catch (error) {
      if (alive.current) setView({ error: error instanceof ArmarError ? error.kind : 'error', resetsAt: error instanceof ArmarError ? error.resetsAt : null })
    } finally { busy.current = false }
  }, [lang, navigate])

  const start = useCallback(async () => {
    setView('checking')
    try {
      const token = readToken()
      const [draft, map, permissions] = await Promise.all([readDraft(token), readSkills(token), listPermissions({ baseUrl: backend, token })])
      if (!alive.current) return
      const next = nextStep({ draftCount: draft.proposals.length, hasLevel: map.skills.some(hasLevel), consent: permissions.chat })
      if (next === 'confirm') navigate(MAP_CONFIRM_ROUTE, { replace: true })
      else if (next === 'map') navigate(STEP_ROUTES.map, { replace: true })
      else if (next === 'consent') setView('consent')
      else void propose()
    } catch { if (alive.current) setView({ error: 'network' }) }
  }, [navigate, propose])
  useEffect(() => { if (first.current) return; first.current = true; void start() }, [start])

  const authorize = async () => {
    setView('saving')
    try { await grantPermission({ baseUrl: backend, token: readToken() }); if (!alive.current) return; setGranted(true); void propose() }
    catch { if (alive.current) setView({ error: 'consent_save' }) }
  }

  const failure = typeof view === 'object' ? view.error : null
  const where = <Link to={AI_PERMISSIONS_ROUTE}>{c.where}</Link>
  const point = (text: string): ReactNode => { const [before, after] = text.split('{where}'); return after === undefined ? text : <>{before}{where}{after}</> }
  const retry = <CaminoButton onClick={() => void start()}>{c.tryAgain}</CaminoButton>
  const toMap = (label: string) => <CaminoButton variant="quiet" to={STEP_ROUTES.map}>{label}</CaminoButton>
  return (
    <CaminoScope>
      <div className="cm-page bk-page">
        <p className="cm-eyebrow">{c.eyebrow}</p>
        <h1 className="cm-h1">{c.title1} <em>{c.title2}</em></h1>
        <div ref={box} tabIndex={-1} className="ar-box">
          {view === 'checking' && <StateMessage kind="loading" title={c.checking} />}
          {(view === 'consent' || view === 'saving') && (<>
            <StateMessage kind="info" title={c.consentTitle}>{c.consentRead}</StateMessage>
            <ul className="cm-why__note ar-points">{c.points.map((text, index) => <li key={index}>{point(text)}</li>)}</ul>
            <div className="cm-actions">
              <CaminoButton onClick={() => void authorize()} busy={view === 'saving'}>{view === 'saving' ? c.authorizing : c.authorize}</CaminoButton>
              <CaminoButton variant="quiet" onClick={() => setView('later')} disabled={view === 'saving'}>{c.notNow}</CaminoButton>
            </div>
            <p className="cm-why__note">{c.later}</p>
          </>)}
          {view === 'working' && (<>
            {granted && <StateMessage kind="saved" title={c.grantedTitle}>{c.grantedBody}</StateMessage>}
            <StateMessage kind="loading" title={c.working} actions={toMap(c.backToMap)}>{c.workingNote}</StateMessage>
          </>)}
          {view === 'later' && <StateMessage kind="info" title={c.noPermTitle} actions={<><CaminoButton to={STEP_ROUTES.map}>{c.noPermGo}</CaminoButton><CaminoButton variant="secondary" onClick={() => void authorize()}>{c.authorize}</CaminoButton></>}>{c.noPermBody}</StateMessage>}
          {view === 'none' && <StateMessage kind="info" title={c.noneTitle} actions={<CaminoButton to={STEP_ROUTES.map}>{c.toMap}</CaminoButton>}>{c.noneBody}</StateMessage>}
          {failure === 'consent_save' && <StateMessage kind="error" title={c.consentErrorTitle} actions={<><CaminoButton onClick={() => void authorize()}>{c.tryAgain}</CaminoButton>{toMap(c.notNow)}</>}>{c.consentErrorBody}</StateMessage>}
          {failure === 'no_talk' && <StateMessage kind="info" title={c.noTalkTitle} actions={<CaminoButton to={STEP_ROUTES.talk}>{c.toTalk}</CaminoButton>}>{c.noTalkBody}</StateMessage>}
          {failure === 'consent' && <StateMessage kind="info" title={c.goneTitle} actions={<><CaminoButton onClick={() => void authorize()}>{c.authorize}</CaminoButton>{toMap(c.notNow)}</>}>{c.goneBody}</StateMessage>}
          {failure === 'network' && <StateMessage kind="error" title={c.netTitle} actions={<>{retry}{toMap(c.backToMap)}</>}>{c.netBody}</StateMessage>}
          {failure === 'budget' && <StateMessage kind="error" title={c.budgetTitle} actions={toMap(c.backToMap)}>{[c.budgetBody, renewalText(typeof view === 'object' ? view.resetsAt : null, lang, c.budgetReset)].filter(Boolean).join(' ')}</StateMessage>}
          {failure === 'expired' && <StateMessage kind="error" title={c.errorTitle} actions={toMap(c.backToMap)}>{c.expiredBody}</StateMessage>}
          {failure && !['consent_save', 'no_talk', 'consent', 'network', 'budget', 'expired'].includes(failure) && <StateMessage kind="error" title={c.errorTitle} actions={<>{retry}{toMap(c.backToMap)}</>}>{c.errorBody}</StateMessage>}
        </div>
      </div>
    </CaminoScope>
  )
}

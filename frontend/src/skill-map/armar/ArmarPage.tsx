// ES-509: «Armar tu mapa» (paso 3). Une «Hablar» con «Confirmar respaldos»: pide el permiso de usar la conversación, pide los respaldos a la IA y lleva a confirmarlos.
// Sin permiso (o con «Ahora no») el camino sigue sin IA. Nada se guarda aquí salvo el permiso y el borrador que guarda el servidor.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CaminoButton, CaminoScope, StateMessage } from '../../camino/components'
import { STEP_ROUTES, MAP_CONFIRM_ROUTE } from '../../camino/caminoApi'
import { useLanguage } from '../../i18n/useLanguage'
import { listPermissions, grantPermission } from './armarConsent'
import { readDraft, readSkills } from '../backings/backingsApi'
import { ArmarError, nextStep, proposeBackings, type ArmarFailure } from './armarApi'
import { trackView, type Skill } from '../model'
import { armarCopy } from './armarCopy'
import '../backings/backings.css'

const readToken = () => { try { return localStorage.getItem('elevation_token') ?? '' } catch { return '' } }
const backend = import.meta.env?.VITE_BACKEND_URL || ''

const hasLevel = (skill: Skill) => (skill.backingCount ?? 0) > 0 || trackView(skill.review).level !== null || trackView(skill.self).level !== null

type View = 'checking' | 'consent' | 'saving' | 'working' | 'none' | { error: ArmarFailure | 'consent_save' }

export function ArmarPage() {
  const { lang: appLang } = useLanguage(); const lang = appLang === 'en' ? 'en' : 'es'; const c = armarCopy[lang]
  const navigate = useNavigate()
  const [view, setView] = useState<View>('checking')
  const alive = useRef(true)
  const busy = useRef(false) // una sola petición a la IA a la vez: un reintento rápido no gasta presupuesto dos veces
  const first = useRef(false)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const propose = useCallback(async () => {
    if (busy.current) return
    busy.current = true; setView('working')
    try {
      const count = await proposeBackings({ baseUrl: backend, token: readToken(), locale: lang })
      if (!alive.current) return
      if (count > 0) navigate(MAP_CONFIRM_ROUTE, { replace: true }); else setView('none')
    } catch (error) {
      if (alive.current) setView({ error: error instanceof ArmarError ? error.kind : 'error' })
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
    } catch { if (alive.current) setView({ error: 'error' }) }
  }, [navigate, propose])
  useEffect(() => { if (first.current) return; first.current = true; void start() }, [start])

  const authorize = async () => {
    setView('saving')
    try { await grantPermission({ baseUrl: backend, token: readToken() }); if (alive.current) void propose() }
    catch { if (alive.current) setView({ error: 'consent_save' }) }
  }

  const failure = typeof view === 'object' ? view.error : null
  return (
    <CaminoScope>
      <div className="cm-page bk-page">
        <p className="cm-eyebrow">{c.eyebrow}</p>
        <h1 className="cm-h1">{c.title1} <em>{c.title2}</em></h1>
        {view === 'checking' && <StateMessage kind="loading" title={c.checking} />}
        {(view === 'consent' || view === 'saving') && (
          <StateMessage kind="info" title={c.consentTitle} actions={<>
            <CaminoButton onClick={() => void authorize()} busy={view === 'saving'}>{view === 'saving' ? c.authorizing : c.authorize}</CaminoButton>
            <CaminoButton variant="quiet" to={STEP_ROUTES.map}>{c.notNow}</CaminoButton>
          </>}>{c.consentRead} {c.consentNotRead}</StateMessage>
        )}
        {view === 'working' && <StateMessage kind="loading" title={c.working}>{c.workingNote}</StateMessage>}
        {view === 'none' && <StateMessage kind="info" title={c.noneTitle} actions={<CaminoButton to={STEP_ROUTES.map}>{c.toMap}</CaminoButton>}>{c.noneBody}</StateMessage>}
        {failure === 'consent_save' && <StateMessage kind="error" title={c.consentErrorTitle} actions={<><CaminoButton onClick={() => void authorize()}>{c.tryAgain}</CaminoButton><CaminoButton variant="quiet" to={STEP_ROUTES.map}>{c.notNow}</CaminoButton></>}>{c.consentErrorBody}</StateMessage>}
        {failure === 'no_talk' && <StateMessage kind="info" title={c.noTalkTitle} actions={<CaminoButton to={STEP_ROUTES.talk}>{c.toTalk}</CaminoButton>}>{c.noTalkBody}</StateMessage>}
        {failure === 'consent' && <StateMessage kind="info" title={c.consentTitle} actions={<CaminoButton onClick={() => void authorize()}>{c.authorize}</CaminoButton>}>{c.consentRead} {c.consentNotRead}</StateMessage>}
        {failure && failure !== 'consent_save' && failure !== 'no_talk' && failure !== 'consent' && (
          <StateMessage kind="error" title={c.errorTitle} actions={<>
            {failure !== 'budget' && failure !== 'expired' && <CaminoButton onClick={() => void start()}>{c.tryAgain}</CaminoButton>}
            <CaminoButton variant="quiet" to={STEP_ROUTES.map}>{c.backToMap}</CaminoButton>
          </>}>{failure === 'budget' ? c.budgetBody : failure === 'expired' ? c.expiredBody : c.errorBody}</StateMessage>
        )}
      </div>
    </CaminoScope>
  )
}

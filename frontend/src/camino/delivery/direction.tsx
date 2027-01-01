// ES-513: la dirección elegida en el paso 4 («Dirección») dentro de Entrega (paso 5). Solo LEE (`GET /api/skill-map/directions`, sin IA).
// - Entrega espera la decisión: sin elegir ni «Seguir sin dirección», muestra el aviso del paso 4 en lugar de las partes (nunca queda bloqueada para siempre: «Seguir sin dirección» la abre).
// - Con dirección elegida: aviso arriba y botón en «Perfil» que precarga `profile.text` con una frase base; la persona la edita y no se usa IA.
// - Si la lectura falla, Entrega funciona como antes (no se inventa una decisión ni se bloquea la descarga por un fallo de red).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CaminoButton, StateMessage } from '../components'
import { STEP_ROUTES } from '../caminoApi'
import { useLanguage } from '../../i18n/useLanguage'
import { confirmDireccion, readDirecciones, skipDirecciones } from '../../skill-map/direccion/direccionApi'
import { DirectionContext, focusSentence, useDirection, type DirectionInfo } from './directionContext'
import { useRefreshOnFocus } from '../useRefreshOnFocus'
import { v2Copy } from './deliveryV2Copy'
import { direccionCopy, type DireccionCopy } from '../../skill-map/direccion/direccionCopy'


const readToken = () => { try { return localStorage.getItem('elevation_token') ?? '' } catch { return '' } }
const backend = import.meta.env?.VITE_BACKEND_URL || ''

type DirectionState = Awaited<ReturnType<typeof readDirecciones>>
const toInfo = (state: DirectionState): DirectionInfo => { const chosen = state.directions.find(d => d.id === state.chosenId); return { status: 'ready', decided: state.decided, chosen: chosen ? { id: chosen.id, title: chosen.title } : null, stale: Boolean(chosen) && state.state === 'for_review' && state.consent } }
const same = (a: DirectionInfo, b: DirectionInfo) => a.status === b.status && a.decided === b.decided && a.chosen?.id === b.chosen?.id && a.chosen?.title === b.chosen?.title && Boolean(a.stale) === Boolean(b.stale)

export function DirectionProvider({ children }: { children: ReactNode }) {
  const [info, setInfo] = useState<DirectionInfo>({ status: 'loading', decided: false, chosen: null })
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => { setInfo({ status: 'loading', decided: false, chosen: null }); setAttempt(n => n + 1) }, [])
  useEffect(() => {
    const controller = new AbortController()
    readDirecciones({ baseUrl: backend, token: readToken(), signal: controller.signal }).then(
      state => { if (!controller.signal.aborted) setInfo(toInfo(state)) },
      () => { if (!controller.signal.aborted) setInfo({ status: 'unknown', decided: true, chosen: null }) }, // ES-552: sin poder comprobar la dirección tampoco se muestra Entrega (el servidor la exige igual): error con «Reintentar»
    )
    return () => controller.abort()
  }, [attempt])
  // ES-558: relectura SIN «cargando» (al recuperar el foco o tras un 409 de Entrega). Si falla no cambia nada: el servidor igualmente exige la dirección vigente.
  const live = useRef<AbortController | null>(null)
  useEffect(() => () => live.current?.abort(), [])
  const refresh = useCallback(() => {
    live.current?.abort(); const controller = new AbortController(); live.current = controller
    readDirecciones({ baseUrl: backend, token: readToken(), signal: controller.signal }).then(state => { if (!controller.signal.aborted) setInfo(prev => { const next = toInfo(state); return same(prev, next) ? prev : next }) }, () => undefined)
  }, [])
  useRefreshOnFocus(refresh)
  const skip = useCallback(async () => {
    try { await skipDirecciones({ baseUrl: backend, token: readToken() }); if (alive.current) setInfo({ status: 'ready', decided: true, chosen: null }); return true } catch { return false }
  }, [])
  // ES-552: «Sigue vigente» (sin IA, sin gasto): renueva lo que la persona vio; si falla, nada cambia.
  const confirm = useCallback(async () => {
    if (!info.chosen) return false
    try { await confirmDireccion({ baseUrl: backend, token: readToken() }, info.chosen.id); if (alive.current) setInfo(prev => ({ ...prev, stale: false })); return true } catch { return false }
  }, [info.chosen])
  const value = useMemo(() => ({ info, skip, confirm, retry, refresh }), [info, skip, confirm, retry, refresh])
  return <DirectionContext.Provider value={value}>{children}</DirectionContext.Provider>
}

const useCopy = (): { c: DireccionCopy; lang: 'es' | 'en' } => { const { lang } = useLanguage(); const l = lang === 'en' ? 'en' : 'es'; return { c: direccionCopy[l], lang: l } }

/** Mientras no haya decisión, Entrega espera: se muestra esto y no las partes. */
export function DirectionGate({ children }: { children: ReactNode }) {
  const { info, skip, confirm, retry } = useDirection(); const { c, lang } = useCopy()
  const [busy, setBusy] = useState<'' | 'confirm' | 'skip'>(''); const [failed, setFailed] = useState(false)
  const head = <><p className="cm-eyebrow">{v2Copy[lang].eyebrow}</p><h1 className="cm-h1">{c.gateH1}</h1></> // ES-517: título y «Paso 5 de 5» también mientras Entrega espera
  if (info.status === 'loading') return <>{head}<StateMessage kind="loading" title={c.working} /></>
  if (info.status === 'unknown') return <>{head}<StateMessage kind="error" title={c.blockErrT} actions={<CaminoButton onClick={retry}>{c.retry}</CaminoButton>}>{c.errB}</StateMessage></>
  if (info.chosen && info.stale) { // ES-552: la elegida quedó por revisar → no se ve ni se descarga nada hasta resolverlo (sin IA); el servidor también lo exige (409)
    const run = (kind: 'confirm' | 'skip') => { setBusy(kind); setFailed(false); void (kind === 'confirm' ? confirm() : skip()).then(ok => { setBusy(''); setFailed(!ok) }) }
    return (
      <>{head}<StateMessage kind="info" title={c.blockT} actions={<>
        <CaminoButton busy={busy === 'confirm'} onClick={() => run('confirm')}>{c.stillRight}</CaminoButton>
        <CaminoButton variant="secondary" to={STEP_ROUTES.direction}>{c.pickOther}</CaminoButton>
        <CaminoButton variant="secondary" busy={busy === 'skip'} onClick={() => run('skip')}>{c.skipBtn}</CaminoButton>
      </>}>{c.blockB.replace('{title}', info.chosen.title)}{failed ? ` ${c.cfErrB}` : ''}</StateMessage></>
    )
  }
  if (info.decided) return <>{children}</>
  return (
    <>{head}<StateMessage kind="info" title={c.gateT} actions={<>
      <CaminoButton to={STEP_ROUTES.direction}>{c.gateGo}</CaminoButton>
      <CaminoButton variant="secondary" busy={busy === 'skip'} onClick={() => { setBusy('skip'); setFailed(false); void skip().then(ok => { setBusy(''); setFailed(!ok) }) }}>{c.skipBtn}</CaminoButton>
    </>}>{c.gateB}{failed ? ` ${c.errB}` : ''}</StateMessage></>
  )
}

/** Aviso al principio de «Qué entra»: la dirección elegida o que se siguió sin ella. */
export function DirectionNotice() {
  const { info } = useDirection(); const { c } = useCopy()
  if (info.status !== 'ready') return null
  return info.chosen
    ? <StateMessage kind="saved" title={`${c.delChosen}: ${info.chosen.title}`} actions={<CaminoButton variant="secondary" to={STEP_ROUTES.direction}>{c.delChange}</CaminoButton>} />
    : <StateMessage kind="info" title={c.delNone} actions={<CaminoButton variant="secondary" to={STEP_ROUTES.direction}>{c.ask}</CaminoButton>} />
}

/** Botón del bloque «Perfil»: pone la frase base con la dirección elegida en el texto del perfil. No hace nada solo. */
export function UseDirectionButton({ onUse }: { onUse: (text: string) => void }) {
  const { info } = useDirection(); const { c, lang } = useCopy()
  if (info.status !== 'ready' || !info.chosen || info.stale) return null // ES-539: por revisar, no se ofrece la frase base
  const title = info.chosen.title
  return <><span className="cm-field__hint">{c.delHint}</span><CaminoButton variant="secondary" onClick={() => onUse(focusSentence(lang, title))}>{c.delUse}</CaminoButton></>
}

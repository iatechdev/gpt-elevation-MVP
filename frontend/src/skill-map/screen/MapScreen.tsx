// ES-495: «Tu mapa» (paso 3 del camino). Diseño aprobado en ES-470 (maqueta «Tu mapa, dibujado», pestaña A y C). Esta pantalla solo LEE el mapa del servidor
// (GET /api/skill-map): no calcula niveles ni techos. Sin las secciones de fortalezas ni de mejora (decisión de diseño). El otro desarrollador aporta «Ver respaldos» y el aviso de pendientes.
import '../register.ts'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../i18n/useLanguage'
import { CaminoButton, CaminoScope, StateMessage } from '../../camino/components'
import { readSkillMap, SkillMapError, type MapFailure } from '../api'
import { needsLeadFrom, readBackings, readDraftCount, type LoadBackings } from './mapServerApi'
import type { SkillMap } from '../model'
import { DrawingKey, RadarDrawing, ReliefDrawing, ViewSwitch, type DrawingView } from './MapDrawing'
import { mapCopy, type MapCopy } from './mapCopy'
import { MAP_ROUTES } from './mapRoutes'
import { backingsText, levelMeaning, levelText, mapRows, noneCountText, pendingText, withLevel, withoutLevel, type Level, type MapExtras, type MapRow } from './mapView'
import './mapScreen.css'

const backend = import.meta.env.VITE_BACKEND_URL ?? (import.meta.env.DEV ? 'http://localhost:8080' : '')
const readToken = () => { try { return localStorage.getItem('elevation_token') ?? '' } catch { return '' } }

type Read = { status: 'loading' } | { status: 'error'; reason: MapFailure } | { status: 'ready'; map: SkillMap }

/** Medidor de nivel: cuatro barras; el texto «Nivel N de 4» siempre acompaña (el color no es el único portador). */
export function LevelMeter({ level, c }: { level: Level | null; c: MapCopy }) {
  const bars = [1, 2, 3, 4].map(n => <i key={n} className={level !== null && n <= level ? 'on' : ''} />)
  return level === null ? <span className="ms-lv" aria-hidden="true">{bars}</span> : <span className="ms-lv" role="img" aria-label={levelText(c, level)}>{bars}</span>
}

function SkillList({ rows, c }: { rows: readonly MapRow[]; c: MapCopy }) {
  return (
    <ul className="ms-skl" aria-label={c.skills}>
      {rows.map(row => (
        <li key={row.key} className={`ms-sk${row.level === null ? ' ms-sk--none' : ''}`}>
          <span className="ms-sk__n" aria-hidden="true">{row.n}</span>
          <div><b>{row.name}</b>{row.level !== null && <span className="ms-sk__why cm-muted">{levelMeaning(c, row)}</span>}</div>
          {row.level === null
            ? <div className="ms-sk__meta"><span className="cm-chip cm-chip--off">{c.noEvidence}</span></div>
            : <div className="ms-sk__meta"><LevelMeter level={row.level} c={c} /><span>{levelText(c, row.level)}</span><span>· {backingsText(c, row.backings)}</span></div>}
          <div className="ms-sk__go">
            {row.level === null
              ? <Link className="cm-btn cm-btn--q ms-sm" to={MAP_ROUTES.tell} aria-label={c.tellOf.replace('{name}', row.name)}>{c.tell}</Link>
              : <Link className="cm-btn cm-btn--s ms-sm" to={MAP_ROUTES.backings(row.key)} aria-label={c.seeBackingsOf.replace('{name}', row.name)}>{c.seeBackings}</Link>}
          </div>
        </li>
      ))}
    </ul>
  )
}

function Detail({ row, c }: { row: MapRow | null; c: MapCopy }) {
  if (!row) return <div><h3>{c.pickTitle}</h3><p className="cm-muted">{c.pickBody}</p></div>
  return (
    <div key={row.key}>
      <h3>{row.n} · {row.name}</h3>
      {row.level === null ? <>
        <p>{c.noneDetail}</p><p className="cm-muted">{c.noneDetailBody}</p>
        <div className="cm-actions"><CaminoButton to={MAP_ROUTES.tell} variant="secondary">{c.tell}</CaminoButton></div>
      </> : <>
        <p className="ms-bigl"><LevelMeter level={row.level} c={c} /><b>{levelText(c, row.level)}</b><span className="cm-muted">· {backingsText(c, row.backings)}</span></p>
        <p className={row.needsLead ? 'cm-muted' : undefined}>{levelMeaning(c, row)}</p>
        <div className="cm-actions"><CaminoButton to={MAP_ROUTES.backings(row.key)} variant="secondary">{c.seeBackings}</CaminoButton></div>
      </>}
    </div>
  )
}

function HowToRead({ c }: { c: MapCopy }) {
  const levels = [1, 2, 3, 4] as const
  return (
    <section className="cm-card" aria-labelledby="ms-how">
      <h2 className="ms-h2" id="ms-how">{c.howTitle}</h2>
      <p className="cm-muted">{c.howLede}</p>
      <ul className="ms-lvl">
        {levels.map(n => <li key={n}><LevelMeter level={n} c={c} /><span><b>{c.level} {n}</b> · {({ 1: c.lv1, 2: c.lv2, 3: c.lv3, 4: c.lv4 } as const)[n]}</span></li>)}
        <li><LevelMeter level={null} c={c} /><span><b>{c.noEvidence}</b> · {c.noneLevel}</span></li>
      </ul>
      <p className="cm-muted ms-cap">{c.cap3}</p>
    </section>
  )
}

/** Cuerpo de la pantalla con el mapa ya leído. `extras` (pendientes y respaldos por capacidad) llega con el contrato del servidor de respaldos; sin él no se inventa nada. */
export function MapBody({ map, extras: given = {}, c, lang, initialView = 'radar', example = false, loadBackings }: { map: SkillMap; extras?: MapExtras; c: MapCopy; lang: 'es' | 'en'; initialView?: DrawingView; example?: boolean; loadBackings?: LoadBackings }) {
  const [view, setView] = useState<DrawingView>(initialView)
  const [selected, setSelected] = useState<string | null>(null)
  const detail = useRef<HTMLElement>(null)
  // «Falta declarar» necesita las experiencias distintas: se pide al elegir una capacidad en nivel 3 con 3 o más respaldos y sin declaración.
  const [lead, setLead] = useState<Record<string, { needsLead: boolean; distinct: number }>>({})
  const extras: MapExtras = { ...given, perSkill: { ...lead, ...given.perSkill } }
  const chosen = map.skills.find(skill => skill.skillKey === selected)
  const wantsLead = Boolean(loadBackings && chosen && chosen.self?.level === 3 && chosen.leadsDeclared === false && (chosen.backingCount ?? 0) >= 3 && !(chosen.skillKey in lead))
  useEffect(() => {
    if (!wantsLead || !selected || !loadBackings) return
    let live = true
    loadBackings(selected).then(info => { if (live && info) setLead(prev => ({ ...prev, [selected]: { needsLead: needsLeadFrom(info), distinct: info.distinct } })) }, () => undefined)
    return () => { live = false }
  }, [wantsLead, selected, loadBackings])
  const rows = mapRows(map, lang, extras)
  const none = withoutLevel(rows), backed = withLevel(rows), pending = extras.pendingBackings ?? 0
  const pick = (key: string) => { setSelected(key); window.setTimeout(() => detail.current?.scrollIntoView({ block: 'nearest', behavior: 'auto' }), 0) }
  const row = rows.find(item => item.key === selected) ?? null
  return (
    <>
      {example && <p className="cm-muted">{c.example}</p>}
      {pending > 0 && <StateMessage kind="info" title={pendingText(c, pending)} actions={<CaminoButton to={MAP_ROUTES.confirm} variant="secondary">{c.pendingGo}</CaminoButton>}>{c.pendingBody}</StateMessage>}
      {backed.length === 0 && <StateMessage kind="empty" title={c.allNoneTitle} actions={<><CaminoButton to={MAP_ROUTES.build}>{c.allNoneGo}</CaminoButton><CaminoButton variant="secondary" to={MAP_ROUTES.tell}>{c.allNoneTell}</CaminoButton></>}>{c.allNoneBody}</StateMessage>}
      <section className="cm-card" aria-labelledby="ms-drawn">
        <h2 className="ms-h2" id="ms-drawn">{c.drawn}</h2>
        {backed.length > 0 && <p className="cm-muted"><span className="cm-chip cm-chip--now">{c.building}</span> {c.buildingNote}</p>}
        <div className="ms-mapbox">
          <ViewSwitch view={view} onChange={setView} c={c} />
          <div role="group" aria-label={c.drawingAria}>
            {view === 'radar' ? <RadarDrawing rows={rows} selected={selected} onSelect={pick} c={c} /> : <ReliefDrawing rows={rows} selected={selected} onSelect={pick} c={c} />}
          </div>
          <DrawingKey view={view} c={c} hasNone={none.length > 0} />
        </div>
      </section>
      {none.length > 0 && backed.length > 0 && <StateMessage kind="info" title={noneCountText(c, none.length)}>{c.noneNote}</StateMessage>}
      <div className="ms-split">
        <div><section className="cm-card" aria-labelledby="ms-skills"><h2 className="ms-h2" id="ms-skills">{c.skills}</h2><SkillList rows={rows} c={c} /></section></div>
        <div>
          <section className="cm-card" aria-live="polite" aria-labelledby="ms-detail" ref={detail} tabIndex={-1}><h2 className="ms-h2" id="ms-detail">{c.detail}</h2><Detail row={row} c={c} /></section>
          <HowToRead c={c} />
        </div>
      </div>
    </>
  )
}

function Header({ c }: { c: MapCopy }) {
  return (
    <>
      <p className="cm-eyebrow">{c.step} 3 {c.of} 5 · {c.map}</p>
      <h1 className="cm-h1">{c.title1} <em>{c.title2}</em></h1>
      <p className="cm-lede">{c.lede}</p>
    </>
  )
}

function Bottom({ c, showBack }: { c: MapCopy; showBack: boolean }) {
  return (
    <div className="ms-bottom">
      <span className="ms-bottom__info">{c.nextInfo}</span>
      {showBack && <CaminoButton to={MAP_ROUTES.confirm} variant="secondary">{c.backConfirm}</CaminoButton>}
      <CaminoButton to={MAP_ROUTES.next}>{c.goDelivery}</CaminoButton>
    </div>
  )
}

export function SkillMapScreen({ extras }: { extras?: MapExtras }) {
  const { lang: appLang } = useLanguage(); const lang = appLang === 'en' ? 'en' : 'es'; const c = mapCopy[lang]
  const [read, setRead] = useState<Read>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [pendingDraft, setPendingDraft] = useState(0)
  const errorRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const controller = new AbortController(); const token = readToken()
    readSkillMap({ baseUrl: backend, token, signal: controller.signal }).then(
      map => { if (!controller.signal.aborted) setRead(readToken() === token ? { status: 'ready', map } : { status: 'error', reason: 'expired' }) },
      (error: unknown) => { if (!controller.signal.aborted) setRead({ status: 'error', reason: error instanceof SkillMapError ? error.reason : 'load_error' }) },
    )
    return () => controller.abort()
  }, [attempt])
  // Respaldos por confirmar (borrador de 7 días): no gasta IA; si falla no se muestra el aviso.
  useEffect(() => {
    if (read.status !== 'ready') return
    const controller = new AbortController()
    readDraftCount({ baseUrl: backend, token: readToken(), signal: controller.signal }).then(n => { if (!controller.signal.aborted && n !== null) setPendingDraft(n) }, () => undefined)
    return () => controller.abort()
  }, [read.status, attempt])
  const loadBackings = useCallback((skillKey: string) => readBackings(skillKey, { baseUrl: backend, token: readToken() }), [])
  useEffect(() => { if (read.status === 'error') errorRef.current?.focus() }, [read.status])
  const retry = () => { setRead({ status: 'loading' }); setAttempt(n => n + 1) }
  let body
  if (read.status === 'loading') body = <><StateMessage kind="loading" title={c.loading} /><div className="ms-reserve" aria-hidden="true"><div className="cm-card ms-reserve__draw" /><div className="cm-card ms-reserve__list" /><div className="cm-card ms-reserve__side" /></div></>
  else if (read.status === 'error') {
    const reason = read.reason
    const [title, text, action] = reason === 'expired' ? [c.expiredTitle, c.expiredBody, <CaminoButton key="s" to="/login">{c.signin}</CaminoButton>]
      : reason === 'forbidden' ? [c.forbiddenTitle, '', undefined]
      : reason === 'unavailable' || reason === 'catalog_unavailable' ? [c.unavailableTitle, c.unavailableBody, <CaminoButton key="r" onClick={retry}>{c.retry}</CaminoButton>]
      : [c.errorTitle, c.errorBody, <CaminoButton key="r" onClick={retry}>{c.retry}</CaminoButton>]
    body = <div ref={errorRef} tabIndex={-1} className="ms-focus"><StateMessage kind="error" title={title as string} actions={action}>{text as string}</StateMessage></div>
  } else if (read.map.skills.length === 0) body = <StateMessage kind="empty" title={c.emptyTitle}>{c.emptyBody}</StateMessage>
  else body = <MapBody map={read.map} extras={{ ...extras, pendingBackings: extras?.pendingBackings ?? pendingDraft }} c={c} lang={lang} loadBackings={loadBackings} />
  return (
    <CaminoScope>
      <div className="cm-page ms-page" data-state={read.status}>
        <Header c={c} />
        {body}
        {read.status === 'ready' && read.map.skills.length > 0 && <Bottom c={c} showBack />}
      </div>
    </CaminoScope>
  )
}

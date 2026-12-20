// ES-470: «Ver respaldos» de una capacidad (paso 3 del camino). Diseño aprobado: maqueta «Tu mapa, dibujado», pestaña B. Lee los respaldos del servidor y deja quitar uno
// decir «lidero o enseño esto» o corregir la frase de un respaldo; el nivel lo vuelve a calcular el servidor (sin IA).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CaminoButton, CaminoScope, StateMessage } from '../../camino/components'
import { SpaceError } from '../../space/api'
import { useLanguage } from '../../i18n/useLanguage'
import { correctBacking, newRequestId, readBackings, readSkills, removeBacking, setLeadership, type Backing, type BackingsView, type Level } from './backingsApi'
import { backingsCopy, fill, type BackingsCopy } from './backingsCopy'
import { backingsText, dateText, ledeFor, levelText, MAP_ROUTE, showLeadership, showNeedLevel4, skillName, TALK_ROUTE } from './backingsView'
import './backings.css'

const readToken = () => { try { return localStorage.getItem('elevation_token') ?? '' } catch { return '' } }

type Read = { status: 'loading' } | { status: 'error' } | { status: 'missing' } | { status: 'ready'; view: BackingsView; name: string }

export function LevelMeter({ level, c }: { level: Level | null; c: BackingsCopy }) {
  const bars = [1, 2, 3, 4].map(n => <i key={n} className={level !== null && n <= level ? 'on' : ''} />)
  return level === null ? <span className="bk-lv" aria-hidden="true">{bars}</span> : <span className="bk-lv" role="img" aria-label={levelText(c, level)}>{bars}</span>
}

/** Se monta solo al corregir: así cada vez empieza con la frase vigente. */
function FixForm({ backing, c, busy, onSave, onCancel }: { backing: Backing; c: BackingsCopy; busy: boolean; onSave: (sentence: string) => void; onCancel: () => void }) {
  const [text, setText] = useState(backing.sentence)
  const empty = text.trim().length === 0
  const fieldId = `bk-fix-${backing.evidenceId}`
  return (
    <div className="bk-fix">
      <label className="bk-fix__label" htmlFor={fieldId}>{c.correctLabel}</label>
      <textarea id={fieldId} className="cm-input" rows={3} maxLength={1000} value={text} disabled={busy} aria-describedby={`${fieldId}-hint`} aria-invalid={empty} onChange={event => setText(event.target.value)} />
      <p id={`${fieldId}-hint`} className="cm-muted bk-fix__hint">{empty ? c.correctEmpty : c.correctHint}</p>
      <div className="cm-actions">
        <CaminoButton variant="primary" busy={busy} disabled={empty} onClick={() => onSave(text)}>{busy ? c.correctSaving : c.correctSave}</CaminoButton>
        <CaminoButton variant="secondary" disabled={busy} onClick={onCancel}>{c.correctCancel}</CaminoButton>
      </div>
    </div>
  )
}

function BackingCard({ backing, n, name, c, lang, asking, editing, busy, onAsk, onCancel, onRemove, onEdit, onEditCancel, onSave }: {
  backing: Backing; n: number; name: string; c: BackingsCopy; lang: 'es' | 'en'; asking: boolean; editing: boolean; busy: boolean
  onAsk: () => void; onCancel: () => void; onRemove: () => void; onEdit: () => void; onEditCancel: () => void; onSave: (sentence: string) => void
}) {
  const date = dateText(backing.date, lang)
  return (
    <article className="bk-ev">
      <h2 className="bk-h3">
        {backing.source === 'conversation' ? c.conversation : c.direct}
        {date && <span className="cm-chip">{date}</span>}
        <span className="cm-chip cm-chip--ok">{c.confirmed}</span>
      </h2>
      <p className="cm-muted bk-where">{c.from} {backing.source === 'conversation' ? c.whereConv : c.whereDirect}</p>
      {backing.quote && <blockquote className="bk-quote">«{backing.quote}»</blockquote>}
      {!editing && <p className="bk-sentence">{backing.sentence}</p>}
      <div className="bk-meta"><span className={backing.saysWhatYouDid ? 'cm-chip cm-chip--ok' : 'cm-chip cm-chip--off'}>{backing.saysWhatYouDid ? c.saysWhat : c.saysNot}</span></div>
      {editing && <FixForm backing={backing} c={c} busy={busy} onSave={onSave} onCancel={onEditCancel} />}
      {editing ? null : asking
        ? (
          <div className="cm-msg cm-msg--info bk-ask" role="alertdialog" aria-labelledby={`bk-ask-${backing.evidenceId}`}>
            <span className="cm-msg__ico" aria-hidden="true">!</span>
            <strong id={`bk-ask-${backing.evidenceId}`}>{c.removeAsk}</strong>
            <p>{c.removeBody}</p>
            <div className="cm-actions">
              <CaminoButton variant="primary" busy={busy} onClick={onRemove}>{c.removeYes}</CaminoButton>
              <CaminoButton variant="secondary" disabled={busy} onClick={onCancel}>{c.removeNo}</CaminoButton>
            </div>
          </div>
        )
        : (
          <div className="cm-actions">
            <CaminoButton variant="secondary" onClick={onEdit} aria-label={fill(c.correctOf, { n, name })}>{c.correct}</CaminoButton>
            <CaminoButton variant="quiet" onClick={onAsk} aria-label={fill(c.removeOf, { n, name })}>{c.remove}</CaminoButton>
          </div>
        )}
    </article>
  )
}

function Ready({ view, name, c, lang, reload, apply }: { view: BackingsView; name: string; c: BackingsCopy; lang: 'es' | 'en'; reload: () => unknown; apply: (view: BackingsView) => void }) {
  const [asking, setAsking] = useState<number | null>(null)
  const [editing, setEditing] = useState<number | null>(null)
  const attempt = useRef<{ id: number; text: string; requestId: string } | null>(null) // mismo requestId solo al reintentar la MISMA frase
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'saved' | 'off' | 'error'; title: string; body: string } | null>(null)
  const noticeRef = useRef<HTMLDivElement>(null)
  useEffect(() => { if (notice) noticeRef.current?.focus() }, [notice])
  const token = readToken()
  const count = view.backings.length

  const remove = async (evidenceId: number) => {
    setBusy(true)
    try {
      const next = await removeBacking(token, view.skillKey, evidenceId)
      setAsking(null); apply(next)
      setNotice(next.backings.length === 0
        ? { kind: 'off', title: c.backToNone, body: c.noneBody }
        : { kind: 'saved', title: c.removedTitle, body: fill(c.removedBody, { name, level: levelText(c, next.level).toLowerCase() }) })
    } catch (error) {
      setAsking(null); if (error instanceof SpaceError && error.status === 404) await reload()
      setNotice({ kind: 'error', title: c.saveErrorTitle, body: c.actionError })
    } finally { setBusy(false) }
  }
  const save = async (evidenceId: number, raw: string) => {
    const sentence = raw.trim()
    if (!sentence) return
    if (!attempt.current || attempt.current.id !== evidenceId || attempt.current.text !== sentence) attempt.current = { id: evidenceId, text: sentence, requestId: newRequestId() }
    setBusy(true)
    try {
      const next = await correctBacking(token, view.skillKey, evidenceId, sentence, attempt.current.requestId)
      setEditing(null); attempt.current = null; apply(next)
      setNotice({ kind: 'saved', title: c.correctedTitle, body: fill(c.correctedBody, { name, level: levelText(c, next.level).toLowerCase() }) })
    } catch (error) {
      if (error instanceof SpaceError && error.status === 404) { setEditing(null); await reload() }
      setNotice({ kind: 'error', title: c.saveErrorTitle, body: c.actionError })
    } finally { setBusy(false) }
  }
  const lead = async (declared: boolean) => {
    setBusy(true)
    try { await setLeadership(token, view.skillKey, declared); await reload(); setNotice({ kind: 'saved', title: declared ? c.leadOn : c.leadOff, body: '' }) }
    catch { setNotice({ kind: 'error', title: c.saveErrorTitle, body: c.actionError }) }
    finally { setBusy(false) }
  }

  return (
    <>
      <p className="cm-eyebrow">{c.step} 3 {c.of} 4 · {c.map} · {c.backings}</p>
      <h1 className="cm-h1">{name}</h1>
      <p className="bk-big"><LevelMeter level={view.level} c={c} /><b>{levelText(c, view.level)}</b>{count > 0 && <span className="cm-muted">· {backingsText(c, count)}</span>}</p>
      {count > 0 && <p className="cm-lede bk-lede">{ledeFor(c, view)}</p>}
      {notice && <div ref={noticeRef} tabIndex={-1} className="bk-notice"><StateMessage kind={notice.kind === 'error' ? 'error' : notice.kind === 'off' ? 'off' : 'saved'} title={notice.title}>{notice.body || undefined}</StateMessage></div>}
      {count === 0 && !notice && <StateMessage kind="empty" title={c.noneTitle} actions={<CaminoButton to={TALK_ROUTE}>{c.tellGo}</CaminoButton>}>{c.noneBody}</StateMessage>}
      {count === 0 && notice && <div className="cm-actions"><CaminoButton to={TALK_ROUTE}>{c.tellGo}</CaminoButton><CaminoButton to={MAP_ROUTE} variant="secondary">{c.backToMap}</CaminoButton></div>}
      {view.backings.map((backing, index) => (
        <BackingCard key={backing.evidenceId} backing={backing} n={index + 1} name={name} c={c} lang={lang} busy={busy} asking={asking === backing.evidenceId} editing={editing === backing.evidenceId}
          onEdit={() => { setNotice(null); setAsking(null); setEditing(backing.evidenceId) }} onEditCancel={() => setEditing(null)} onSave={text => { void save(backing.evidenceId, text) }}
          onAsk={() => { setNotice(null); setEditing(null); setAsking(backing.evidenceId) }} onCancel={() => setAsking(null)} onRemove={() => { void remove(backing.evidenceId) }} />
      ))}
      {showNeedLevel4(view) && <p className="cm-muted">{c.needLevel4}</p>}
      {showLeadership(view) && (
        <section className="cm-card" aria-labelledby="bk-lead-h">
          <h2 className="bk-h2" id="bk-lead-h">{c.leadTitle}</h2>
          <label className="bk-opt">
            <input type="checkbox" checked={view.leadsDeclared} disabled={busy} onChange={event => { void lead(event.target.checked) }} aria-describedby="bk-lead-hint" />
            <span><b>{c.leadLabel}</b><span id="bk-lead-hint">{c.leadHint}</span></span>
          </label>
        </section>
      )}
      {count > 0 && <details className="cm-why"><summary>{c.whyQ}</summary><div><p>{c.whyBody}</p></div></details>}
      {count > 0 && <div className="cm-actions"><Link className="cm-btn cm-btn--q" to={TALK_ROUTE}>{fill(c.tellAnother, { name })}</Link></div>}
      <div className="bk-bottom"><CaminoButton to={MAP_ROUTE} variant="secondary">{c.backToMap}</CaminoButton></div>
    </>
  )
}

export function BackingsPage() {
  const { skillKey = '' } = useParams()
  const { lang: appLang } = useLanguage(); const lang = appLang === 'en' ? 'en' : 'es'; const c = backingsCopy[lang]
  const [read, setRead] = useState<Read>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  const fetchAll = useCallback(async () => {
    try {
      const [view, map] = await Promise.all([readBackings(readToken(), skillKey), readSkills(readToken())])
      const skill = map.skills.find(item => item.skillKey === skillKey)
      return (skill ? { status: 'ready', view, name: skillName(skill.labels, lang) } : { status: 'missing' }) as Read
    } catch (error) { return (error instanceof SpaceError && error.status === 404 ? { status: 'missing' } : { status: 'error' }) as Read }
  }, [skillKey, lang])
  useEffect(() => {
    const controller = new AbortController()
    void fetchAll().then(next => { if (!controller.signal.aborted) setRead(next) })
    return () => controller.abort()
  }, [fetchAll, attempt])
  const reload = useCallback(async () => { setRead(await fetchAll()) }, [fetchAll])
  const apply = useCallback((view: BackingsView) => { setRead(current => (current.status === 'ready' ? { ...current, view } : current)) }, [])
  const retry = () => { setRead({ status: 'loading' }); setAttempt(value => value + 1) }

  return (
    <CaminoScope>
      <div className="cm-page bk-page">
        <p className="bk-back"><Link className="cm-btn cm-btn--q" to={MAP_ROUTE}>{c.myMap}</Link></p>
        {read.status === 'ready' && <Ready key={read.view.skillKey} view={read.view} name={read.name} c={c} lang={lang} reload={reload} apply={apply} />}
        {read.status === 'loading' && <><h1 className="cm-h1">{c.title1} <em>{c.title2}</em></h1><StateMessage kind="loading" title={c.loading} /></>}
        {read.status === 'missing' && <><h1 className="cm-h1">{c.title1} <em>{c.title2}</em></h1><StateMessage kind="info" title={c.unknownSkill} actions={<CaminoButton to={MAP_ROUTE}>{c.backToMap}</CaminoButton>} /></>}
        {read.status === 'error' && <><h1 className="cm-h1">{c.title1} <em>{c.title2}</em></h1><StateMessage kind="error" title={c.errorTitle} actions={<><CaminoButton onClick={retry}>{c.tryAgain}</CaminoButton><CaminoButton to={MAP_ROUTE} variant="quiet">{c.backToMap}</CaminoButton></>}>{c.errorBody}</StateMessage></>}
      </div>
    </CaminoScope>
  )
}

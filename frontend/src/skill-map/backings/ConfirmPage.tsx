// ES-470: «Confirmar respaldos» (paso 3 del camino). Muestra el borrador guardado (7 días, sin IA) y guarda SOLO lo que la persona marca. Nada se guarda hasta confirmar.
// Al confirmar, el servidor liga cada respaldo a su capacidad y aquí se recalcula el nivel de cada una (también sin IA).
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CaminoButton, CaminoScope, StateMessage } from '../../camino/components'
import { SpaceError } from '../../space/api'
import { useLanguage } from '../../i18n/useLanguage'
import { confirmDraft, discardDraft, newRequestId, readDraft, readSkills, type Draft } from './backingsApi'
import { backingsCopy, fill } from './backingsCopy'
import { confirmLabel, dateText, MAP_ROUTE, PERMISSIONS_ROUTE, proposalName, TALK_ROUTE } from './backingsView'
import './backings.css'

const readToken = () => { try { return localStorage.getItem('elevation_token') ?? '' } catch { return '' } }

type Read = { status: 'loading' } | { status: 'error' } | { status: 'ready'; draft: Draft; catalog: Map<string, { es?: string; en?: string }> }
type Notice = { kind: 'error' | 'off'; title: string; body: string; consent?: boolean }

export function ConfirmPage() {
  const { lang: appLang } = useLanguage(); const lang = appLang === 'en' ? 'en' : 'es'; const c = backingsCopy[lang]
  const navigate = useNavigate()
  const [read, setRead] = useState<Read>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [edits, setEdits] = useState<Readonly<Record<string, string>>>({}) // ES-530: frases editadas antes de confirmar (solo en pantalla hasta confirmar)
  const [editing, setEditing] = useState<{ key: string; text: string } | null>(null)
  const requestId = useRef<string | null>(null) // el mismo siempre (también si cambia la selección): el servidor deriva cada respaldo de requestId + capacidad, así reintentar nunca duplica
  const noticeRef = useRef<HTMLDivElement>(null)
  useEffect(() => { if (notice) noticeRef.current?.focus() }, [notice])

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([readDraft(readToken()), readSkills(readToken())]).then(([draft, map]) => {
      if (controller.signal.aborted) return
      setRead({ status: 'ready', draft, catalog: new Map(map.skills.map(skill => [skill.skillKey, skill.labels])) })
    }, () => { if (!controller.signal.aborted) setRead({ status: 'error' }) })
    return () => controller.abort()
  }, [attempt])
  const retry = () => { setRead({ status: 'loading' }); setAttempt(value => value + 1) }

  const toggle = useCallback((key: string) => {
    setChosen(current => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next })
  }, [])

  if (read.status !== 'ready') {
    return (
      <CaminoScope>
        <div className="cm-page bk-page">
          <p className="cm-eyebrow">{c.confirmEyebrow}</p>
          <h1 className="cm-h1">{c.confirmTitle1} <em>{c.confirmTitle2}</em></h1>
          {read.status === 'loading'
            ? <StateMessage kind="loading" title={c.pageLoading} />
            : <StateMessage kind="error" title={c.errorTitle} actions={<><CaminoButton onClick={retry}>{c.tryAgain}</CaminoButton><CaminoButton to={MAP_ROUTE} variant="quiet">{c.backToMap}</CaminoButton></>}>{c.errorBody}</StateMessage>}
        </div>
      </CaminoScope>
    )
  }

  const { draft, catalog } = read
  const keys = draft.proposals.map(item => item.skillKey)
  const selected = keys.filter(key => chosen.has(key))
  const expires = dateText(draft.expiresAt, lang)

  const confirm = async () => {
    if (selected.length === 0) return
    requestId.current ??= newRequestId()
    setBusy(true); setNotice(null)
    try { await confirmDraft(readToken(), selected, requestId.current, edits); navigate(MAP_ROUTE) }
    catch (error) {
      if (error instanceof SpaceError && error.status === 410) { setRead({ status: 'ready', draft: { proposals: [], expiresAt: null }, catalog }); setNotice({ kind: 'off', title: c.draftEmptyTitle, body: c.draftGone }) }
      else if (error instanceof SpaceError && error.status === 403) setNotice({ kind: 'error', title: c.consentTitle, body: c.consentBody, consent: true })
      else setNotice({ kind: 'error', title: c.saveErrorTitle, body: c.confirmPartial })
    } finally { setBusy(false) }
  }
  const discard = async () => {
    setBusy(true)
    try { await discardDraft(readToken()); setAsking(false); setChosen(new Set()); setRead({ status: 'ready', draft: { proposals: [], expiresAt: null }, catalog }); setNotice({ kind: 'off', title: c.draftEmptyTitle, body: c.discarded }) }
    catch { setAsking(false); setNotice({ kind: 'error', title: c.saveErrorTitle, body: c.actionError }) }
    finally { setBusy(false) }
  }

  return (
    <CaminoScope>
      <div className="cm-page bk-page">
        <p className="cm-eyebrow">{c.confirmEyebrow}</p>
        <h1 className="cm-h1">{c.confirmTitle1} <em>{c.confirmTitle2}</em></h1>
        {notice && (
          <div ref={noticeRef} tabIndex={-1} className="bk-notice">
            <StateMessage kind={notice.kind} title={notice.title} actions={notice.consent ? <CaminoButton to={PERMISSIONS_ROUTE} variant="secondary">{c.consentGo}</CaminoButton> : undefined}>{notice.body}</StateMessage>
          </div>
        )}
        {draft.proposals.length === 0
          ? (!notice && <StateMessage kind="empty" title={c.draftEmptyTitle} actions={<CaminoButton to={TALK_ROUTE}>{c.tellGo}</CaminoButton>}>{c.draftEmptyBody}</StateMessage>)
          : (
            <>
              <p className="cm-lede">{c.confirmLede}</p>
              <p className="cm-muted">{c.confirmHint}{expires && ` ${fill(c.expires, { date: expires })}`}</p>
              <div className="cm-actions bk-pick">
                <CaminoButton variant="secondary" disabled={busy} onClick={() => { setChosen(new Set(keys)) }}>{c.pickAll}</CaminoButton>
                <CaminoButton variant="quiet" disabled={busy || selected.length === 0} onClick={() => { setChosen(new Set()) }}>{c.pickNone}</CaminoButton>
                <span className="cm-muted" aria-live="polite">{fill(c.selectedCount, { n: selected.length, total: keys.length })}</span>
              </div>
              <fieldset className="bk-opts" disabled={busy}>
                <legend className="cm-sr">{c.confirmTitle1} {c.confirmTitle2}</legend>
                {draft.proposals.map(item => (
                  <div key={item.skillKey}>
                  <label className="bk-opt">
                    <input type="checkbox" checked={chosen.has(item.skillKey)} onChange={() => toggle(item.skillKey)} />
                    <span>
                      <b>{proposalName(item, catalog, lang)}</b>
                      <span className="bk-sentence">{edits[item.skillKey] ?? item.sentence}</span>
                      {item.quote && <span className="bk-quote">«{item.quote}»</span>}
                    </span>
                  </label>
                  {editing?.key === item.skillKey
                    ? <div className="bk-fix">
                        <label className="bk-fix__label" htmlFor={`bk-edit-${item.skillKey}`}>{c.editLabel}</label>
                        <textarea id={`bk-edit-${item.skillKey}`} className="cm-input" rows={3} maxLength={1000} autoFocus value={editing.text} aria-invalid={editing.text.trim() === ''} onChange={event => setEditing({ key: item.skillKey, text: event.target.value })} />
                        <p className="cm-muted bk-fix__hint">{editing.text.trim() === '' ? c.editEmpty : c.editHint}</p>
                        <div className="cm-actions">
                          <CaminoButton disabled={editing.text.trim() === ''} onClick={() => { setEdits(prev => ({ ...prev, [item.skillKey]: editing.text.replace(/\s+/g, ' ').trim() })); setEditing(null) }}>{c.editSave}</CaminoButton>
                          <CaminoButton variant="quiet" onClick={() => setEditing(null)}>{c.correctCancel}</CaminoButton>
                        </div>
                      </div>
                    : <div className="cm-actions"><CaminoButton variant="quiet" disabled={busy} aria-label={fill(c.editDraftOf, { name: proposalName(item, catalog, lang) })} onClick={() => setEditing({ key: item.skillKey, text: edits[item.skillKey] ?? item.sentence })}>{c.editDraft}</CaminoButton></div>}
                  </div>
                ))}
              </fieldset>
              {asking && (
                <div className="cm-msg cm-msg--info bk-ask" role="alertdialog" aria-labelledby="bk-discard-h">
                  <span className="cm-msg__ico" aria-hidden="true">!</span>
                  <strong id="bk-discard-h">{c.discardAsk}</strong>
                  <p>{c.discardBody}</p>
                  <div className="cm-actions">
                    <CaminoButton busy={busy} onClick={() => { void discard() }}>{c.discardYes}</CaminoButton>
                    <CaminoButton variant="secondary" disabled={busy} onClick={() => setAsking(false)}>{c.discardNo}</CaminoButton>
                  </div>
                </div>
              )}
              <div className="bk-bottom">
                <span className="cm-muted bk-hint">{selected.length === 0 ? c.unselected : ''}</span>
                <CaminoButton variant="quiet" disabled={busy || asking} onClick={() => setAsking(true)}>{c.discard}</CaminoButton>
                <CaminoButton busy={busy} disabled={selected.length === 0 || asking} onClick={() => { void confirm() }}>{busy ? c.confirmBusy : confirmLabel(c, selected.length)}</CaminoButton>
              </div>
            </>
          )}
        {draft.proposals.length === 0 && <div className="bk-bottom"><CaminoButton to={MAP_ROUTE} variant="secondary">{c.backToMap}</CaminoButton></div>}
      </div>
    </CaminoScope>
  )
}

// ES-471: «Entrega» (paso 4 del camino): vista previa de la hoja de vida enriquecida y descarga del PDF. Diseño aprobado en ES-471 (comentario 13272, maqueta 6vNdGFWsLNFNWhfpoJzH1w).
// Todo el contenido lo arma el servidor solo con datos confirmados; aquí no se calcula ni se agrega nada. El contacto se escribe en pantalla y no se guarda.
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useLanguage } from '../i18n/useLanguage'
import { SpaceError } from '../space/api'
import { CaminoButton, CaminoScope, StateMessage } from './components'
import { REVIEW_ROUTE } from './caminoApi'
import { contactPreview, downloadResume, EMPTY_CONTACT, readDelivery, type Block, type Contact, type FactSource, type Delivery, type DeliveryDocument } from './delivery/deliveryApi'
import { deliveryCopy, type DeliveryCopy } from './delivery/deliveryCopy'
import './delivery/delivery.css'

type Read = { status: 'loading' } | { status: 'error' } | { status: 'off' } | { status: 'ready'; delivery: Delivery }
type Download = { status: 'idle' } | { status: 'busy' } | { status: 'done' } | { status: 'error'; code: string }

const blockText = (block: Block) => (block.kind === 'entry' || block.kind === 'story' || block.kind === 'card' ? block.title : block.text)

function Preview({ doc, contact, l }: { doc: DeliveryDocument; contact: Contact; l: DeliveryCopy }) {
  const line = contactPreview(contact)
  return (
    <article className="dl-cv" aria-label={l.previewLabel} lang={doc.lang}>
      <h2>{doc.header.name}</h2>
      {doc.header.headline && <p className="dl-cv__hl">{doc.header.headline.text}</p>}
      {line && <p className="dl-cv__ct">{line}</p>}
      {doc.sections.map(section => (
        <section key={section.key}>
          <h3>{section.heading}</h3>
          {section.blocks[0]?.kind === 'bullet'
            ? <ul>{section.blocks.map((b, i) => <li key={i}>{blockText(b)}</li>)}</ul>
            : section.blocks.map((b, i) => b.kind === 'entry'
              ? <p key={i}>{b.emphasis ? <b>{b.title}</b> : b.title}{b.detail ? ` · ${b.detail}` : ''}{b.dates ? <span className="dl-cv__yr"> ({b.dates})</span> : null}</p>
              : <p key={i}>{blockText(b)}</p>)}
        </section>
      ))}
    </article>
  )
}

function Sources({ doc, l }: { doc: DeliveryDocument; l: DeliveryCopy }) {
  const rows = doc.sections.flatMap(section => section.blocks.map(block => {
    const facts = block.sources.filter((s): s is FactSource => 'factId' in s) // v1 solo lee orígenes de hechos
    const origins = [...new Set(facts.map(s => s.origin))].map(o => (o === 'resume' ? l.fromResume : l.fromYou)).join(' / ')
    return { label: block.kind === 'inline' ? section.heading : blockText(block), origins, ids: facts.map(s => `#${s.factId}`).join(', ') }
  }))
  return (
    <details className="cm-why">
      <summary>{l.whyTitle}</summary>
      <div><p>{l.whyBody}</p>
        <ul className="dl-src">{rows.map((r, i) => <li key={i}><b>{r.label}</b><span>{r.origins} · {r.ids}</span></li>)}</ul>
      </div>
    </details>
  )
}

function ContactFields({ contact, onChange, disabled, invalidId, l }: { contact: Contact; onChange: (c: Contact) => void; disabled: boolean; invalidId?: string; l: DeliveryCopy }) {
  const id = useId()
  const field = (key: keyof Contact, label: string, type: string, autoComplete: string, extra: object = {}) => (
    <div className="cm-field" key={key}>
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <input id={`${id}-${key}`} className="cm-input" type={type} autoComplete={autoComplete} value={contact[key]} maxLength={200} disabled={disabled} aria-invalid={invalidId ? true : undefined} aria-describedby={invalidId} onChange={e => onChange({ ...contact, [key]: e.target.value })} {...extra} />
    </div>
  )
  return (
    <section className="cm-card" aria-labelledby={`${id}-t`}>
      <h2 className="dl-h2" id={`${id}-t`}>{l.contactTitle}</h2>
      <p className="dl-note">{l.contactHint}</p>
      <div className="dl-fgrid">
        {field('city', l.city, 'text', 'address-level2')}
        {field('email', l.email, 'email', 'email')}
        {field('phone', l.phone, 'tel', 'tel')}
        {field('link', l.link, 'url', 'url', { placeholder: 'https://', inputMode: 'url' })}
      </div>
    </section>
  )
}

export function DeliveryPage() {
  const { lang: appLang } = useLanguage(); const lang = appLang === 'en' ? 'en' : 'es'; const l = deliveryCopy[lang]
  const [read, setRead] = useState<Read>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [contact, setContact] = useState<Contact>(EMPTY_CONTACT)
  const [download, setDownload] = useState<Download>({ status: 'idle' })
  const lock = useRef(false)
  const messages = useRef<HTMLDivElement>(null); const errorId = useId()

  useEffect(() => {
    const controller = new AbortController()
    setRead({ status: 'loading' })
    readDelivery(lang, controller.signal).then(
      delivery => { if (!controller.signal.aborted) setRead({ status: 'ready', delivery }) },
      error => { if (!controller.signal.aborted) setRead(error instanceof SpaceError && (error.status === 404 || error.status === 403) ? { status: 'off' } : { status: 'error' }) },
    )
    return () => controller.abort()
  }, [lang, attempt])

  // Al terminar la descarga el botón vuelve a estar activo, pero mientras estuvo ocupado el foco se perdió: se lleva al mensaje de resultado (que además se anuncia).
  useEffect(() => { if (download.status === 'done' || download.status === 'error') messages.current?.focus() }, [download.status])
  const run = useCallback(async () => {
    if (lock.current) return
    lock.current = true; setDownload({ status: 'busy' })
    try { await downloadResume(lang, contact); setDownload({ status: 'done' }) }
    catch (error) { setDownload({ status: 'error', code: error instanceof SpaceError ? error.code || String(error.status) : '' }) }
    finally { lock.current = false }
  }, [lang, contact])

  const h1 = <><p className="cm-eyebrow">{l.eyebrow}</p><h1 className="cm-h1">{l.title}</h1></>
  const home = <CaminoButton to="/app/camino" variant="secondary">{l.home}</CaminoButton>
  let body
  if (read.status === 'loading') body = <>{h1}<StateMessage kind="loading" title={l.loadingTitle}>{l.loadingBody}</StateMessage></>
  else if (read.status === 'error') body = <>{h1}<StateMessage kind="error" title={l.previewErrorTitle} actions={<CaminoButton onClick={() => setAttempt(n => n + 1)}>{l.retry}</CaminoButton>}>{l.previewErrorBody}</StateMessage></>
  else if (read.status === 'off') body = <>{h1}<StateMessage kind="off" title={l.offTitle} actions={home}>{l.offBody}</StateMessage></>
  else if (read.delivery.state === 'blocked') body = <>{h1}<StateMessage kind="info" title={l.blockedTitle} actions={<CaminoButton to={REVIEW_ROUTE}>{l.blockedAction}</CaminoButton>}>{l.blockedBody}</StateMessage></>
  else {
    const { document: doc, counts } = read.delivery
    const left = counts.pending + counts.needsReview
    const busy = download.status === 'busy'
    const errorKind = download.status === 'error' ? download.code : ''
    const errorText = errorKind === 'invalid_contact' ? [l.contactErrorTitle, l.contactErrorBody] : errorKind === 'document_too_long' ? [l.tooLongTitle, l.tooLongBody]
      : errorKind === 'rate_limited' || errorKind === '429' ? [l.rateTitle, l.rateBody] : [l.downloadErrorTitle, l.downloadErrorBody]
    body = <>
      {h1}<p className="cm-lede">{l.lede}</p>
      <div ref={messages} tabIndex={-1} className="dl-msg" id={errorId}>
      {download.status === 'error' && <StateMessage kind="error" title={errorText[0]}>{errorText[1]}</StateMessage>}
      {download.status === 'done' && <StateMessage kind="saved" title={l.savedTitle}>{l.savedBody}</StateMessage>}
      </div>
      {doc!.omitted > 0 && <StateMessage kind="info" title={l.omittedTitle}>{l.omittedBody}</StateMessage>}
      {left > 0 && <StateMessage kind="info" title={l.leftOutTitle} actions={<CaminoButton to={REVIEW_ROUTE} variant="secondary">{l.review}</CaminoButton>}>{l.leftOut(counts.pending, counts.needsReview)}</StateMessage>}
      <div className="dl-split">
        <div><Preview doc={doc!} contact={contact} l={l} /></div>
        <div>
          <section className="cm-card"><h2 className="dl-h2">{l.atsTitle}</h2><ul className="dl-list"><li>{l.ats1}</li><li>{l.ats2}</li><li>{l.ats3}</li></ul><p className="dl-note">{l.noPromise}</p></section>
          <ContactFields contact={contact} onChange={c => { setContact(c); if (errorKind === 'invalid_contact') setDownload({ status: 'idle' }) }} disabled={busy} invalidId={errorKind === 'invalid_contact' ? errorId : undefined} l={l} />
          <Sources doc={doc!} l={l} />
        </div>
      </div>
      <div className="cm-actions">
        <CaminoButton to={REVIEW_ROUTE} variant="secondary">{l.fix}</CaminoButton>
        <CaminoButton busy={busy} onClick={run}>{busy ? l.generating : download.status === 'done' ? l.again : l.download}</CaminoButton>
      </div>
    </>
  }
  return (
    <CaminoScope>
      <div className="cm-page">
        {body}
        <p className="dl-note dl-foot">{l.disclaimer}</p>
      </div>
    </CaminoScope>
  )
}

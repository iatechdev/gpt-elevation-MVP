// ES-493: piezas comunes de «Entrega v2»: encabezado con las 4 partes, pasarela de lectura (cargando / error / no disponible / vacío), casilla, vista previa y orígenes.
import { useId, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../../i18n/useLanguage'
import { CaminoButton, StateMessage } from '../../components'
import { REVIEW_ROUTE } from '../../caminoApi'
import { contactPreview, type Block, type Contact, type Delivery, type DeliveryDocument } from '../deliveryApi'
import { v2Copy, type DeliveryV2Copy } from '../deliveryV2Copy'
import { useDelivery } from '../deliveryStore'

// eslint-disable-next-line react-refresh/only-export-components -- constantes de ruta compartidas por las partes
export const PART_PATHS = ['entra', 'competencias', 'vista-previa', 'descargar'] as const
export const BASE = '/app/delivery'
// eslint-disable-next-line react-refresh/only-export-components -- gancho de textos
export function useV2() { const { lang } = useLanguage(); const code = lang === 'en' ? 'en' : 'es'; return { l: v2Copy[code], ui: code as 'es' | 'en' } }

type TitleKey = keyof DeliveryV2Copy['titles']
export function PartHeader({ part, title, l }: { part: number | null; title: TitleKey; l: DeliveryV2Copy }) {
  const [a, b, c] = l.titles[title]
  return (
    <>
      <p className="cm-eyebrow">{l.eyebrow}</p>{/* ES-519: un solo contador («Paso 5 de 5»); la parte actual la marca la fila de partes (aria-current) */}
      <h1 className="cm-h1">{a}<em>{b}</em>{c}</h1>
      <ol className="dl-parts" aria-label={l.partsLabel}>
        {l.parts.map((name, i) => (
          <li key={name}><Link className={`cm-chip dl-part${part === i + 1 ? ' dl-part--now' : part !== null && i + 1 < part ? ' dl-part--done' : ''}`} to={`${BASE}/${PART_PATHS[i]}`} aria-current={part === i + 1 ? 'step' : undefined}>{i + 1} · {name}</Link></li>
        ))}
      </ol>
    </>
  )
}

/** Muestra el estado de la lectura; si ya hay datos, entrega la entrega lista a `children`. */
export function Gate({ part, title, children }: { part: number | null; title: TitleKey; children: (d: Extract<Delivery, { state: 'ready' }>) => ReactNode }) {
  const { l } = useV2(); const s = useDelivery(); const head = <PartHeader part={part} title={title} l={l} />
  const r = s.read
  let body: ReactNode
  if (r.status === 'loading') body = <StateMessage kind="loading" title={l.loadingTitle}>{l.loadingBody}</StateMessage>
  else if (r.status === 'error') body = <StateMessage kind="error" title={title === 'kw' ? l.errKw : title === 'pv' ? l.errPv : l.errorTitle} actions={<><CaminoButton onClick={s.reload}>{l.retry}</CaminoButton><CaminoButton to="/app/camino" variant="quiet">{l.backMap}</CaminoButton></>}>{l.errorBody}</StateMessage>
  else if (r.status === 'off') body = <StateMessage kind="off" title={l.offTitle} actions={<CaminoButton to="/app/camino" variant="secondary">{l.home}</CaminoButton>}>{l.offBody}</StateMessage>
  else if (r.delivery.state === 'blocked') body = <StateMessage kind="info" title={l.emptyTitle} actions={<CaminoButton to={REVIEW_ROUTE}>{l.emptyAction}</CaminoButton>}>{l.emptyBody}</StateMessage>
  else body = children(r.delivery as Extract<Delivery, { state: 'ready' }>)
  return <>{head}{body}</>
}

export function CheckRow({ checked, onChange, label, tag, disabled }: { checked: boolean; onChange: (on: boolean) => void; label: ReactNode; tag?: ReactNode; disabled?: boolean }) {
  return (
    <label className="dl-opt">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />
      <span><b>{label}</b>{tag && <span className="dl-opt__tag">{tag}</span>}</span>
    </label>
  )
}

export function Bar({ info, children }: { info?: string; children: ReactNode }) {
  return <div className="dl-bar">{info && <span className="dl-bar__info">{info}</span>}<div className="cm-actions">{children}</div></div>
}

const blockTitle = (b: Block) => (b.kind === 'entry' || b.kind === 'story' || b.kind === 'card' ? b.title : b.text)
export function Preview({ doc, contact, l, profileText }: { doc: DeliveryDocument; contact: Contact; l: DeliveryV2Copy; profileText: string | null }) {
  const line = contactPreview(contact)
  return (
    <article className="dl-cv" aria-label={l.previewLabel} lang={doc.lang}>
      <h2>{doc.header.name}</h2>
      {doc.header.headline && <p className="dl-cv__hl">{doc.header.headline.text}</p>}
      {doc.header.objective && <p className="dl-cv__hl"><b>{doc.header.objective.label}: {doc.header.objective.text}</b></p>}
      <p className="dl-cv__ct">{line || l.contactPlaceholder}</p>
      {doc.sections.map(section => (
        <section key={section.key}>
          <h3>{section.heading}</h3>
          {section.key === 'contribution'
            ? <div className="dl-cards">{section.blocks.map((b, i) => b.kind === 'card' && <div key={i}><b>{b.title}</b>{b.text && <><br />{b.text}</>}</div>)}</div>
            : section.blocks.map((b, i) => {
              if (b.kind === 'bullet') return <ul key={i}><li>{b.text}</li></ul>
              if (b.kind === 'story') return <div key={i}><p><b>{b.title}</b></p>{b.lines.length > 0 && <ul>{b.lines.map((x, k) => <li key={k}>{x}</li>)}</ul>}</div>
              if (b.kind === 'entry') return <p key={i}>{b.emphasis ? <b>{b.title}</b> : b.title}{b.detail ? ` · ${b.detail}` : ''}{b.dates ? <span className="dl-cv__yr"> ({b.dates})</span> : null}</p>
              if (b.kind === 'inline') return <p key={i}>{b.heading && <b>{b.heading}: </b>}{section.key === 'profile' && b.generated && profileText ? profileText : b.text}</p>
              return null
            })}
        </section>
      ))}
    </article>
  )
}

export function Sources({ doc, l }: { doc: DeliveryDocument; l: DeliveryV2Copy }) {
  const rows = doc.sections.flatMap(section => section.blocks.map(b => {
    const origins = [...new Set(b.sources.map(s => ('factId' in s ? (s.origin === 'resume' ? l.fromResume : l.fromYou) : 'term' in s ? (s.origin === 'catalog' ? l.termsCatalogTag : l.fromYou) : s.origin === 'talk' ? l.fromTalk : l.fromMap)))].join(' / ')
    return { label: b.kind === 'inline' ? (b.heading ?? section.heading) : blockTitle(b), origins }
  }))
  return (
    <details className="cm-why">
      <summary>{l.whyTitle}</summary>
      <div><p>{l.whyBody}</p><ul className="dl-src">{rows.map((r, i) => <li key={i}><b>{r.label}</b><span>{r.origins}</span></li>)}</ul></div>
    </details>
  )
}

export function ContactFields({ contact, onChange, disabled, invalid, describedBy, l }: { contact: Contact; onChange: (c: Contact) => void; disabled: boolean; invalid: boolean; describedBy?: string; l: DeliveryV2Copy }) {
  const id = useId()
  const field = (key: keyof Contact, label: string, type: string, autoComplete: string, extra: object = {}) => (
    <div className="cm-field" key={key}>
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <input id={`${id}-${key}`} className="cm-input" type={type} autoComplete={autoComplete} value={contact[key]} maxLength={200} disabled={disabled} aria-invalid={invalid ? true : undefined} aria-describedby={invalid ? describedBy : undefined} onChange={e => onChange({ ...contact, [key]: e.target.value })} {...extra} />
    </div>
  )
  return (
    <section className="cm-card" aria-labelledby={`${id}-t`}>
      <h2 className="dl-h2" id={`${id}-t`}>{l.contactTitle}</h2><p className="dl-note">{l.contactHint}</p>
      <div className="dl-fgrid">{field('city', l.city, 'text', 'address-level2')}{field('email', l.email, 'email', 'email')}{field('phone', l.phone, 'tel', 'tel')}{field('link', l.link, 'url', 'url', { placeholder: 'https://', inputMode: 'url' })}</div>
    </section>
  )
}

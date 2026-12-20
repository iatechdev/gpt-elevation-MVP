// ES-493 · «Revisar traducción»: original y traducción lado a lado, editable; aprobarla habilita el PDF en inglés. Nada se guarda en el servidor.
import { useId, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CaminoButton, StateMessage } from '../../components'
import { useDelivery } from '../deliveryStore'
import { maxChars } from '../deliveryTranslation'
import { Bar, PartHeader, BASE, useV2 } from './shared'

export function ReviewPage() {
  const { l } = useV2(); const s = useDelivery(); const id = useId(); const p = s.tr.proposal; const go = useNavigate(); const [ack, setAck] = useState(false)
  const head = <PartHeader part={4} title="tr" l={l} />
  if (!p || s.trState === 'stale') return <>{head}<StateMessage kind="info" title={s.trState === 'stale' ? l.staleTitle : l.trNone} actions={<CaminoButton to={`${BASE}/descargar`}>{l.trGoTranslate}</CaminoButton>}>{s.trState === 'stale' ? l.staleBody : ''}</StateMessage></>
  const sel = s.read.status === 'ready' ? s.read.delivery.selection : null
  const rowTitle = (itemId: string) => { const m = /^([fe])(\d+)/.exec(itemId); if (!m) return ''; if (m[1] === 'e') return l.secLogros; const f = sel?.facts.find(x => x.key === 'f' + m[2]); return f ? (l.sec[f.section] ?? '') : '' }
  const checked = s.tr.reviewed || ack
  return <>
    <Link className="dl-back" to={`${BASE}/descargar`}>{l.trBack}</Link>
    {head}<p className="cm-lede">{l.ledes.tr}</p>
    <StateMessage kind="info" title={l.trBannerTitle}>{l.trBannerBody}</StateMessage>
    <ul className="dl-tr" aria-label={l.trTitle}>
      {p.items.map((it, k) => {
        const value = s.tr.edits[it.id] ?? it.translation; const max = maxChars(it.original); const edited = s.tr.edits[it.id] !== undefined; const title = rowTitle(it.id)
        return (
          <li key={it.id} className="dl-tr__row">
            <h2 className="dl-tr__t">{title}</h2>
            <div><span className="dl-tr__k">{l.trOrig}</span><p className="dl-tr__o">{it.original}</p></div>
            <div className="cm-field">
              <label htmlFor={`${id}-${k}`} className="dl-tr__k">{l.trLabel}<span className="dl-sr"> — {title || it.original.slice(0, 40)}</span></label>
              <textarea id={`${id}-${k}`} className="cm-input" value={value} maxLength={max} aria-describedby={`${id}-${k}-c`} onChange={e => { setAck(false); s.setEdit(it.id, e.target.value) }} />
              <span className="cm-field__count" id={`${id}-${k}-c`}>{l.trLimit(value.length, max)}</span>
              {edited && <CaminoButton variant="quiet" onClick={() => s.restore(it.id)}>{l.trRestore}</CaminoButton>}
            </div>
          </li>)
      })}
    </ul>
    <section className="cm-card"><label className="dl-opt"><input type="checkbox" checked={checked} onChange={e => { setAck(e.target.checked); if (!e.target.checked) s.approve(false) }} /><span><b>{l.trAckLabel}</b><span>{l.trAckHint}</span></span></label></section>
    {s.trState === 'approved' && <div role="status"><StateMessage kind="saved" title={l.trApproved} /></div>}
    <Bar info={checked ? undefined : l.trMissing}>
      <CaminoButton to={`${BASE}/descargar`} variant="secondary">{l.trBackBtn}</CaminoButton>
      <CaminoButton disabled={!checked} onClick={() => { s.approve(true); go(`${BASE}/descargar`) }}>{l.trApproveBtn}</CaminoButton>
    </Bar>
  </>
}

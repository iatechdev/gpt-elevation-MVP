// ES-493 · «Revisar traducción»: original y traducción lado a lado, editable; aprobarla habilita el PDF en inglés. Nada se guarda en el servidor.
import { useId } from 'react'
import { CaminoButton, StateMessage } from '../../components'
import { useDelivery } from '../deliveryStore'
import { maxChars } from '../deliveryTranslation'
import { Bar, PartHeader, BASE, useV2 } from './shared'

export function ReviewPage() {
  const { l } = useV2(); const s = useDelivery(); const id = useId(); const p = s.tr.proposal
  const head = <PartHeader part={null} title="tr" l={l} />
  if (!p || s.trState === 'stale') return <>{head}<StateMessage kind="info" title={s.trState === 'stale' ? l.staleTitle : l.trNone} actions={<CaminoButton to={`${BASE}/descargar`}>{l.trGoTranslate}</CaminoButton>}>{s.trState === 'stale' ? l.staleBody : ''}</StateMessage></>
  return <>
    {head}<p className="cm-lede">{l.ledes.tr}</p>
    <ul className="dl-tr" aria-label={l.trTitle}>
      {p.items.map((it, k) => {
        const value = s.tr.edits[it.id] ?? it.translation; const max = maxChars(it.original); const edited = s.tr.edits[it.id] !== undefined
        return (
          <li key={it.id} className="dl-tr__row">
            <div><span className="dl-tr__k">{l.trOriginal}</span><p className="dl-tr__o">{it.original}</p></div>
            <div className="cm-field">
              <label htmlFor={`${id}-${k}`}>{l.trTranslation(it.original.length > 60 ? `${it.original.slice(0, 60)}…` : it.original)}</label>
              <textarea id={`${id}-${k}`} className="cm-input" value={value} maxLength={max} aria-describedby={`${id}-${k}-c`} onChange={e => s.setEdit(it.id, e.target.value)} />
              <span className="cm-field__count" id={`${id}-${k}-c`}>{l.trLimit(value.length, max)}</span>
              {edited && <CaminoButton variant="quiet" onClick={() => s.restore(it.id)}>{l.trRestore}</CaminoButton>}
            </div>
          </li>)
      })}
    </ul>
    <label className="dl-opt dl-opt--plain dl-approve"><input type="checkbox" checked={s.tr.reviewed} onChange={e => s.approve(e.target.checked)} /><span><b>{l.trApprove}</b></span></label>
    {s.trState === 'approved' && <div role="status"><StateMessage kind="saved" title={l.trApproved} /></div>}
    <Bar><CaminoButton to={`${BASE}/descargar`} variant="secondary">{l.back}</CaminoButton>{s.trState === 'approved' ? <CaminoButton to={`${BASE}/descargar`}>{l.trGoDownload}</CaminoButton> : <CaminoButton disabled onClick={() => undefined}>{l.trGoDownload}</CaminoButton>}</Bar>
  </>
}

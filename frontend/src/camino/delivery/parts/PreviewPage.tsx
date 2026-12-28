// ES-493 · Parte 3 «Vista previa»: la hoja tal como saldrá (el servidor la arma con lo confirmado y lo elegido); en inglés se aplica el texto traducido que haya.
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CaminoButton, StateMessage } from '../../components'
import { useDelivery } from '../deliveryStore'
import { applyTexts, textsOf } from '../deliveryTranslation'
import { Bar, CheckRow, Gate, Preview, Sources, BASE, useV2 } from './shared'

export function PreviewPage() { return <Gate part={3} title="pv">{d => <Body d={d} />}</Gate> }

type Ready = Parameters<Parameters<typeof Gate>[0]['children']>[0]
function Body({ d }: { d: Ready }) {
  const { l } = useV2(); const s = useDelivery(); const [showOrigins, setShowOrigins] = useState(true) // ES-543: las etiquetas son solo de esta vista
  const seg = (lang: 'es' | 'en') => <button type="button" className="dl-seg" aria-pressed={s.outLang === lang} onClick={() => s.setOutLang(lang)}>{lang === 'es' ? l.es : l.en}</button>
    const doc = useMemo(() => {
      const base = d.document
      return s.outLang === 'en' && s.tr.proposal && s.trState !== 'stale' ? applyTexts(base, textsOf(s.tr.proposal, s.tr.edits)) : base
    }, [d.document, s.outLang, s.tr.proposal, s.tr.edits, s.trState])
    // ES-530 (QA B1): los logros que quedan fuera los cuenta el aviso «Incluimos x de n logros»; aquí solo datos y palabras clave, para no repetir el aviso.
    const left = d.selection ? d.selection.facts.filter(x => x.excluded).length + d.selection.keywords.filter(x => x.excluded && !x.withoutBacking).length : 0
    const sections = new Set(doc.sections.map(x => x.key))
    return <>
      <p className="cm-lede">{l.ledes.pv}</p>
      <div className="dl-mini"><b id="dl-viewin">{l.viewIn}</b><span className="dl-segs" role="group" aria-labelledby="dl-viewin">{seg('es')}{seg('en')}</span></div>
      {s.outLang === 'en' && s.trState === 'approved' && <StateMessage kind="saved" title={l.reviewedTitle}>{l.reviewedBody}</StateMessage>}
      {s.outLang === 'en' && (s.trState === 'pending') && <StateMessage kind="info" title={l.unreviewedTitle} actions={<CaminoButton to={`${BASE}/traduccion`} variant="secondary">{l.reviewIt}</CaminoButton>}>{l.unreviewedBody}</StateMessage>}
      {s.outLang === 'en' && (s.trState === 'none' || s.trState === 'failed' || s.trState === 'busy') && <StateMessage kind="info" title={l.notTranslatedTitle} actions={<CaminoButton to={`${BASE}/descargar`} variant="secondary">{l.translateBtn}</CaminoButton>}>{l.notTranslatedBody}</StateMessage>}
      {s.outLang === 'en' && s.trState === 'stale' && <StateMessage kind="info" title={l.staleTitle} actions={<CaminoButton to={`${BASE}/descargar`} variant="secondary">{l.translateAgain}</CaminoButton>}>{l.staleBody}</StateMessage>}
      {d.selection && d.selection.stories.some(x => x.excluded) && <StateMessage kind="info" title={l.achievementsIncluded(d.selection.stories.filter(x => !x.excluded).length, d.selection.stories.length)}>{l.leftOutBody}</StateMessage>}
      {typeof d.pages === 'number' && d.pages > 2 && <StateMessage kind="info" title={l.pagesNotice(d.pages)} />}
      {left > 0 && <StateMessage kind="info" title={l.leftOut(left)}>{l.leftOutBody}</StateMessage>}
      {doc.omitted > 0 && <StateMessage kind="info" title={l.omittedTitle}>{l.omittedBody}</StateMessage>}
      <div className="dl-split">
        <div><CheckRow checked={showOrigins} onChange={setShowOrigins} label={l.showOrigins} /><p className="dl-note">{l.originsNote}</p><Preview doc={doc} contact={s.contact} l={l} profileText={s.profileOn ? s.profileText : null} showOrigins={showOrigins} /></div>
        <div>
          <section className="cm-card"><h2 className="dl-h2">{l.atsTitle}</h2><ul className="dl-list">{l.ats.map(x => <li key={x}>{x}</li>)}</ul><p className="dl-note">{l.noPromise}</p></section>
          <section className="cm-card"><h2 className="dl-h2">{l.whereTitle}</h2>
            <table className="dl-table"><thead><tr><th scope="col">{l.secCol}</th><th scope="col">{l.fromCol}</th></tr></thead>
              <tbody>{(['profile', 'contribution', 'skill', 'achievement', 'experience'] as const).filter(k => sections.has(k)).map(k => <tr key={k}><td>{l.where[k][0]}</td><td>{l.where[k][1]}</td></tr>)}</tbody></table></section>
          <Sources doc={doc} l={l} />
        </div>
      </div>
      <Bar><Link className="cm-btn cm-btn--s" to={`${BASE}/competencias`}>{l.back}</Link><CaminoButton to={`${BASE}/descargar`}>{l.goDownload}</CaminoButton></Bar>
    </>
}

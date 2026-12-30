// ES-493 · Parte 4 «Descargar»: idioma (español o inglés; «ambos» va en otro PR), traducción con consentimiento, contacto y PDF.
import { useEffect, useId, useRef } from 'react'
import { CaminoButton, StateMessage } from '../../components'
import { useDelivery } from '../deliveryStore'
import { Bar, ContactFields, Gate, ReviewNotice, BASE, useV2 } from './shared'
import type { DeliveryV2Copy } from '../deliveryV2Copy'

const hour = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }

function TrMessage({ l }: { l: DeliveryV2Copy }) {
  const s = useDelivery(); const f = s.tr.failure
  if (s.trState === 'busy') return <div role="status"><StateMessage kind="loading" title={l.busyTitle}>{l.busyBody}</StateMessage></div>
  if (s.trState === 'pending') return <StateMessage kind="info" title={l.pendingTitle} actions={<CaminoButton to={`${BASE}/traduccion`}>{l.reviewIt}</CaminoButton>}>{l.pendingBody}</StateMessage>
  if (s.trState === 'stale') return <StateMessage kind="info" title={l.staleTitle}>{l.staleBody}</StateMessage>
  if (s.trState === 'approved') return <StateMessage kind="saved" title={l.okTitle}>{l.okBody}</StateMessage>
  if (s.trState === 'none' && s.needsEn) return <StateMessage kind="info" title={l.notTranslatedTitle}>{l.notTranslatedBody}</StateMessage>
  if (!f) return null
  const when = s.tr.resetsAt ? hour(s.tr.resetsAt) : ''
  const again = <CaminoButton variant="secondary" onClick={s.translate} disabled={!s.approveAi}>{l.retry}</CaminoButton>
  if (f === 'limit') return <StateMessage kind="off" title={l.limitTitle}>{l.limitBody}{when ? l.limitAt(when) : ''}</StateMessage>
  if (f === 'unavailable') return <StateMessage kind="off" title={l.unavailTitle}>{l.unavailBody}</StateMessage>
  if (f === 'rate') return <StateMessage kind="off" title={l.rateTitle}>{l.rateBody}</StateMessage>
  if (f === 'tooLong') return <StateMessage kind="error" title={l.tooLongTitle} actions={<CaminoButton to={`${BASE}/entra`} variant="secondary">{l.parts[0]}</CaminoButton>}>{l.tooLongBody}</StateMessage>
  if (f === 'nothing') return <StateMessage kind="info" title={l.nothingTitle}>{l.nothingBody}</StateMessage>
  return <StateMessage kind="error" title={l.failTitle} actions={again}>{l.failBody}</StateMessage>
}

export function DownloadPage() {
  const { l } = useV2(); const s = useDelivery(); const id = useId(); const msg = useRef<HTMLDivElement>(null)
  useEffect(() => { if (s.download.status === 'done' || s.download.status === 'error' || s.downloads.en.status === 'done' || s.downloads.en.status === 'error') msg.current?.focus() }, [s.download.status, s.downloads.en.status])
  const busy = s.downloads.es.status === 'busy' || s.downloads.en.status === 'busy'; const tBusy = s.trState === 'busy'
  const codeOf = (d: typeof s.download) => d.status === 'error' ? d.code : ''; const code = s.both ? (codeOf(s.downloads.es) || codeOf(s.downloads.en)) : codeOf(s.download)
  const dlFor = (code: string) => code === 'invalid_contact' ? [l.contactErrorTitle, l.contactErrorBody] : code === 'document_too_long' ? [l.tooLongDocTitle, l.tooLongDocBody]
    : code === 'rate_limited' || code === '429' ? [l.pdfRateTitle, l.pdfRateBody] : code === 'source_changed' ? [l.staleTitle, l.staleBody] : [l.downloadErrorTitle, l.downloadErrorBody]
  const dl = dlFor(code)
  const chip = (cls: string, text: string) => <span className={`cm-chip ${cls}`}>{text}</span>
  const enChip = s.trState === 'approved' ? chip('cm-chip--ok', l.stApproved) : s.trState === 'pending' ? chip('dl-chip--rev', l.stPending) : s.trState === 'stale' ? chip('dl-chip--rev', l.stStale) : s.trState === 'busy' ? chip('dl-chip--rev', l.stBusy) : s.trState === 'failed' ? chip('dl-chip--no', l.stFailed) : chip('', l.stNone)
  return (
    <Gate part={4} title="dl">{d => <>
      <p className="cm-lede">{l.ledes.dl}</p>
      <section className="cm-card"><h2 className="dl-h2">{l.dlLangTitle}</h2><p className="dl-note">{l.dlLangHint}</p>
        <div className="dl-opts" role="radiogroup" aria-label={l.dlLangTitle}>
          {(['es', 'en', 'both'] as const).map(code2 => (
            <label className="dl-opt" key={code2}><input type="radio" name={`${id}-lang`} checked={(s.both ? 'both' : s.outLang) === code2} disabled={busy || tBusy} onChange={() => s.chooseTarget(code2)} />
              <span><b>{code2 === 'es' ? l.onlyEs : code2 === 'en' ? l.onlyEn : l.onlyBoth}</b><span className="dl-opt__tag">{code2 === 'es' ? l.fileEs : code2 === 'en' ? l.fileEn : l.fileBoth}</span></span></label>))}
        </div></section>
      <div ref={msg} tabIndex={-1} className="dl-msg" id={`${id}-m`}>
        {!s.both && s.download.status === 'error' && <StateMessage kind="error" title={dl[0]}>{dl[1]}</StateMessage>}
        {!s.both && s.download.status === 'done' && <StateMessage kind="saved" title={l.savedTitle}>{l.savedBody}</StateMessage>}
        {s.both && (['es', 'en'] as const).map(lang => { const d = s.downloads[lang]; const f = lang === 'es' ? l.fileEs : l.fileEn; const m = dlFor(codeOf(d))
          return d.status === 'done' ? <StateMessage key={lang} kind="saved" title={l.fileDone(f)}>{l.fileDoneBody}</StateMessage>
            : d.status === 'error' ? <StateMessage key={lang} kind="error" title={codeOf(d) === 'invalid_contact' || codeOf(d) === 'document_too_long' || codeOf(d) === 'rate_limited' || codeOf(d) === '429' || codeOf(d) === 'source_changed' ? `${l.fileFail(f)} · ${m[0]}` : l.fileFail(f)}>{codeOf(d) === 'invalid_contact' || codeOf(d) === 'document_too_long' || codeOf(d) === 'rate_limited' || codeOf(d) === '429' || codeOf(d) === 'source_changed' ? m[1] : l.fileFailBody}</StateMessage> : null })}
      </div>
      {s.needsEn && <TrMessage l={l} />}
      {s.needsEn && <section className="cm-card"><h2 className="dl-h2">{l.statusTitle}</h2>
        <ul className="dl-status"><li><b>{l.nameEs}</b> <span className="dl-note">{l.original}</span> {chip('cm-chip--ok', l.stReady)}</li><li><b>{l.nameEn}</b> {enChip}</li></ul>
        {s.needsEn && s.trState !== 'approved' && <div className="dl-ai">
          <label className="dl-opt dl-opt--plain"><input type="checkbox" checked={s.approveAi} disabled={tBusy} onChange={e => s.setApproveAi(e.target.checked)} /><span>{l.approveAi}</span></label>
          <CaminoButton variant={s.trState === 'pending' ? 'quiet' : 'primary'} busy={tBusy} disabled={!s.approveAi || tBusy} onClick={s.translate}>{tBusy ? l.translatingBtn : s.trState === 'stale' || s.trState === 'pending' ? l.translateAgain : l.translateBtn}</CaminoButton></div>}
      </section>}
      {s.needsEn && <section className="cm-card"><h2 className="dl-h2">{l.aboutTitle}</h2><ul className="dl-list">{l.about.map(x => <li key={x}>{x}</li>)}</ul></section>}
      <ReviewNotice doc={d.document} contact={s.contact} selection={d.selection} pages={d.pages} target={s.both ? 'both' : s.outLang} profileOn={s.profileOn} contribOn={s.contribOn} l={l} />
      <ContactFields contact={s.contact} onChange={c => { s.setContact(c); if (code === 'invalid_contact') s.setDownload({ status: 'idle' }) }} disabled={busy} invalid={code === 'invalid_contact'} describedBy={`${id}-m`} l={l} />
      <Bar info={!s.entryConfirmed ? l.needConfirm : s.both ? l.bothNote : !s.canDownload ? l.needReview : undefined}>
        <CaminoButton to={`${BASE}/vista-previa`} variant="secondary">{l.back}</CaminoButton>
        {s.needsEn && s.trState === 'pending' && <CaminoButton to={`${BASE}/traduccion`}>{l.reviewIt}</CaminoButton>}
        {s.both ? <>
          <CaminoButton variant={s.trState === 'pending' ? 'secondary' : 'primary'} busy={s.downloads.es.status === 'busy'} disabled={!s.canDownloadLang('es') || busy} onClick={() => void s.run('es')}>{s.downloads.es.status === 'busy' ? l.downloadingBtn : s.downloads.es.status === 'done' ? l.dlEsAgain : l.dlEs}</CaminoButton>
          <CaminoButton variant={s.trState === 'pending' ? 'secondary' : 'primary'} busy={s.downloads.en.status === 'busy'} disabled={!s.canDownloadLang('en') || busy} onClick={() => void s.run('en')}>{s.downloads.en.status === 'busy' ? l.downloadingBtn : s.downloads.en.status === 'done' ? l.dlEnAgain : l.dlEn}</CaminoButton>
        </> : <CaminoButton variant={s.outLang === 'en' && s.trState === 'pending' ? 'secondary' : 'primary'} busy={busy} disabled={!s.canDownload || busy} onClick={() => void s.run()}>{busy ? l.downloadingBtn : s.download.status === 'done' ? l.downloadAgain : l.downloadBtn}</CaminoButton>}
      </Bar>
    </>}</Gate>
  )
}

// ES-493 · Parte 1 «Qué entra»: casillas para dejar fuera líneas sueltas (clave por origen, ES-494) y los dos bloques opcionales.
import { useDelivery } from '../deliveryStore'
import { CaminoButton, StateMessage } from '../../components'
import { Bar, CheckRow, Gate, BASE, useV2 } from './shared'
import { DirectionNotice, UseDirectionButton } from '../direction'

export function WhatGoesIn() {
  const { l } = useV2(); const s = useDelivery()
  return (
    <Gate part={1} title="in">{d => {
      const sel = d.selection; const doc = d.document
      if (!sel) return null
      const out = new Set(s.exclude); const off = (k: string) => out.has(k)
      const facts = sel.facts
      const backed = sel.keywords.some(k => !k.withoutBacking)
      const total = facts.length + sel.stories.length + sel.keywords.length + 1 + (backed ? 1 : 0)
      const inCount = facts.filter(f => !off(f.key)).length + sel.stories.filter(x => !off(x.key)).length + sel.keywords.filter(k => !off(k.key) && !k.withoutBacking).length + (s.profileOn ? 1 : 0) + (backed && s.contribOn ? 1 : 0)
      const hasCards = doc.sections.some(x => x.key === 'contribution')
      const profile = doc.sections.find(x => x.key === 'profile')?.blocks[0]
      const generated = profile && profile.kind === 'inline' ? profile.text : ''
      return <>
        <DirectionNotice />
        <p className="cm-lede">{l.ledes.in}</p>
        <p className="dl-count" role="status" aria-live="polite"><span className="cm-chip cm-chip--ok">{l.entran} <b>{inCount}</b> {l.of} <b>{total}</b></span><span className="dl-note">{l.countHint}</span>{s.saveState !== 'idle' && <span className={`dl-note dl-save dl-save--${s.saveState}`}>{s.saveState === 'saving' ? l.saving : s.saveState === 'saved' ? l.saved : l.saveFailed}</span>}{s.saveState === 'error' && <CaminoButton variant="quiet" onClick={s.retrySave}>{l.saveRetry}</CaminoButton>}</p>
        <section className="cm-card"><h2 className="dl-h2">{l.grpResume}</h2><p className="dl-note">{l.grpResumeHint}</p>
          <div className="dl-opts" role="group" aria-label={l.grpResume}>{facts.map(f => <CheckRow key={f.key} checked={!off(f.key)} onChange={on => s.setKeys([f.key], !on)} label={f.label} tag={<>{l.goesIn}{l.sec[f.section] ?? l.sec.experience}</>} />)}</div></section>
        <section className="cm-card"><h2 className="dl-h2">{l.grpTalk}</h2>
          {sel.stories.length === 0
            ? <StateMessage kind="off" title={l.noTalkTitle} actions={<CaminoButton to="/app/talk" variant="secondary">{l.noTalkAction}</CaminoButton>}>{l.noTalkBody}</StateMessage>
            : <><p className="dl-note">{l.grpTalkHint}</p><div className="dl-opts" role="group" aria-label={l.grpTalk}>{sel.stories.map(x => <CheckRow key={x.key} checked={!off(x.key)} onChange={on => s.setKeys([x.key], !on)} label={x.title} tag={<>{l.goesIn}{l.secLogros}</>} />)}</div></>}</section>
        <section className="cm-card"><h2 className="dl-h2">{l.grpMap}</h2>
          {sel.keywords.length === 0
            ? <StateMessage kind="off" title={l.noMapTitle} actions={<CaminoButton to="/app/skill-map" variant="secondary">{l.noMapAction}</CaminoButton>}>{l.noMapBody}</StateMessage>
            : <><p className="dl-note">{l.grpMapHint}</p><div className="dl-opts" role="group" aria-label={l.grpMap}>{sel.keywords.map(k => <CheckRow key={k.key} checked={!off(k.key) && !k.withoutBacking} disabled={k.withoutBacking} onChange={on => s.setKeys([k.key], !on)} label={k.label} tag={<>{l.goesIn}{l.secKw}</>} />)}</div></>}</section>
        <section className="cm-card"><h2 className="dl-h2">{l.optTitle}</h2><p className="dl-note">{l.optHint}</p>
          <div className="dl-opts">
            <CheckRow checked={s.profileOn} onChange={s.setProfileOn} label={l.profile} tag={l.profileGoes} />
            {s.profileOn && profile && <div className="cm-field dl-indent"><label htmlFor="dl-profile">{l.profileLabel}</label>
              <textarea id="dl-profile" className="cm-input" value={s.profileText ?? generated} maxLength={600} aria-describedby="dl-profile-h" onChange={e => s.setProfileText(e.target.value === generated ? null : e.target.value)} />
              <span className="cm-field__hint" id="dl-profile-h">{l.profileHint}</span>
              <UseDirectionButton onUse={s.setProfileText} />
              {s.profileText !== null && <CaminoButton variant="quiet" onClick={() => s.setProfileText(null)}>{l.profileReset}</CaminoButton>}</div>}
            {backed
              ? <><CheckRow checked={s.contribOn} onChange={s.setContribOn} label={l.contrib} tag={l.contribGoes} />
                {s.contribOn && hasCards && <><p className="dl-note dl-indent">{l.contribHint}</p><ul className="dl-chips dl-indent">{doc.sections.find(x => x.key === 'contribution')?.blocks.map((b, i) => b.kind === 'card' && <li key={i} className="cm-chip">{b.title}</li>)}</ul></>}</>
              : <StateMessage kind="off" title={`«${l.contrib}»`}>{l.noMapBody}</StateMessage>}
          </div></section>
        <section className="cm-card"><h2 className="dl-h2">{l.neverTitle}</h2><ul className="dl-list">{l.never.map(x => <li key={x}>{x}</li>)}</ul><p className="dl-note">{l.contactLater}</p></section>
        <Bar info={l.nextKw}><CaminoButton to="/app/camino" variant="secondary">{l.backMap}</CaminoButton><CaminoButton to={`${BASE}/competencias`}>{l.cont}</CaminoButton></Bar>
      </>
    }}</Gate>
  )
}

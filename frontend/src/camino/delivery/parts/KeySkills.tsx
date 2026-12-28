// ES-493 · Parte 2 «Competencias clave»: por categoría (territorio principal), con su respaldo a la vista. El nivel solo se informa aquí; nunca entra en la hoja.
import { useDelivery } from '../deliveryStore'
import { CaminoButton, StateMessage } from '../../components'
import { REVIEW_ROUTE } from '../../caminoApi'
import type { SelKeyword } from '../deliveryApi'
import { Bar, CheckRow, Gate, BASE, useV2 } from './shared'
import { RoleTerms } from './RoleTerms'

export function KeySkills() {
  const { l } = useV2(); const s = useDelivery()
  return (
    <Gate part={2} title="kw">{d => {
      const sel = d.selection; if (!sel) return null
      const out = new Set(s.exclude)
      const skillFacts = sel.facts.filter(f => f.section === 'skill')
      const groups = new Map<string, { label: string; items: SelKeyword[] }>()
      for (const k of sel.keywords) { const id = k.territory?.id ?? ''; if (!groups.has(id)) groups.set(id, { label: k.territory?.label ?? l.otherCat, items: [] }); groups.get(id)!.items.push(k) }
      if (sel.keywords.length === 0 && skillFacts.length === 0) return <>
        <StateMessage kind="off" title={l.kwNoneTitle} actions={<CaminoButton to={REVIEW_ROUTE}>{l.emptyAction}</CaminoButton>}>{l.kwNoneBody}</StateMessage>
        <Bar><CaminoButton to={`${BASE}/entra`} variant="secondary">{l.back}</CaminoButton></Bar></>
      const reinclude = (k: SelKeyword) => s.setKeys([k.key, ...k.backers.map(b => b.key)], false)
      return <>
        <p className="cm-lede">{l.ledes.kw}</p>
        <StateMessage kind="info" title={l.notByRoleTitle}>{l.notByRoleBody}</StateMessage>
        {[...groups.entries()].map(([id, g]) => (
          <section className="cm-card" key={id || 'other'}><h2 className="dl-h2">{g.label}</h2>
            <ul className="dl-kw">{g.items.map(k => (
              <li key={k.key}>
                <CheckRow checked={!k.excluded} disabled={k.withoutBacking} onChange={on => s.setKeys([k.key], !on)} label={k.label} tag={<span className="cm-chip">{l.fromMap}</span>} />
                {k.withoutBacking
                  ? <p className="dl-note dl-indent">{l.kwNoBackBody} <CaminoButton variant="quiet" onClick={() => reinclude(k)}>{l.kwReinclude}</CaminoButton></p>
                  : <details className="dl-indent"><summary>{l.seeBacking}<span className="dl-sr"> {k.label}</span></summary>
                    <p className="dl-note">{l.fromMap}{k.level !== null ? ` · ${l.level(k.level)}` : ''} · {l.backings(k.backerCount)}</p>
                    {k.backers.map(b => <blockquote className="dl-quote" key={b.key}>«{b.title}»</blockquote>)}</details>}
              </li>))}</ul></section>))}
        {skillFacts.length > 0 && <section className="cm-card"><h2 className="dl-h2">{l.resumeTools}</h2>
          <ul className="dl-kw">{skillFacts.map(f => <li key={f.key}><CheckRow checked={!out.has(f.key)} onChange={on => s.setKeys([f.key], !on)} label={f.label} tag={<span className="cm-chip">{l.fromResume}</span>} /></li>)}</ul></section>}
        <p className="dl-note">{l.kwNever}</p>
        <RoleTerms />
        <Bar info={l.nextPv}><CaminoButton to={`${BASE}/entra`} variant="secondary">{l.back}</CaminoButton><CaminoButton to={`${BASE}/vista-previa`}>{l.cont}</CaminoButton></Bar>
      </>
    }}</Gate>
  )
}

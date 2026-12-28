// ES-544 · «Competencias clave»: cargo que busca la persona («Objetivo profesional» bajo su nombre) y términos del cargo que ELLA marca.
// Nada entra sin su confirmación: los del catálogo se ofrecen SIN marcar; lo que escribe sale tal cual (no se traduce). Todo se guarda con su selección (ES-534);
// el servidor valida y pone las etiquetas del catálogo en el idioma del PDF. Sin IA, sin promesa de pasar filtros.
import { useEffect, useId, useState } from 'react'
import { useDelivery } from '../deliveryStore'
import { CaminoButton } from '../../components'
import { readCompetencies, readOccupations, type CatalogCompetency, type CatalogOccupation, type SavedTerms, type TermItem } from '../deliveryApi'
import { useDirection } from '../directionContext'
import { CheckRow, useV2 } from './shared'

export const MAX_ROLE = 80
export const MAX_TERM = 60
export const MAX_OWN = 10
type Mode = 'none' | 'direction' | 'catalog' | 'own'
type Load<T> = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; data: T }
const clean = (v: string) => v.replace(/\s+/g, ' ').trim()
const modeOf = (t: SavedTerms): Mode => (t.role ? t.role.kind : 'none')

export function RoleTerms() {
  const { l } = useV2(); const s = useDelivery(); const { info } = useDirection()
  const id = useId(); const terms = s.terms
  const chosen = info.chosen
  const langs = s.both ? (['es', 'en'] as const) : ([s.outLang] as const)
  const [mode, setMode] = useState<Mode>(() => modeOf(terms))
  const [roleDraft, setRoleDraft] = useState(terms.role?.kind === 'own' ? terms.role.text : '')
  const [termDraft, setTermDraft] = useState('')
  const [error, setError] = useState<{ field: 'role' | 'term'; text: string } | null>(null)
  const [catalog, setCatalog] = useState<Load<CatalogOccupation[]>>({ status: 'loading' })
  const [comps, setComps] = useState<Load<CatalogCompetency[]>>({ status: 'loading' })
  const occupationId = terms.role?.kind === 'catalog' ? terms.role.occupationId : null

  // La selección guardada ya llegó antes de que esta pantalla se dibuje (la vista previa espera a la selección): el estado inicial sale de ella.

  useEffect(() => {
    const c = new AbortController()
    readOccupations(c.signal).then(data => { if (!c.signal.aborted) setCatalog({ status: 'ready', data }) }, () => { if (!c.signal.aborted) setCatalog({ status: 'failed' }) })
    return () => c.abort()
  }, [])
  useEffect(() => {
    if (!occupationId) return
    const c = new AbortController()
    readCompetencies(occupationId, c.signal).then(data => { if (!c.signal.aborted) setComps({ status: 'ready', data }) }, () => { if (!c.signal.aborted) setComps({ status: 'failed' }) })
    return () => c.abort()
  }, [occupationId])

  const labelOf = (x: { es: string | null; en: string | null }) => (langs.every(k => x[k]) ? x[s.outLang] : null)
  const occupations = catalog.status === 'ready' ? catalog.data.filter(o => langs.every(k => o.title[k])) : []
  const own = terms.items.filter((t): t is Extract<TermItem, { kind: 'own' }> => t.kind === 'own')
  const picked = new Set(terms.items.filter(t => t.kind === 'catalog').map(t => (t as { competencyId: string }).competencyId))
  const set = (role: SavedTerms['role'], items: TermItem[]) => s.setTerms({ role, items })

  const choose = (next: Mode) => {
    setMode(next); setError(null)
    if (next === 'none') set(null, own)
    else if (next === 'direction') set({ kind: 'direction' }, own)
    else if (next === 'own') { const t = clean(roleDraft); if (t && t.length <= MAX_ROLE) set({ kind: 'own', text: t }, own); else set(null, own) }
    else set(occupationId ? { kind: 'catalog', occupationId } : null, own) // «catálogo» sin cargo elegido todavía: no se guarda nada
  }
  const pickOccupation = (value: string) => { if (value) { setComps({ status: 'loading' }); set({ kind: 'catalog', occupationId: value }, own) } else set(null, own) }
  const commitRole = () => {
    if (mode !== 'own') return
    const t = clean(roleDraft)
    if (t.length > MAX_ROLE) { setError({ field: 'role', text: l.termsTooLong(MAX_ROLE) }); return }
    setError(null); set(t ? { kind: 'own', text: t } : null, own)
  }
  const addTerm = () => {
    const t = clean(termDraft)
    if (!t) { setError({ field: 'term', text: l.termsEmpty }); return }
    if (t.length > MAX_TERM) { setError({ field: 'term', text: l.termsTooLong(MAX_TERM) }); return }
    if (own.length >= MAX_OWN) { setError({ field: 'term', text: l.termsMax(MAX_OWN) }); return }
    setError(null); setTermDraft('')
    if (!own.some(x => x.text.toLowerCase() === t.toLowerCase())) set(terms.role, [...terms.items, { kind: 'own', text: t }])
  }
  const toggle = (competencyId: string, on: boolean) => {
    if (!occupationId) return
    const rest = terms.items.filter(t => !(t.kind === 'catalog' && t.competencyId === competencyId))
    set(terms.role, on ? [...rest, { kind: 'catalog', occupationId, competencyId }] : rest)
  }

  const occTitle = catalog.status === 'ready' && occupationId ? catalog.data.find(o => o.id === occupationId)?.title[s.outLang] ?? null : null
  const viewRole = mode === 'own' ? clean(roleDraft) : mode === 'direction' ? chosen?.title ?? '' : mode === 'catalog' ? occTitle ?? '' : ''
  const offered = comps.status === 'ready' ? comps.data.filter(c => labelOf(c.label)) : []
  const err = (field: 'role' | 'term') => (error && error.field === field ? error : null)

  return <>
    <section className="cm-card" aria-labelledby={`${id}-role`}>
      <fieldset className="dl-fieldset">
        <legend className="dl-h2" id={`${id}-role`}>{l.roleTitle}</legend>
        <p className="dl-note">{l.roleHint}</p>
        <label className="dl-opt"><input type="radio" name={`${id}-m`} checked={mode === 'none'} onChange={() => choose('none')} /><span><b>{l.roleNone}</b></span></label>
        {chosen && <label className="dl-opt"><input type="radio" name={`${id}-m`} checked={mode === 'direction'} onChange={() => choose('direction')} /><span><b>{l.roleDirection(chosen.title)}</b></span></label>}
        <div className="dl-opt dl-opt--col">
          <label className="dl-opt__row"><input type="radio" name={`${id}-m`} checked={mode === 'catalog'} onChange={() => choose('catalog')} /><span><b>{l.roleCatalog}</b> <span className="cm-chip">{l.roleCatalogDraft}</span></span></label>
          {mode === 'catalog' && (catalog.status === 'loading' ? <p className="dl-note" role="status">{l.termsLoading}</p>
            : catalog.status === 'failed' || occupations.length === 0 ? <p className="dl-note" role="status">{l.termsCatalogFail}</p>
            : <select className="cm-input" aria-label={l.roleChoose} value={occupationId ?? ''} onChange={e => pickOccupation(e.target.value)}>
              <option value="">{l.roleChoose}</option>{occupations.map(o => <option key={o.id} value={o.id}>{o.title[s.outLang]}</option>)}</select>)}
        </div>
        <div className="dl-opt dl-opt--col">
          <label className="dl-opt__row"><input type="radio" name={`${id}-m`} checked={mode === 'own'} onChange={() => choose('own')} /><span><b>{l.roleOwn}</b></span></label>
          {mode === 'own' && <div className="cm-field">
            <label htmlFor={`${id}-own`} className="dl-sr">{l.roleOwnLabel}</label>
            <input id={`${id}-own`} className="cm-input" type="text" value={roleDraft} autoComplete="off" aria-invalid={err('role') ? true : undefined} aria-describedby={err('role') ? `${id}-role-err` : `${id}-role-n`}
              onChange={e => { setRoleDraft(e.target.value); if (err('role')) setError(null) }} onBlur={commitRole} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commitRole() } }} />
            <span className="cm-field__hint" id={`${id}-role-n`}>{roleDraft.length}/{MAX_ROLE} · {l.termsOwnNote}</span>
            {err('role') && <span className="cm-field__err" id={`${id}-role-err`} role="alert">{err('role')!.text}</span>}
          </div>}
        </div>
        {viewRole && <p className="dl-note" aria-live="polite"><b>{l.roleView(viewRole)}</b></p>}
      </fieldset>
    </section>

    <section className="cm-card" aria-labelledby={`${id}-terms`}>
      <h2 className="dl-h2" id={`${id}-terms`}>{l.termsTitle}</h2>
      <p className="dl-note">{l.termsHint}</p>
      {mode === 'catalog' && occupationId && <fieldset className="dl-fieldset">
        <legend className="dl-note">{l.termsCatalog(occTitle ?? '')}</legend>
        {comps.status === 'loading' ? <p className="dl-note" role="status">{l.termsLoading}</p>
          : comps.status === 'failed' ? <p className="dl-note" role="status">{l.termsRoleLoadFail}</p>
          : offered.length === 0 ? <p className="dl-note" role="status">{l.termsNoLang}</p>
          : <ul className="dl-kw">{offered.map(c => <li key={c.id}><CheckRow checked={picked.has(c.id)} onChange={on => toggle(c.id, on)} label={labelOf(c.label)} /></li>)}</ul>}
      </fieldset>}
      <div className="cm-field">
        <label htmlFor={`${id}-term`}>{l.termsOwn}</label>
        {own.length > 0 && <ul className="dl-kw">{own.map(t => <li key={t.text} className="dl-own"><span>{t.text}</span>
          <CaminoButton variant="quiet" aria-label={l.termsRemove(t.text)} onClick={() => set(terms.role, terms.items.filter(x => !(x.kind === 'own' && x.text === t.text)))}>{l.termsRemoveShort}</CaminoButton></li>)}</ul>}
        <div className="dl-addrow">
          <input id={`${id}-term`} className="cm-input" type="text" value={termDraft} placeholder={l.termsAdd} autoComplete="off" aria-invalid={err('term') ? true : undefined} aria-describedby={err('term') ? `${id}-term-err` : `${id}-term-n`}
            onChange={e => { setTermDraft(e.target.value); if (err('term')) setError(null) }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTerm() } }} />
          <CaminoButton variant="secondary" onClick={addTerm}>{l.termsAddButton}</CaminoButton>
        </div>
        <span className="cm-field__hint" id={`${id}-term-n`}>{termDraft.length}/{MAX_TERM} · {own.length}/{MAX_OWN} · {l.termsOwnNote}</span>
        {err('term') && <span className="cm-field__err" id={`${id}-term-err`} role="alert">{err('term')!.text}</span>}
      </div>
      <p className="dl-note">{l.termsNote}</p>
      {s.saveState === 'error' && <p className="dl-note" role="alert">{l.termsSaveFail}</p>}
    </section>
  </>
}

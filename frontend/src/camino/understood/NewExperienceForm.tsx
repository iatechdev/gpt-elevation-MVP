// ES-532 (HU-09): «Agregar nueva experiencia». Tarjeta en la misma página (diseño aprobado en el comentario 13465 de ES-532).
// Lo que la persona escribe y envía entra como dato confirmado «Lo dijiste tú»; no pisa nada de lo existente ni pide volver a subir el PDF.
import { useEffect, useId, useRef, useState } from 'react'
import { CaminoButton } from '../components'
import { addExperience, type AddResult } from './understoodApi'
import type { UnderstoodCopy } from './understoodCopy'
import { EMPTY_EXPERIENCE, organizationTooLong, validateNewExperience, type Fact, type NewExperienceError, type NewExperienceForm as Form } from './understoodLogic'

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : '00000000-0000-4000-8000-000000000000'.replace(/0/g, () => Math.floor(Math.random() * 16).toString(16)))
const SERVER_ERROR: Record<Exclude<AddResult['status'], 'added'>, 'errDuplicate' | 'errContact' | 'errLimit' | 'errAdd'> = { duplicate: 'errDuplicate', contact: 'errContact', limit: 'errLimit', invalid: 'errAdd', error: 'errAdd' }

export function NewExperienceForm({ l, onAdded, onClose }: { l: UnderstoodCopy; onAdded: (fact: Fact) => void; onClose: () => void }) {
  const id = useId()
  const [form, setForm] = useState<Form>(EMPTY_EXPERIENCE)
  const [errors, setErrors] = useState<NewExperienceError[]>([])
  const [orgLong, setOrgLong] = useState(false)
  const [server, setServer] = useState<'errDuplicate' | 'errContact' | 'errLimit' | 'errAdd' | null>(null)
  const [busy, setBusy] = useState(false)
  const requestId = useRef(newId()) // el mismo mientras no cambie lo escrito: reintentar tras un fallo de red no duplica
  const role = useRef<HTMLInputElement>(null)
  useEffect(() => { role.current?.focus() }, [])
  const set = (patch: Partial<Form>) => { setForm(current => ({ ...current, ...patch })); setErrors([]); setOrgLong(false); setServer(null); requestId.current = newId() }

  async function submit() {
    if (busy) return
    const { value, errors: found } = validateNewExperience(form, new Date().getFullYear())
    const long = organizationTooLong(form)
    setOrgLong(long)
    if (found.length || long || !value) { setErrors(found); if (found.includes('role')) role.current?.focus(); return }
    setBusy(true); setServer(null)
    const result = await addExperience(value, requestId.current)
    setBusy(false)
    if (result.status === 'added') { onAdded(result.fact); return }
    setServer(SERVER_ERROR[result.status])
  }

  const year = new Date().getFullYear()
  const roleBad = errors.includes('role'); const yearsBad = errors.includes('years')
  return (
    <form className="cm-card cm-newexp" aria-labelledby={`${id}-t`} aria-busy={busy} noValidate
      onSubmit={event => { event.preventDefault(); void submit() }} onKeyDown={event => { if (event.key === 'Escape' && !busy) onClose() }}>
      <h2 className="cm-newexp__title" id={`${id}-t`}>{l.addTitle}</h2>
      <div className="cm-field">
        <label htmlFor={`${id}-role`}>{l.addRole} *</label>
        <input id={`${id}-role`} ref={role} className="cm-input" maxLength={120} value={form.role} placeholder={l.addRolePh} disabled={busy} required aria-required="true"
          aria-invalid={roleBad || undefined} aria-describedby={roleBad ? `${id}-role-err` : undefined} onChange={event => set({ role: event.target.value })} />
        {roleBad && <p className="cm-field__err" id={`${id}-role-err`} role="alert">{l.errRole}</p>}
      </div>
      <div className="cm-field">
        <label htmlFor={`${id}-org`}>{l.addOrg}</label>
        <input id={`${id}-org`} className="cm-input" value={form.organization} placeholder={l.addOrgPh} disabled={busy}
          aria-invalid={orgLong || undefined} aria-describedby={orgLong ? `${id}-org-err` : undefined} onChange={event => set({ organization: event.target.value })} />
        {orgLong && <p className="cm-field__err" id={`${id}-org-err`} role="alert">{l.errOrg}</p>}
      </div>
      <div className="cm-newexp__years">
        <div className="cm-field">
          <label htmlFor={`${id}-start`}>{l.addStart}</label>
          <input id={`${id}-start`} className="cm-input" inputMode="numeric" autoComplete="off" maxLength={4} value={form.startYear} disabled={busy}
            aria-invalid={yearsBad || undefined} aria-describedby={yearsBad ? `${id}-years-err` : undefined} onChange={event => set({ startYear: event.target.value })} />
        </div>
        <div className="cm-field">
          <label htmlFor={`${id}-end`}>{l.addEnd}</label>
          <input id={`${id}-end`} className="cm-input" inputMode="numeric" autoComplete="off" maxLength={4} value={form.isCurrent ? '' : form.endYear} disabled={busy || form.isCurrent}
            aria-invalid={yearsBad || undefined} aria-describedby={yearsBad ? `${id}-years-err` : undefined} onChange={event => set({ endYear: event.target.value })} />
        </div>
      </div>
      {yearsBad && <p className="cm-field__err" id={`${id}-years-err`} role="alert">{l.errYears.replace('{year}', String(year))}</p>}
      <label className="cm-newexp__check"><input type="checkbox" checked={form.isCurrent} disabled={busy} onChange={event => set({ isCurrent: event.target.checked })} /> <span>{l.addCurrent}</span></label>
      {server && <p className="cm-field__err" role="alert">{l[server]}</p>}
      <div className="cm-actions cm-actions--item">
        <CaminoButton type="submit" variant="secondary" busy={busy}>{busy ? l.adding : l.addSubmit}</CaminoButton>
        <CaminoButton variant="quiet" disabled={busy} onClick={onClose}>{l.addCancel}</CaminoButton>
      </div>
    </form>
  )
}

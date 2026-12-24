// ES-528: «Mis evidencias» y «Brújula profesional» en v7. Mismos nombres y props que las piezas de Cartografía que usaban (Button, LinkButton, TextField, TextAreaField, SelectField,
// CheckField, ScaleField, Chip, Card, Banner, ItemList, Dialog), dibujadas con las clases y tokens v7 de personV7 (pv-*) y v7kit.css. Solo presentación: ningún texto ni lógica propios.
import { useId, type ButtonHTMLAttributes, type ElementType, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Dialog } from './personV7'
import './v7kit.css'
export { Dialog }

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')
type Variant = 'primary' | 'ghost' | 'danger'
const CLS: Record<Variant, string> = { primary: 'pv-b', ghost: 'pv-b pv-b--ghost', danger: 'pv-b pv-b--danger' }

export function Button({ variant = 'primary', className, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type={type} className={cx(CLS[variant], className)} {...rest} />
}
/** Acción con aspecto de enlace v7 (subrayado). */
export function LinkButton({ className, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={cx('v7k-lb', className)} {...rest} />
}

type Shell = { label: string; hint?: string; error?: string; className?: string }
const describedBy = (id: string, hint?: string, error?: string) => [hint ? `${id}-hint` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined
const Messages = ({ id, hint, error }: { id: string; hint?: string; error?: string }) => <>{hint && <p className="pv-hint" id={`${id}-hint`}>{hint}</p>}{error && <p className="v7k-err" id={`${id}-err`}><span aria-hidden="true">⚠ </span>{error}</p>}</>

export function TextField({ label, hint, error, className, id: given, ...rest }: Shell & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId(); const id = given ?? auto
  return <div className={cx('pv-fld', className)}><label htmlFor={id}>{label}</label><input id={id} className="pv-inp" aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} {...rest} /><Messages id={id} hint={hint} error={error} /></div>
}
export function TextAreaField({ label, hint, error, className, id: given, ...rest }: Shell & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId(); const id = given ?? auto
  return <div className={cx('pv-fld', className)}><label htmlFor={id}>{label}</label><textarea id={id} className="pv-inp v7k-ta" aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} {...rest} /><Messages id={id} hint={hint} error={error} /></div>
}
export function SelectField({ label, hint, error, className, id: given, children, ...rest }: Shell & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId(); const id = given ?? auto
  return <div className={cx('pv-fld', className)}><label htmlFor={id}>{label}</label><select id={id} className="pv-inp" aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, hint, error)} {...rest}>{children}</select><Messages id={id} hint={hint} error={error} /></div>
}
export function CheckField({ label, className, ...rest }: { label: ReactNode; className?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  return <label className={cx('v7k-ck', className)}><input type="checkbox" {...rest} /><span>{label}</span></label>
}
export type ScaleOption = { value: string; label: string }
/** Opciones en píldora nativa (radiogroup): se usan con flechas; la elegida va rellena y con ✓ (no solo color). */
export function ScaleField({ legend, name, options, value, onChange, hint, error, disabled, className, id: given, tabIndex }: {
  id?: string; tabIndex?: number; legend: string; name: string; options: ScaleOption[]; value?: string; onChange?: (value: string) => void; hint?: string; error?: string; disabled?: boolean; className?: string
}) {
  const auto = useId(); const id = given ?? auto
  return <fieldset id={given} tabIndex={tabIndex} className={cx('v7k-fs', className)} aria-describedby={describedBy(id, hint, error)} disabled={disabled}>
    <legend>{legend}</legend>
    <div className="v7k-seg">{options.map(option => <label key={option.value}><input type="radio" name={name} value={option.value} checked={value === undefined ? undefined : value === option.value} onChange={() => onChange?.(option.value)} /><span>{option.label}</span></label>)}</div>
    <Messages id={id} hint={hint} error={error} />
  </fieldset>
}
export function Chip({ tone = 'neutral', symbol, children }: { tone?: 'neutral' | 'wait' | 'ok' | 'bad'; symbol?: string; children: ReactNode }) {
  return <span className={cx('pv-chip', tone === 'ok' && 'pv-chip--ok')}>{symbol && <span aria-hidden="true">{symbol}</span>}{children}</span>
}
export function Card({ as: Tag = 'div', className, children }: { as?: ElementType; className?: string; children: ReactNode }) {
  return <Tag className={cx('pv-card', 'v7k-card', className)}>{children}</Tag>
}
/** Aviso con icono (el error nunca es solo color). */
export function Banner({ kind = 'note', title, children }: { kind?: 'note' | 'error'; title: string; children?: ReactNode }) {
  const error = kind === 'error'
  return <div className={cx('pv-nt', error ? 'pv-nt--err' : 'pv-nt--ok', 'v7k-bn')} role={error ? 'alert' : 'note'}>
    <svg className="pv-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{error ? <><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.5h.01" /></> : <><circle cx="12" cy="12" r="9" /><path d="M8 12.5l3 3 5-6" /></>}</svg>
    <div className="v7k-bn__b"><strong>{title}</strong>{children}</div>
  </div>
}
export function ItemList({ items, label }: { items: { id: string; top: ReactNode; body?: ReactNode }[]; label?: string }) {
  return <ul className="v7k-items" aria-label={label}>{items.map(item => <li className="v7k-item" key={item.id}><div className="v7k-item__top">{item.top}</div>{item.body}</li>)}</ul>
}

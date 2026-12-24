// ES-507: piezas v7 para «Mis datos» y «Mis hojas de vida» (maqueta aprobada: «Marco de persona v7», pestañas «Mis datos» y «Hojas de vida»).
// Solo presentación: ningún texto nuevo (los textos vienen de quien las usa) y ninguna lógica. Los tokens --v7-* son los de la base del camino (camino.css, .elv-v7).
// Los nombres (Button, Notice, Dialog) se mantienen para que las pantallas conserven su lógica tal cual; el danger va con texto, nunca solo con color.
import { useEffect, useId, useRef, type ComponentProps, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { Link } from 'react-router-dom'
import { CaminoScope } from '../camino/components'
import './personV7.css'

const ICON = {
  error: <><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.5h.01" /></>,
  ok: <><circle cx="12" cy="12" r="9" /><path d="M8 12.5l3 3 5-6" /></>,
} as const

/** Pantalla de persona en v7: ámbito de tokens + título serif + frase de apoyo. El marco (cabecero, menú, pie) lo pone PersonLayout (ES-506). */
export function PersonV7Screen({ eyebrow, title, lead, titleRef, wide = false, children }: { eyebrow?: string; title: string; lead?: string; titleRef?: Ref<HTMLHeadingElement>; wide?: boolean; children: ReactNode }) {
  return <CaminoScope className="pv">
    <div className={wide ? 'pv-page pv-page--wide' : 'pv-page'}>
      <header className="pv-head">{eyebrow && <p className="cm-eyebrow">{eyebrow}</p>}<h1 ref={titleRef} tabIndex={titleRef ? -1 : undefined}>{title}</h1>{lead && <p className="pv-lead">{lead}</p>}</header>
      <div className="pv-stack">{children}</div>
    </div>
  </CaminoScope>
}

/** Región viva (status/alert) que siempre existe en el DOM; con texto se dibuja como aviso con icono (el error nunca es solo color). */
export function Notice({ id, error = false, text, children }: { id?: string; error?: boolean; text: string; children?: ReactNode }) {
  return <div id={id} role={error ? 'alert' : 'status'} aria-live="polite" className={text ? `pv-nt ${error ? 'pv-nt--err' : 'pv-nt--ok'}` : 'pv-live'}>
    {text && <><svg className="pv-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{error ? ICON.error : ICON.ok}</svg><span>{text}{children}</span></>}
  </div>
}

type Variant = 'primary' | 'ghost' | 'danger'
const CLS: Record<Variant, string> = { primary: 'pv-b', ghost: 'pv-b pv-b--ghost', danger: 'pv-b pv-b--danger' }
type ButtonProps = { variant?: Variant } & Omit<ComponentProps<'button'>, 'className'>
export function Button({ variant = 'primary', type = 'button', ...rest }: ButtonProps) { return <button {...rest} type={type} className={CLS[variant]} /> }
export function ButtonLink({ variant = 'primary', ...rest }: { variant?: Variant } & Omit<ComponentProps<typeof Link>, 'className'>) { return <Link {...rest} className={CLS[variant]} /> }
export function TextLink(props: Omit<ComponentProps<typeof Link>, 'className'>) { return <Link {...props} className="pv-lk" /> }

export function Card({ title, titleId, aside, children }: { title: string; titleId: string; aside?: ReactNode; children: ReactNode }) {
  return <section className="pv-card" aria-labelledby={titleId}><div className="pv-card__h"><h2 id={titleId}>{title}</h2>{aside}</div>{children}</section>
}
export const Chip = ({ ok = false, symbol, children }: { ok?: boolean; symbol?: string; children: ReactNode }) =>
  <span className={ok ? 'pv-chip pv-chip--ok' : 'pv-chip'}>{symbol && <span aria-hidden="true">{symbol}</span>}{children}</span>
export const Actions = ({ children, row = false }: { children: ReactNode; row?: boolean }) => <div className={row ? 'pv-act pv-act--r' : 'pv-act'}>{children}</div>

/** Diálogo modal v7 (<dialog> nativo con showModal: foco al abrir, fondo inerte, Esc → onClose, Tab atrapado). Devuelve el foco a quien lo abrió. */
export function Dialog({ open, onClose, title, children, actions }: { open: boolean; onClose: () => void; title: string; children?: ReactNode; actions: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null); const opener = useRef<HTMLElement | null>(null); const titleId = useId()
  const trap = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== 'Tab') return
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    if (!items.length) { event.preventDefault(); return }
    const first = items[0], last = items[items.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) { opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; dialog.showModal() }
    if (!open && dialog.open) dialog.close()
    if (!open && opener.current) { const target = opener.current; opener.current = null; if (target.isConnected) target.focus() }
  }, [open])
  return <dialog ref={ref} className="pv-dialog" tabIndex={-1} aria-modal="true" aria-labelledby={titleId} onKeyDown={trap} onCancel={event => { event.preventDefault(); onClose() }}>
    {open && <><h2 id={titleId}>{title}</h2><div className="pv-dialog__body">{children}</div><div className="pv-dialog__act">{actions}</div></>}
  </dialog>
}

/** Campo de texto v7: etiqueta visible, ayuda y descripción enlazadas. */
export function TextField({ label, id, ...rest }: { label: string; id: string } & Omit<ComponentProps<'input'>, 'className' | 'id'>) {
  return <div className="pv-fld"><label htmlFor={id}>{label}</label><input id={id} className="pv-inp" {...rest} /></div>
}

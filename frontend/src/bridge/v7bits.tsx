// ES-512: piezas de «El Puente» en v7. Mantienen los nombres y las propiedades que ya usaba la pantalla (Button, Chip, LinkButton, Dialog)
// y solo cambian la presentación: delegan en las piezas de «Mis datos» y «Tus permisos» (space/personV7). Ninguna lleva lógica ni texto.
import type { ButtonHTMLAttributes } from 'react'
import { Chip as V7Chip } from '../space/personV7'
export { Dialog } from '../space/personV7'

type Variant = 'primary' | 'ghost'
const cx = (...parts: Array<string | false | undefined>) => parts.filter(Boolean).join(' ')

export function Button({ variant = 'primary', className, type = 'button', ...rest }: { variant?: Variant } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...rest} type={type} className={cx('pv-b', variant === 'ghost' && 'pv-b--ghost', className)} />
}
/** `tone="ok"` = verde con símbolo; el resto, neutro (el texto del chip ya dice el estado: nunca solo color). */
export function Chip({ tone, symbol, children }: { tone?: 'ok' | 'wait' | 'neutral'; symbol?: string; children: React.ReactNode }) {
  return <V7Chip ok={tone === 'ok'} symbol={symbol}>{children}</V7Chip>
}
export function LinkButton({ className, type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={cx('pv-lk', 'br-lb', className)} {...rest} />
}

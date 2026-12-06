// ES-444: índice de «En esta página»: salto con foco al encabezado (teclado y lector de pantalla) y sección activa mientras se lee.
import { useEffect, useState, type MouseEvent } from 'react'

/** Lleva la vista y el foco al elemento con ese id (que lleva tabIndex -1) y deja el hash en la URL sin añadir historial. */
export function jumpTo(event: MouseEvent<HTMLElement>, id: string, after?: () => void) {
  const target = document.getElementById(id)
  if (!target) return
  event.preventDefault()
  target.scrollIntoView({ block: 'start' })
  target.focus({ preventScroll: true })
  window.history.replaceState(null, '', `#${id}`)
  after?.()
}

/** Id del último encabezado que ya pasó la parte alta de la ventana. Sin IntersectionObserver, ninguno. */
export function useActiveSection(ids: string[]): string | null {
  const [active, setActive] = useState<string | null>(null)
  const key = ids.join('|')
  useEffect(() => {
    if (!ids.length || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id)
    }, { rootMargin: '-15% 0px -70% 0px' })
    for (const id of ids) { const node = document.getElementById(id); if (node) observer.observe(node) }
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` resume `ids`
  }, [key])
  return active
}

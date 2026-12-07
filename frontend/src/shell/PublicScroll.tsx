// ES-448: al seguir un enlace entre páginas públicas, la nueva se abre arriba y el foco pasa a su contenido (teclado y lector de pantalla).
import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { scrollStep } from './scrollPolicy'

export function PublicScroll() {
  const { pathname, hash, key } = useLocation()
  const type = useNavigationType()
  const last = useRef({ key, pathname })
  useLayoutEffect(() => {
    const from = last.current
    if (from.key === key) return // la carga de la página no se toca
    last.current = { key, pathname }
    const step = scrollStep({ type, from: from.pathname, to: pathname, hash })
    if (step.top) window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    if (!step.focus) return
    const main = document.getElementById('main')
    if (!main) return
    main.setAttribute('data-route-focus', '') // sin aro alrededor de toda la página (shell.css)
    main.addEventListener('blur', () => main.removeAttribute('data-route-focus'), { once: true })
    main.focus({ preventScroll: true })
  }, [key, pathname, hash, type])
  return null
}

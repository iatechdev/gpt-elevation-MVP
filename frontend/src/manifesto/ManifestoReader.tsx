// ES-458: pantalla pública de lectura: portada (la escena «antes del amanecer»), barra de progreso, índice que sigue al lector y cuerpo.
// El movimiento tiene una razón: mostrar dónde estás y cuánto falta. Con movimiento reducido todo está ya a la vista (CSS + useReveal).
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useLanguage } from '../i18n/useLanguage'
import { AmanecerScene } from '../components/amanecer/AmanecerScene'
import { jumpTo, useActiveSection } from '../legal/useSectionNav'
import { ManifestoBody, ManifestoFacts } from './ManifestoBody'
import type { ParsedManifesto } from './parse'
import './manifesto-read.css'

const reducedNow = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

/** Aparición suave de capítulos, subtítulos, tabla, citas y paneles, y subrayado de frases clave: una sola vez por elemento. Sin la clase `mf-js` (o con movimiento reducido) todo se ve desde el principio. */
function useReveal(root: RefObject<HTMLElement | null>, key: unknown) {
  useLayoutEffect(() => {
    const element = root.current
    if (!element) return
    const targets = Array.from(element.querySelectorAll<HTMLElement>('.rv, .mf-key')).filter(el => !el.classList.contains('on'))
    if (reducedNow() || typeof IntersectionObserver === 'undefined') { targets.forEach(el => el.classList.add('on')); return }
    element.classList.add('mf-js')
    const observer = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add('on'); observer.unobserve(entry.target) } }), { rootMargin: '0px 0px -12% 0px', threshold: 0.08 })
    targets.forEach(el => observer.observe(el))
    return () => { observer.disconnect(); element.classList.remove('mf-js'); element.querySelectorAll('.rv:not(.on), .mf-key:not(.on)').forEach(el => el.classList.add('on')) }
  }, [root, key])
}

/** Progreso de lectura (0–1) del cuerpo y desplazamiento de la portada; un solo manejador por cuadro. `--pr` y `--sy` van al elemento raíz (sin re-render); solo el porcentaje entero es estado. */
type ElementRef = RefObject<HTMLElement | null>
function useReadingProgress(root: ElementRef, body: ElementRef) {
  const [percent, setPercent] = useState(0)
  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const element = root.current, target = body.current
      if (!element || !target) return
      const rect = target.getBoundingClientRect(), vh = window.innerHeight
      const p = Math.max(0, Math.min(1, (vh * 0.15 - rect.top) / Math.max(1, rect.height - vh * 0.6)))
      element.style.setProperty('--pr', p.toFixed(4))
      element.style.setProperty('--sy', String(Math.min(window.scrollY, 600)))
      setPercent(Math.round(p * 100))
    }
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(update) }
    update()
    window.addEventListener('scroll', schedule, { passive: true }); window.addEventListener('resize', schedule)
    return () => { window.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule); if (frame) window.cancelAnimationFrame(frame) }
  }, [root, body])
  return percent
}

type Props = {
  doc: ParsedManifesto
  /** `h1` de la página («Manifiesto ético»). */
  title: string
  /** Versión y fecha de publicación. */
  pill: string
  /** Aviso «sin inglés»; presente solo si se muestra el texto en español en una página en inglés. */
  notice?: string
  /** Cuerpo e índice en español dentro de una página en inglés (lectores de pantalla). */
  esBody: boolean
  after: ReactNode
}

export function ManifestoReader({ doc, title, pill, notice, esBody, after }: Props) {
  const { t } = useLanguage()
  const root = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const details = useRef<HTMLDetailsElement>(null)
  const ids = doc.chapters.map(chapter => chapter.id)
  const active = useActiveSection(ids, 0.3) // línea de lectura al 30 %: el encabezado queda bajo la cabecera y la tira móvil
  const percent = useReadingProgress(root, body)
  useReveal(root, doc)
  const activeIndex = active ? ids.indexOf(active) : -1
  const lang = esBody ? 'es' : undefined
  const cover = doc.cover
  const links = (mobile: boolean) => doc.chapters.map((chapter, index) => (
    <li key={chapter.id}>
      <a href={`#${chapter.id}`} className={!mobile && index < activeIndex ? 'done' : undefined} aria-current={active === chapter.id ? 'true' : undefined}
        onClick={event => jumpTo(event, chapter.id, () => { if (mobile && details.current) details.current.open = false })}>{chapter.tocLabel}</a>
    </li>
  ))
  return (
    <div className="mf-root" ref={root}>
      <div className="mf-bar" aria-hidden="true"><i /></div>
      <section className="mf-hero" aria-labelledby="manifesto-title">
        <div className="mf-hero__scene"><AmanecerScene plain stage={0} paused status={t('legalui.dawnAlt')} /></div>
        <div className="mf-hero__txt">
          {cover?.brand && <p className="mf-eyebrow" lang={lang}>{cover.brand}</p>}
          <h1 id="manifesto-title">{title}</h1>
          {cover?.lede && <p className="mf-lede" lang={lang}>{cover.lede}</p>}
          <div className="lgv7-meta">
            <span className="lgv7-pill">{pill}</span>
            {notice && <span className="lgv7-pill lgv7-pill--draft">{notice}</span>}
          </div>
        </div>
        {ids[0] && <a className="mf-scroll" href={`#${ids[0]}`} aria-label={t('manifest_read_start')} onClick={event => jumpTo(event, ids[0])}><span aria-hidden="true" /></a>}
      </section>
      {cover && <div lang={lang}><ManifestoFacts facts={cover.facts} /></div>}
      <div className="lgv7-doc mf-doc">
        <nav className="lgv7-toc" aria-label={t('legalui.toc')}>
          <p className="lgv7-toc__h">{t('legalui.toc')}</p>
          <ol lang={lang}>{links(false)}</ol>
        </nav>
        <article className="lgv7-art lgv7-body mf-article" aria-labelledby="manifesto-title">
          <details className="lgv7-tocm" ref={details}>
            <summary><span lang={activeIndex >= 0 ? lang : undefined}>{activeIndex >= 0 ? doc.chapters[activeIndex].tocLabel : t('legalui.toc')}</span><span className="mf-pct" aria-hidden="true">{t('manifest_read_percent', { n: percent })}</span></summary>
            <ol lang={lang}>{links(true)}</ol>
          </details>
          <div ref={body} className="mf-body" lang={lang}><ManifestoBody doc={doc} /></div>
          <p className="lgv7-after">{after}</p>
        </article>
      </div>
    </div>
  )
}

/** Vista de junta (sin portada animada ni índice): las mismas piezas del cuerpo en la columna de lectura de la junta. */
export function ManifestoBoardView({ doc, esBody }: { doc: ParsedManifesto; esBody: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  useReveal(root, doc)
  return <div className="mf-board" ref={root} lang={esBody ? 'es' : undefined}><ManifestoBody doc={doc} lead /></div>
}

// ES-458: pantalla pública de lectura: portada (la escena «antes del amanecer»), barra de progreso, índice que sigue al lector y cuerpo.
// El movimiento tiene una razón: mostrar dónde estás y cuánto falta. Con movimiento reducido todo está ya a la vista (CSS + useReveal).
import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useLanguage } from '../i18n/useLanguage'
import { jumpTo } from '../legal/useSectionNav'
import { HeroScene } from './HeroScene'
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

/** Un solo manejador de desplazamiento por cuadro (rAF): primero lee, después escribe. Sin re-render por porcentaje ni escrituras en la raíz:
 *  la barra (`scaleX`), el porcentaje de la tira móvil (texto) y las capas de la portada (`translate3d`) se tocan directamente; solo el capítulo activo es estado (cambia ~10 veces en toda la lectura). */
type ElementRef = RefObject<HTMLElement | null>
const PCT_MARK = '§'
/** Con líneas de tiempo de desplazamiento (CSS) la barra y el paralaje no tocan el DOM por fotograma. Cada escritura de `style` en un descendiente de .cg-frame invalida todo el árbol (el selector :has() del marco), medido: 21 ms por fotograma con CPU ×4. */
const TIMELINE = typeof CSS !== 'undefined' && CSS.supports?.('animation-timeline: scroll()') === true
function useScrollEffects(refs: { bar: ElementRef; pct: ElementRef; body: ElementRef; hero: ElementRef }, ids: string[], onActive: (index: number) => void, template: string) {
  const activeRef = useRef(-2)
  useEffect(() => {
    const { bar, pct, body, hero } = refs
    const heads = ids.map(id => document.getElementById(id))
    const layers = Array.from(hero.current?.querySelectorAll<HTMLElement>('[data-k]') ?? [])
    let frame = 0, lastP = -1, lastPct = -1, heroOff = false, lastSy = -1, tabHidden = document.hidden
    const pause = () => hero.current?.toggleAttribute('data-paused', heroOff || tabHidden)
    const update = () => {
      frame = 0
      const vh = window.innerHeight, target = body.current
      if (!target) return
      const tops = heads.map(h => h ? h.getBoundingClientRect().top : Number.POSITIVE_INFINITY)
      const p = Math.max(0, Math.min(1, window.scrollY / Math.max(1, document.documentElement.scrollHeight - vh)))
      const heroBottom = hero.current ? hero.current.getBoundingClientRect().bottom : 0
      // escritura
      if (!TIMELINE && Math.abs(p - lastP) > 0.0005 && bar.current) { lastP = p; bar.current.style.transform = `scaleX(${p.toFixed(4)})` }
      const whole = Math.round(p * 100)
      if (whole !== lastPct && pct.current) {
        lastPct = whole
        const txt = template.replace(PCT_MARK, String(whole)), node = pct.current.firstChild
        // se reutiliza el nodo de texto: insertar uno nuevo invalida el :has() del marco y recalcula todo el estilo
        if (node) node.nodeValue = txt
        else pct.current.textContent = txt
      }
      const off = heroBottom < -50 || heroBottom - (hero.current?.offsetHeight ?? 0) > vh
      if (off !== heroOff) { heroOff = off; pause() }
      if (!TIMELINE && !off && !reducedNow()) {
        const sy = Math.min(window.scrollY, 900)
        if (sy !== lastSy) { lastSy = sy; layers.forEach(layer => { layer.style.transform = `translate3d(0,${(sy * Number(layer.dataset.k)).toFixed(1)}px,0)` }) }
      }
      let index = -1
      tops.forEach((top, i) => { if (top <= vh * 0.3) index = i }) // línea de lectura al 30 %: el encabezado queda bajo la cabecera y la tira móvil
      if (index !== activeRef.current) { activeRef.current = index; onActive(index) }
    }
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(update) }
    const visibility = () => { tabHidden = document.hidden; pause() }
    update()
    window.addEventListener('scroll', schedule, { passive: true }); window.addEventListener('resize', schedule); document.addEventListener('visibilitychange', visibility)
    return () => { window.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule); document.removeEventListener('visibilitychange', visibility); if (frame) window.cancelAnimationFrame(frame) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs estables; `ids` se resume en su unión
  }, [ids.join('|'), template])
}

const Body = memo(ManifestoBody) // no se vuelve a pintar al cambiar el capítulo activo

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
  const bar = useRef<HTMLElement>(null)
  const pct = useRef<HTMLSpanElement>(null)
  const hero = useRef<HTMLElement>(null)
  const ids = doc.chapters.map(chapter => chapter.id)
  const [activeIndex, setActiveIndex] = useState(-1)
  const template = t('manifest_read_percent', { n: PCT_MARK })
  useScrollEffects({ bar, pct, body, hero }, ids, setActiveIndex, template)
  useReveal(root, doc)
  const active = activeIndex >= 0 ? ids[activeIndex] : null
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
      <div className="mf-bar" aria-hidden="true"><i ref={bar} /></div>
      <section className="mf-hero" aria-labelledby="manifesto-title" ref={hero}>
        <div className="mf-hero__scene" aria-hidden="true"><HeroScene /></div>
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
            <summary><span lang={activeIndex >= 0 ? lang : undefined}>{activeIndex >= 0 ? doc.chapters[activeIndex].tocLabel : t('legalui.toc')}</span><span className="mf-pct" aria-hidden="true" ref={pct} /></summary>
            <ol lang={lang}>{links(true)}</ol>
          </details>
          <div ref={body} className="mf-body" lang={lang}><Body doc={doc} /></div>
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

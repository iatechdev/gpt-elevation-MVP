// ES-484: landing del piloto en «/». Explica los cuatro pasos (Hoja de vida, Hablar, Mapa, Entrega) y cómo entrar. Diseño aprobado (comentario 13270 de ES-484).
// ES-492 (v2, maqueta «Landing v2» aprobada el 19-dic-2026): más calidez y movimiento. Paisaje SVG propio en lugar de la escena «amanecer» (que sigue en la portada v7, sin cambios), pasos como camino y movimiento suave.
// Todo el movimiento lo gobierna data-motion (sistema sin «reducir movimiento» Y sin pulsar «Pausar animación»). Reutiliza el marco público y los tokens --v7-*; sin enlaces a funciones fuera del piloto (diario, Brújula, rutas, plan, profesionales).
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { PublicFrame } from '../../shell/frames'
import { legalUiCopy } from '../../legal/legalUiCopy'
import { useScrollToHash } from '../portada/useScrollToHash'
import { useReducedMotion } from '../amanecer/hooks'
import { FooterV7 } from '../portada-v7/FooterV7'
import { landingV7Text } from '../../content/landingV7Content'
import type { LandingLanguage, LandingValues } from '../../content/landingContent'
import { PILOT_COPY, deletionParts, hasPersonSession, pilotContact } from './pilotCopy'
import { PilotScene } from './PilotScene'
import { motionOn, splitAtSentences } from './pilotUi'
import '../portada-v7/landing-v7.css'
import '../portada-v7/hero-v7.css' // solo aporta .v7-sr, .v7-eyebrow, .v7-actions, .v7-link, .v7-facts y .v7-chip; el héroe v2 usa .lp-hero
import '../portada-v7/secciones.css'
import './pilot.css'
import '../portada-v7/anchos-v7.css' // la última, como en la portada v7: gana a las hojas de cada sección

// Iconos de línea (24×24, trazo currentColor): uno por paso y los de las tarjetas.
const ICONS = {
  step: ['M7 3h7l4 4v14H7z M14 3v4h4M9.5 12h5M9.5 16h5', 'M4 5h16v11H9l-5 4z M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01', 'M3 19l6-10 4 6 2-3 6 7z M16 5h.01', 'M12 4v10m0 0l-4-4m4 4l4-4M5 19h14'],
  check: 'M12 3a9 9 0 100 18 9 9 0 000-18z M8 12.5l3 3 5-6',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
  clock: 'M12 3a9 9 0 100 18 9 9 0 000-18z M12 7v5l3 2',
  help: 'M12 3a9 9 0 100 18 9 9 0 000-18z M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.2M12 17h.01',
  minus: 'M12 3a9 9 0 100 18 9 9 0 000-18z M8 12h8',
  priv: ['M4 14v5h16v-5M12 4v10m0 0l-4-4m4 4l4-4', 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 9a3 3 0 100 6 3 3 0 000-6z', 'M12 3a9 9 0 100 18 9 9 0 000-18z M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13'],
}
const STEP_TONE = ['gold', 'coral', 'teal', 'ind'] as const
function Icon({ d, className = '' }: { d: string | string[]; className?: string }) {
  return <svg className={`lp-ic ${className}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">{(Array.isArray(d) ? d : [d]).map(path => <path key={path} d={path} />)}</svg>
}

/** Entrada al hacer scroll: los bloques .lp-rv que están bajo el pliegue arrancan ocultos y se muestran una vez al llegar a la vista. Sin movimiento (reducido o en pausa) todo está visible. Todo está en el HTML desde el inicio. */
function useReveal(root: React.RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const node = root.current
    if (!node || !on || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.remove('lp-pre'); io.unobserve(entry.target) } }), { threshold: 0.15 })
    node.querySelectorAll('.lp-rv').forEach(el => { if (el.getBoundingClientRect().top > window.innerHeight * 0.9) { el.classList.add('lp-pre'); io.observe(el) } })
    return () => { io.disconnect(); node.querySelectorAll('.lp-pre').forEach(el => el.classList.remove('lp-pre')) }
  }, [root, on])
}

const readStorage = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }

/** Con sesión de persona: «Seguir en mi camino». Se lee del almacenamiento (sin red) y se actualiza si la sesión cambia en otra pestaña o al cerrar sesión. */
function useSignedIn() {
  const [signedIn, setSignedIn] = useState(() => hasPersonSession(readStorage))
  useEffect(() => {
    const update = () => setSignedIn(hasPersonSession(readStorage))
    window.addEventListener('elevation-session-change', update); window.addEventListener('storage', update)
    return () => { window.removeEventListener('elevation-session-change', update); window.removeEventListener('storage', update) }
  }, [])
  return signedIn
}

function EntryButtons({ c, signedIn, className = '' }: { c: (typeof PILOT_COPY)['es']; signedIn: boolean; className?: string }) {
  return signedIn
    ? <div className={`v7-actions ${className}`}><Link className="v7-btn" to="/app/camino">{c.continue}</Link></div>
    : <div className={`v7-actions ${className}`}><Link className="v7-btn" to="/login?mode=register">{c.create}</Link><Link className="v7-btn v7-btn--ghost" to="/login">{c.signIn}</Link></div>
}

function DeletionText({ c, contact }: { c: (typeof PILOT_COPY)['es']; contact: ReturnType<typeof pilotContact> }) {
  const part = deletionParts(c, contact)
  return <>{part.before}{part.link && <a href={part.link.href}>{part.link.label}</a>}{part.after}</>
}

export default function LandingPilot({ lang, values }: { lang: LandingLanguage; values: LandingValues | null }) {
  const c = PILOT_COPY[lang]
  const signedIn = useSignedIn()
  const contact = pilotContact(import.meta.env.VITE_PILOT_CONTACT)
  const [paused, setPaused] = useState(false)
  const reducedMotion = useReducedMotion()
  const moving = motionOn(paused, reducedMotion)
  const root = useRef<HTMLDivElement>(null)
  useReveal(root, moving)
  useScrollToHash()
  useEffect(() => { const before = document.title; document.title = c.pageTitle; return () => { document.title = before } }, [c.pageTitle])
  const text = (key: string) => landingV7Text(key, lang, values) // solo el pie reutiliza el catálogo (frase «No es terapia…» y enlaces legales)
  const goSteps = (event: React.MouseEvent<HTMLAnchorElement>) => {
    const target = document.getElementById('como-funciona')
    if (!target) return
    event.preventDefault(); target.scrollIntoView({ block: 'start' }); target.focus({ preventScroll: true }); window.history.replaceState(null, '', '#como-funciona')
  }
  return (
    <PublicFrame migrated mobileMenu entry={{ person: signedIn }} footer={<FooterV7 text={text} label={legalUiCopy[lang].footerAria} />}>
      <div className="v7 lp" ref={root} data-motion={moving ? 'on' : 'off'}>
        <span className="lp-blob lp-b1" aria-hidden="true" /><span className="lp-blob lp-b2" aria-hidden="true" />
        <section className="lp-hero" data-slot="heroe" aria-labelledby="lp-title">
          <div className="lp-hero__text">
            <p className="v7-eyebrow">{c.eyebrow}</p>
            <h1 id="lp-title">{c.titleFirst} <em>{c.titleRest}<svg className="lp-squig" viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path pathLength={1} d="M2 9C30 1 52 13 80 6S140 2 160 8s30 2 38-3" /></svg></em></h1>
            <p className="lp-lede">{c.lede}</p>
            {signedIn && <p className="lp-status" role="status">{c.signedIn}</p>}
            <EntryButtons c={c} signedIn={signedIn} />
            <p className="lp-seesteps"><a className="v7-link" href="#como-funciona" onClick={goSteps}>{c.seeSteps}</a></p>
            <p className="lp-calm">{c.calm}</p>
          </div>
          <div className="lp-hero__scene" data-slot="escena">
            <div className="lp-frame"><PilotScene /></div>
            <p className="v7-sr">{c.sceneAlt}</p>
            <div className="lp-ctrl"><button type="button" className="v7-chip" onClick={() => setPaused(value => !value)} aria-pressed={paused}>{paused ? c.play : c.pause}</button></div>
          </div>
          <ul className="v7-facts lp-hero__facts">{c.chips.map(chip => <li key={chip}>{chip}</li>)}</ul>
        </section>

        <div data-slot="piloto"><section className="v7-sec lp-pilot lp-rv" aria-labelledby="lp-pilot"><span className="lp-pilot__ic" aria-hidden="true"><Icon d={ICONS.help} /></span><div><h2 id="lp-pilot">{c.pilotTitle}</h2><p>{c.pilotBody}</p></div></section></div>

        <div id="como-funciona" data-slot="pasos" tabIndex={-1}>
          <section className="v7-sec" aria-labelledby="lp-steps">
            <p className="v7-tag">{c.stepsTag}</p>
            <h2 id="lp-steps">{c.stepsTitle}</h2>
            <p className="lp-lede lp-lede--s">{c.stepsLede}</p>
            <ol className="lp-steps" aria-label={c.stepsLabel}>
              {c.steps.map((step, i) => (
                <li key={step.n} className={`lp-step lp-step--${STEP_TONE[i]}`}>
                  <div className="lp-step__rail" aria-hidden="true">
                    <span className="lp-step__mark"><Icon d={ICONS.step[i]} /><b className="lp-step__n">{step.n}</b></span>
                    {i < c.steps.length - 1 && <svg className="lp-seg" viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false"><path className="lp-seg0" d="M50 0C92 26 8 70 50 100" /><path className="lp-seg1" pathLength={1} d="M50 0C92 26 8 70 50 100" /></svg>}
                  </div>
                  <div className="lp-step__card lp-rv">
                    <p className="lp-step__eyebrow"><span className="v7-sr">{c.stepWord} {step.n}: </span>{step.title}</p>
                    <h3>{step.heading}</h3>
                    <dl>
                      <div><dt>{c.doesLabel}</dt><dd>{step.does}</dd></div>
                      <div><dt>{c.getsLabel}</dt><dd>{step.gets}</dd></div>
                    </dl>
                    <p className="lp-step__limit"><Icon d={ICONS.check} /><span>{step.limit}</span></p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div data-slot="como"><section className="v7-sec" aria-labelledby="lp-how">
          <p className="v7-tag">{c.howTag}</p>
          <h2 id="lp-how">{c.howTitle}</h2>
          <div className="lp-two">
            <div><p className="lp-lede lp-lede--s">{c.howLede}</p><p>{c.howSeen}</p></div>
            <figure className="lp-peek lp-rv">
              <ol aria-hidden="true">{c.peek.map((item, i) => (
                <li key={item.title} className={i === 0 ? 'lp-peek__now' : ''}><span className="lp-step__n lp-peek__dot">{i + 1}</span>
                  <div><strong>{item.title}</strong> <span className="v7-badge">{i === 0 ? c.peekNow : c.peekPending}</span><p>{item.body}</p></div></li>
              ))}</ol>
              <figcaption>{c.peekCaption}</figcaption>
            </figure>
          </div>
          <div className="lp-prin">{c.principles.map((p, i) => (
            <div key={p.title} className={`v7-card lp-pc lp-pc--${(['gold', 'coral', 'teal'] as const)[i % 3]} lp-rv`}><span className="lp-pc__ic" aria-hidden="true"><Icon d={[ICONS.check, ICONS.spark, ICONS.clock][i % 3]} /></span><h3>{p.title}</h3><p>{p.body}</p></div>
          ))}</div>
        </section></div>

        <div id="privacidad" data-slot="privacidad" tabIndex={-1}><section className="v7-sec" aria-labelledby="lp-priv">
          <p className="v7-tag">{c.privTag}</p>
          <h2 id="lp-priv">{c.privTitle}</h2>
          <div className="lp-privs">
            {c.priv.map((row, i) => (
              <div key={row.label} className="lp-pv lp-rv"><h3><Icon d={ICONS.priv[i]} />{row.label}</h3>
                {i === c.priv.length - 1
                  ? <p><DeletionText c={c} contact={contact} /></p>
                  : (i === 1 ? splitAtSentences(row.body) : [row.body]).map(part => <p key={part}>{part}</p>)}</div>
            ))}
          </div>
          <p className="lp-link"><Link to="/privacidad">{c.privacyLink}</Link></p>
          <div className="lp-two2">
            <div className="v7-card lp-help lp-rv"><h3><Icon d={ICONS.help} />{c.helpTitle}</h3><p>{c.helpBody}</p></div>
            <div className="v7-card lp-help lp-rv"><h3><Icon d={ICONS.minus} />{c.notTitle}</h3>
              <ul className="lp-not">{c.notItems.map(item => <li key={item}>{item}</li>)}</ul></div>
          </div>
        </section></div>

        <div data-slot="cierre"><section className="v7-sec lp-final lp-rv" aria-labelledby="lp-final">
          <span className="lp-blob lp-b3" aria-hidden="true" />
          <svg className="lp-final__path" viewBox="0 0 120 40" aria-hidden="true" focusable="false"><path pathLength={1} d="M2 34C26 34 30 8 58 12S92 34 118 6" /><circle cx="118" cy="6" r="3" /></svg>
          <h2 id="lp-final">{c.finalTitle}</h2><p>{c.finalBody}</p>
          <EntryButtons c={c} signedIn={signedIn} />
        </section></div>
      </div>
    </PublicFrame>
  )
}

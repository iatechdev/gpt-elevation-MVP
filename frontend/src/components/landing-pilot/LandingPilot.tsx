// ES-484: landing del piloto en «/». Explica los cuatro pasos (Hoja de vida, Hablar, Mapa, Entrega) y cómo entrar. Diseño aprobado (comentario 13270 de ES-484).
// Reutiliza el marco público, los tokens --v7-* y la escena «amanecer» de la portada v7; sin enlaces a funciones fuera del piloto (diario, Brújula, rutas, plan, profesionales).
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PublicFrame } from '../../shell/frames'
import { legalUiCopy } from '../../legal/legalUiCopy'
import { useScrollToHash } from '../portada/useScrollToHash'
import { AmanecerScene } from '../amanecer/AmanecerScene'
import { useReducedMotion, useSceneAutoplay } from '../amanecer/hooks'
import { FooterV7 } from '../portada-v7/FooterV7'
import { landingV7Text } from '../../content/landingV7Content'
import type { LandingLanguage, LandingValues } from '../../content/landingContent'
import { PILOT_COPY, deletionParts, hasPersonSession, pilotContact } from './pilotCopy'
import '../portada-v7/landing-v7.css'
import '../portada-v7/hero-v7.css'
import '../portada-v7/secciones.css'
import './pilot.css'
import '../portada-v7/anchos-v7.css' // la última, como en la portada v7: gana a las hojas de cada sección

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
  const { stage } = useSceneAutoplay({ paused, reducedMotion })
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
      <div className="v7 lp">
        <section className="v7-hero" data-slot="heroe" aria-labelledby="lp-title">
          <div className="v7-hero__text">
            <p className="v7-eyebrow">{c.eyebrow}</p>
            <h1 id="lp-title">{c.titleFirst} <em>{c.titleRest}</em></h1>
            <p className="v7-sentence">{c.lede}</p>
            {signedIn && <p className="lp-status" role="status">{c.signedIn}</p>}
            <EntryButtons c={c} signedIn={signedIn} />
            <p className="lp-seesteps"><a className="v7-link" href="#como-funciona" onClick={goSteps}>{c.seeSteps}</a></p>
            <ul className="v7-facts">{c.chips.map(chip => <li key={chip}>{chip}</li>)}</ul>
          </div>
          <div className="v7-viz" data-slot="escena">
            <div className="v7-viz__fallback" aria-hidden="true" />
            <AmanecerScene stage={stage} paused={paused} reducedMotion={reducedMotion} foreground status="" />
            <p className="v7-sr">{c.sceneAlt}</p>
          </div>
          <div className="v7-herobar">
            <div className="v7-ctrl">
              <button type="button" className="v7-chip" onClick={() => setPaused(value => !value)} aria-pressed={paused}>{paused ? c.play : c.pause}</button>
            </div>
          </div>
        </section>

        <div data-slot="piloto"><section className="v7-sec lp-pilot" aria-labelledby="lp-pilot"><h2 id="lp-pilot">{c.pilotTitle}</h2><p>{c.pilotBody}</p></section></div>

        <div id="como-funciona" data-slot="pasos" tabIndex={-1}>
          <section className="v7-sec" aria-labelledby="lp-steps">
            <p className="v7-tag">{c.stepsTag}</p>
            <h2 id="lp-steps">{c.stepsTitle}</h2>
            <p className="lp-lede">{c.stepsLede}</p>
            <ol className="lp-steps" aria-label={c.stepsLabel}>
              {c.steps.map(step => (
                <li key={step.n} className="lp-step">
                  <span className="lp-step__n" aria-hidden="true">{step.n}</span>
                  <h3><span className="v7-sr">{c.stepWord} {step.n}: </span>{step.title}</h3>
                  <dl>
                    <div><dt>{c.doesLabel}</dt><dd>{step.does}</dd></div>
                    <div><dt>{c.getsLabel}</dt><dd>{step.gets}</dd></div>
                  </dl>
                  <p className="lp-step__limit">{step.limit}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div data-slot="como"><section className="v7-sec" aria-labelledby="lp-how">
          <p className="v7-tag">{c.howTag}</p>
          <h2 id="lp-how">{c.howTitle}</h2>
          <div className="lp-two">
            <div><p className="lp-lede">{c.howLede}</p><p>{c.howSeen}</p></div>
            <figure className="lp-peek">
              <ol aria-hidden="true">{c.peek.map((item, i) => (
                <li key={item.title} className={i === 0 ? 'lp-peek__now' : ''}><span className="lp-step__n">{i + 1}</span>
                  <div><strong>{item.title}</strong> <span className="v7-badge">{i === 0 ? c.peekNow : c.peekPending}</span><p>{item.body}</p></div></li>
              ))}</ol>
              <figcaption>{c.peekCaption}</figcaption>
            </figure>
          </div>
          <div className="lp-prin">{c.principles.map(p => <div key={p.title} className="v7-card"><h3>{p.title}</h3><p>{p.body}</p></div>)}</div>
        </section></div>

        <div id="privacidad" data-slot="privacidad" tabIndex={-1}><section className="v7-sec" aria-labelledby="lp-priv">
          <p className="v7-tag">{c.privTag}</p>
          <h2 id="lp-priv">{c.privTitle}</h2>
          <dl className="lp-priv">
            {c.priv.map((row, i) => (
              <div key={row.label}><dt>{row.label}</dt>
                <dd>{i === c.priv.length - 1
                  ? <DeletionText c={c} contact={contact} />
                  : row.body}</dd></div>
            ))}
          </dl>
          <p className="lp-link"><Link to="/privacidad">{c.privacyLink}</Link></p>
          <div className="v7-card lp-help"><h3>{c.helpTitle}</h3><p>{c.helpBody}</p></div>
          <h3 className="lp-nottitle">{c.notTitle}</h3>
          <ul className="lp-not">{c.notItems.map(item => <li key={item}>{item}</li>)}</ul>
        </section></div>

        <div data-slot="cierre"><section className="v7-sec v7-card lp-final" aria-labelledby="lp-final">
          <h2 id="lp-final">{c.finalTitle}</h2><p>{c.finalBody}</p>
          <EntryButtons c={c} signedIn={signedIn} />
        </section></div>
      </div>
    </PublicFrame>
  )
}

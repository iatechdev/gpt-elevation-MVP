import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../i18n/useLanguage'
import { Frame } from '../../shell/Frame'
import { DawnHero } from './DawnHero'
import { dawnCopy, type DawnCopy } from './dawnCopy'
import { firstEvidence, rememberFirstEvidence } from './dawnNavigation'
import { useScrollToHash } from './useScrollToHash'
import './dawnHero.css'

const sections = ['que', 'ejemplo', 'como-funciona', 'privacidad', 'hoy', 'preguntas-frecuentes']
type Decision = 'accept' | 'decline'

function Demo({ c }: { c: DawnCopy }) {
  const [step, setStep] = useState(0)
  const [decision, setDecision] = useState<Decision | null>(null)
  const title = useRef<HTMLHeadingElement>(null)

  function goTo(next: number) {
    setStep(next)
    window.requestAnimationFrame(() => title.current?.focus())
  }

  return (
    <section id="ejemplo" className="dawn-section" aria-labelledby="dawn-demo-title">
      <h2 id="dawn-demo-title">{c.nav[1]}</h2>
      <p className="dawn-intro">{c.demoIntro}</p>
      <div className="dawn-demo">
        <ol className="dawn-demo-steps">
          {c.demoSteps.map((label, i) => <li key={i} aria-current={step === i ? 'step' : undefined}>{label}</li>)}
        </ol>
        <div className="dawn-card dawn-demo-panel">
          <p className="dawn-kicker">{c.progress.replace('{step}', String(step + 1))}</p>
          <h3 ref={title} tabIndex={-1}>{c.demoSteps[step]}</h3>
          <p>{c.demoHelp[step]}</p>
          {step < 3 && <blockquote aria-label={c.demoScene}>
            {c.sample[0]}{step === 0 ? c.sample[1] : <mark>{c.sample[1]}</mark>}{c.sample[2]}
          </blockquote>}
          {step === 1 && <p className="dawn-result"><strong>{c.suggestion}</strong></p>}
          {step === 2 && <fieldset className="dawn-decision">
            <legend>{c.decide}</legend>
            <label><input type="radio" name="dawn-decision" checked={decision === 'accept'} onChange={() => setDecision('accept')} />{c.yes}</label>
            <label><input type="radio" name="dawn-decision" checked={decision === 'decline'} onChange={() => setDecision('decline')} />{c.no}</label>
          </fieldset>}
          {step === 3 && <p className="dawn-result">{decision === 'accept' ? c.accepted : c.declined}</p>}
          <p className="dawn-small">{c.demoPrivate}</p>
          {step === 2 && !decision && <p className="dawn-small">{c.choose}</p>}
          <div className="dawn-actions">
            {step > 0 && <button type="button" className="dawn-button dawn-button--secondary" onClick={() => goTo(step - 1)}>{c.previous}</button>}
            {step < 3
              ? <button type="button" className="dawn-button" disabled={step === 2 && !decision} onClick={() => goTo(step + 1)}>{c.next}</button>
              : <>
                <Link className="dawn-button" to={firstEvidence}>{c.start}</Link>
                <button type="button" className="dawn-button dawn-button--secondary" onClick={() => { setDecision(null); goTo(0) }}>{c.reset}</button>
              </>}
          </div>
        </div>
      </div>
    </section>
  )
}

export function DawnLanding() {
  const { lang } = useLanguage()
  const c = dawnCopy[lang]
  useScrollToHash()

  return (
    <div className="dawn-site">
      <Frame theme="system" footer={false} mainClassName="dawn-main"
        nav={<nav className="dawn-nav" aria-label={c.home}>{sections.map((id, i) => <a key={id} href={`#${id}`}>{c.nav[i]}</a>)}</nav>}
        account={<Link className="dawn-button dawn-button--secondary dawn-sign-in" to="/login">{c.signIn}</Link>}>
        <DawnHero c={c} />
        <section id="que" className="dawn-section" aria-labelledby="dawn-about-title">
          <h2 id="dawn-about-title">{c.aboutTitle}</h2>
          <div className="dawn-card-grid">{c.about.map(([title, body]) => <article key={title} className="dawn-card"><h3>{title}</h3><p>{body}</p></article>)}</div>
        </section>
        <Demo c={c} />
        <section id="como-funciona" className="dawn-section" aria-labelledby="dawn-journey-title">
          <h2 id="dawn-journey-title">{c.journeyTitle}</h2>
          <p className="dawn-intro">{c.journeyIntro}</p>
          <ol className="dawn-journey">{c.journey.map(([title, body]) => <li key={title}><h3>{title}</h3><p>{body}</p></li>)}</ol>
          <Link className="dawn-button" to={firstEvidence}>{c.start}</Link>
        </section>
        <section id="privacidad" className="dawn-section dawn-privacy" aria-labelledby="dawn-privacy-title">
          <h2 id="dawn-privacy-title">{c.privacyTitle}</h2>
          <div className="dawn-card-grid">{c.privacy.map(([title, body]) => <article key={title} className="dawn-card"><h3>{title}</h3><p>{body}</p></article>)}</div>
          <Link to="/privacidad">{c.notice}</Link>
        </section>
        <section id="hoy" className="dawn-section" aria-labelledby="dawn-available-title">
          <h2 id="dawn-available-title">{c.availableTitle}</h2>
          <dl className="dawn-available">{c.available.map(([title, status]) => <div key={title}><dt>{title}</dt><dd>{status}</dd></div>)}</dl>
        </section>
        <section id="preguntas-frecuentes" className="dawn-section" aria-labelledby="dawn-faq-title">
          <h2 id="dawn-faq-title">{c.faqTitle}</h2>
          <div className="dawn-faq">{c.faq.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
        </section>
        <section className="dawn-section dawn-close" aria-labelledby="dawn-end-title">
          <h2 id="dawn-end-title">{c.endTitle}</h2>
          <p className="dawn-intro">{c.endLead}</p>
          <div className="dawn-actions">
            <Link className="dawn-button" to="/login?mode=register" onClick={rememberFirstEvidence}>{c.create}</Link>
            <Link className="dawn-button dawn-button--secondary" to={firstEvidence}>{c.signIn}</Link>
          </div>
          <p className="dawn-small">{c.adults}</p>
        </section>
        <div className="dawn-footer">
          <p>{c.preview}</p>
          <nav aria-label={c.nav[3]}><Link to="/manifiesto">{c.ethics}</Link><Link to="/privacidad">{c.notice}</Link><Link to="/terminos">{c.terms}</Link></nav>
        </div>
      </Frame>
    </div>
  )
}

// ES-508: demo tocable de «Mi camino» en «Qué vas a ver al entrar» (maqueta «Landing v2» aprobada). Estado solo local; con datos de ejemplo, que no son de nadie.
import { useRef, useState } from 'react'
import type { PilotCopy } from './pilotCopy'
import { peekAnnouncement, peekStatus } from './peekView'

export function PeekDemo({ c }: { c: PilotCopy }) {
  const [step, setStep] = useState(0)
  const goRef = useRef<HTMLButtonElement>(null)
  const finished = step >= c.peek.length
  const live = peekAnnouncement(c, step)
  return (
    <figure className="lp-peek lp-rv" data-step={step}>
      <div className="lp-peek__top"><p className="lp-peek__t">{c.peekTitle}</p><span className="v7-badge lp-peek__ex">{c.peekExample}</span></div>
      <ol className="lp-peek__list">{c.peek.map((item, i) => {
        const status = peekStatus(i, step)
        return (
          <li key={item.title} className={`lp-peek__li lp-peek__li--${status}`}>
            <span className="lp-step__n lp-peek__dot">{status === 'done' ? <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M4.5 10.5l3.6 3.6 7.4-8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg> : i + 1}</span>
            <div><strong>{item.title}</strong> <span className="v7-badge lp-peek__st">{status === 'done' ? c.peekDone : status === 'now' ? c.peekNow : c.peekPending}</span><p>{item.body}</p></div>
          </li>
        )
      })}</ol>
      <div className="lp-peek__act">
        {finished
          ? <button type="button" className="v7-btn v7-btn--ghost" onClick={() => { setStep(0); requestAnimationFrame(() => goRef.current?.focus()) }}>{c.peekReset}</button>
          : <button type="button" className="v7-btn v7-btn--ghost" ref={goRef} onClick={() => setStep(s => Math.min(c.peek.length, s + 1))}>{c.peekTry}</button>}
      </div>
      <p className="lp-peek__live" role="status">{live}</p>
      <figcaption>{c.peekCaption}</figcaption>
    </figure>
  )
}

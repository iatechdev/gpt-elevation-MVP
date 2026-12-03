import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AmanecerScene } from '../amanecer/AmanecerScene'
import { useReducedMotion, useSceneAutoplay } from '../amanecer/hooks'
import type { DawnCopy } from './dawnCopy'
import { rememberFirstEvidence } from './dawnNavigation'

export function DawnHero({ c }: { c: DawnCopy }) {
  const [paused, setPaused] = useState(false)
  const reducedMotion = useReducedMotion()
  const { stage, choose, replay } = useSceneAutoplay({ paused, reducedMotion })

  return (
    <section className="dawn-hero" aria-labelledby="dawn-title">
      <div className="dawn-hero__scene">
        <AmanecerScene stage={stage} paused={paused} reducedMotion={reducedMotion} status={c.mapStatus[stage]} />
      </div>
      <div className="dawn-hero__copy">
        <p className="dawn-kicker">{c.label}</p>
        <h1 id="dawn-title">{c.title[0]} <em>{c.title[1]}</em></h1>
        <p className="dawn-lead">{c.lead}</p>
        <div className="dawn-actions">
          <a className="dawn-button" href="#ejemplo">{c.nav[1]}</a>
          <Link className="dawn-button dawn-button--secondary" to="/login?mode=register" onClick={rememberFirstEvidence}>{c.create}</Link>
        </div>
        <p className="dawn-small">{c.adults}</p>
      </div>
      <div className="dawn-map-tools" role="group" aria-label={c.mapLabel}>
        <p>{c.mapTitle}</p>
        <div className="dawn-map-buttons">
          {([0, 1, 2] as const).map(i => <button key={i} type="button" aria-pressed={i === stage}
            onClick={() => choose(i)}>{c.stages[i]}</button>)}
          {!reducedMotion && <>
            <button type="button" onClick={replay} disabled={paused}>{c.replay}</button>
            <button type="button" aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? c.resume : c.pause}</button>
          </>}
        </div>
      </div>
    </section>
  )
}

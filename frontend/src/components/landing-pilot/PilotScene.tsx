// ES-492: paisaje de la landing del piloto, SVG propio en línea (sin imágenes ni video). Decorativo (aria-hidden).
// Los cinco faroles tienen posición fija sobre el sendero (no se calculan al cargar). Colores solo con tokens --v7-* (clases en pilot.css).
const SPARKLE = 'M0-6C.6-2 2 -.6 6 0 2 .6 .6 2 0 6-.6 2-2 .6-6 0-2-.6-.6-2 0-6Z'
const TRAIL = 'M-10 392 C20 374, 40 360, 70 352 C135 336, 235 336, 195 294 C155 254, 62 252, 118 214 C172 184, 284 202, 304 150 C316 118, 350 108, 378 92'
const SPARKLES: ReadonlyArray<readonly [number, number, string]> = [[40, 40, '0s'], [150, 26, '0.9s'], [372, 168, '1.7s']]
const TREES: ReadonlyArray<readonly [number, number, number]> = [[30, 318, 1], [46, 326, 0.8], [350, 236, 0.9], [366, 244, 0.7], [262, 322, 0.8], [340, 332, 1.1]]
const LANTERNS: ReadonlyArray<readonly [number, number, number]> = [[70, 352, 1], [195, 294, 2], [118, 214, 3], [224, 190, 4], [304, 150, 5]]

export function PilotScene() {
  return (
    <svg className="lp-scene" viewBox="0 0 400 400" aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid slice">
      <defs><linearGradient id="lp-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="lp-g0" /><stop offset=".62" className="lp-g1" /><stop offset="1" className="lp-g2" /></linearGradient></defs>
      <rect width="400" height="400" fill="url(#lp-sky)" />
      <circle className="lp-sunhalo" cx="312" cy="82" r="62" /><circle className="lp-sun" cx="312" cy="82" r="28" />
      <g className="lp-cloud lp-c1"><ellipse cx="86" cy="70" rx="38" ry="11" /><ellipse cx="112" cy="62" rx="26" ry="10" /></g>
      <g className="lp-cloud lp-c2"><ellipse cx="236" cy="130" rx="30" ry="8" /><ellipse cx="254" cy="124" rx="18" ry="7" /></g>
      {SPARKLES.map(([x, y, delay]) => <path key={`${x}-${y}`} className="lp-spk" style={{ animationDelay: delay }} transform={`translate(${x} ${y})`} d={SPARKLE} />)}
      <path className="lp-h3" d="M0 236C70 196 130 214 200 190S340 170 400 204V400H0Z" />
      <path className="lp-h2" d="M0 292C60 250 150 262 228 236S350 214 400 246V400H0Z" />
      <path className="lp-h1" d="M0 330C80 296 170 318 260 292S370 280 400 296V400H0Z" />
      <path className="lp-flagpole" d="M378 92V56" /><path className="lp-flag" d="M378 56l-26 8 26 8z" />
      {TREES.map(([x, y, k]) => <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${k})`}><rect className="lp-trk" x="-1.5" y="0" width="3" height="9" /><ellipse className="lp-fol" cx="0" cy="-6" rx="8" ry="12" /></g>)}
      <path className="lp-road" d={TRAIL} />
      <path className="lp-trail" pathLength={1} d={TRAIL} />
      {LANTERNS.map(([x, y, n]) => (
        <g key={n} className={`lp-lt lp-lt${n}`} transform={`translate(${x} ${y})`}>
          <circle className="lp-halo" r="17" /><path className="lp-stem" d="M0 0V-10" /><rect className="lp-lamp" x="-6" y="-24" width="12" height="15" rx="5" /><text className="lp-ln" y="-12.5" textAnchor="middle">{n}</text>
        </g>
      ))}
    </svg>
  )
}

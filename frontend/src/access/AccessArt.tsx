// ES-504: ilustración decorativa del acceso (camino con hitos hacia una bandera). Solo se muestra desde 901 px (CSS); aria-hidden. Colores por tokens --v7-*.
import { useId } from 'react'

export function AccessArt() {
  const gradient = `${useId()}-sky`
  const path = 'M-10 392C20 374 40 360 70 352C135 336 235 336 195 294C155 254 62 252 118 214C172 184 284 202 304 150C316 118 350 108 378 92'
  return (
    <div className="ac-art" aria-hidden="true">
      <div className="ac-art__frame">
        <svg className="ac-art__svg" viewBox="0 0 400 400" focusable="false">
          <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="g0" /><stop offset=".62" className="g1" /><stop offset="1" className="g2" /></linearGradient></defs>
          <rect width="400" height="400" fill={`url(#${gradient})`} />
          <circle className="sunh" cx="312" cy="86" r="60" /><circle className="sun" cx="312" cy="86" r="28" />
          <g className="cl"><ellipse cx="86" cy="74" rx="38" ry="11" /><ellipse cx="112" cy="66" rx="26" ry="10" /></g>
          <path className="h3" d="M0 236C70 196 130 214 200 190S340 170 400 204V400H0Z" /><path className="h2" d="M0 292C60 250 150 262 228 236S350 214 400 246V400H0Z" /><path className="h1" d="M0 330C80 296 170 318 260 292S370 280 400 296V400H0Z" />
          <path className="rd" d={path} /><path className="tr" d={path} />
          {[[70, 352], [195, 294], [118, 214], [304, 150]].map(([x, y]) => <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}><circle className="hl" r="16" /><rect className="lp" x="-6" y="-24" width="12" height="15" rx="5" /></g>)}
          <path className="fp" d="M378 92V56" /><path className="fg" d="M378 56l-26 8 26 8z" />
        </svg>
      </div>
    </div>
  )
}

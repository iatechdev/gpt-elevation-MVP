// ES-458: paisaje «antes del amanecer» de la portada de /manifiesto, en capas SVG propias (la maqueta aprobada). No usa ni modifica AmanecerScene (compartida con la portada v7).
// Cada capa es su propio elemento para que el desplazamiento (paralaje) y la deriva de las nubes sean transformaciones compuestas por la GPU, sin repintar el resto.
// Colores: tokens --sc-* del marco (claro y oscuro). `data-k` = fracción del desplazamiento de la página que sigue cada capa (lo aplica ManifestoReader).
const VIEW = { viewBox: '0 0 1600 800', preserveAspectRatio: 'xMidYMid slice', focusable: 'false', 'aria-hidden': true } as const

const grad = (id: string, from: string, to: string) => (
  <linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={`var(--sc-${from})`} /><stop offset="1" stopColor={`var(--sc-${to})`} /></linearGradient>
)

export function HeroScene() {
  return (
    <>
      <svg className="mf-sc" {...VIEW}>
        <defs>
          <linearGradient id="mf-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--sc-top1)" /><stop offset=".45" stopColor="var(--sc-mid1)" /><stop offset=".78" stopColor="var(--sc-hor1)" /></linearGradient>
          <radialGradient id="mf-glow" cx=".5" cy="1" r=".6"><stop offset="0" stopColor="var(--sc-glow)" stopOpacity=".75" /><stop offset="1" stopColor="var(--sc-glow)" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="1600" height="800" fill="url(#mf-sky)" />
        <g className="mf-stars" fill="#fff"><circle cx="180" cy="90" r="2" /><circle cx="420" cy="160" r="1.6" /><circle cx="700" cy="70" r="2.2" /><circle cx="980" cy="140" r="1.6" /><circle cx="1240" cy="80" r="2" /><circle cx="1460" cy="190" r="1.6" /><circle cx="320" cy="260" r="1.4" /><circle cx="1100" cy="250" r="1.4" /></g>
        <ellipse cx="1000" cy="560" rx="620" ry="240" fill="url(#mf-glow)" />
      </svg>
      <svg className="mf-sc mf-cloud" {...VIEW}>
        <g fill="var(--sc-cloud)" opacity=".55"><ellipse cx="300" cy="230" rx="170" ry="18" /><ellipse cx="420" cy="214" rx="110" ry="14" /><ellipse cx="1180" cy="300" rx="200" ry="20" /><ellipse cx="1290" cy="282" rx="120" ry="14" /></g>
      </svg>
      <svg className="mf-sc mf-par" data-k="0.06" {...VIEW}><defs>{grad('mf-far', 'far1', 'far0')}</defs><path d="M0 520 Q160 430 320 500 T620 470 Q800 400 980 480 T1300 450 Q1460 420 1600 480 V800 H0Z" fill="url(#mf-far)" /></svg>
      <svg className="mf-sc mf-par" data-k="0.12" {...VIEW}><defs>{grad('mf-mid', 'mid-r1', 'mid-r0')}</defs><path d="M0 590 Q200 500 420 570 T820 540 Q1020 480 1220 560 T1600 530 V800 H0Z" fill="url(#mf-mid)" /></svg>
      <svg className="mf-sc mf-par" data-k="0.2" {...VIEW}><defs>{grad('mf-mass', 'mass1', 'mass0')}</defs><path d="M0 650 Q260 580 520 640 T1000 620 Q1260 580 1600 650 V800 H0Z" fill="url(#mf-mass)" /></svg>
      <svg className="mf-sc mf-par" data-k="0.3" {...VIEW}><defs>{grad('mf-mead', 'mead1', 'mead0')}</defs><path d="M0 720 Q300 680 640 715 T1240 700 Q1440 690 1600 710 V800 H0Z" fill="url(#mf-mead)" /></svg>
    </>
  )
}

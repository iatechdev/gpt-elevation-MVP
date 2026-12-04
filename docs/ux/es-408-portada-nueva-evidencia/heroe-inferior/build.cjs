// Genera heroe.html a partir de ../anchos-1920/portada-anchos.html (misma regla de ancho). Tres estados: hoy · A (recomendada) · B.
const fs = require('fs'); process.chdir(__dirname)
let html = fs.readFileSync('../anchos-1920/portada-anchos.html', 'utf8')
const rep = (a, b) => { if (!html.includes(a)) throw new Error('no encontrado: ' + a.slice(0, 60)); html = html.split(a).join(b) }
rep('<title>Elevation · Portada, anchos (maqueta)</title>', '<title>Elevation · Parte inferior del héroe (maqueta)</title>')
rep('maqueta de anchos y animaciones · no es producto', 'maqueta del héroe · no es producto'); rep('width and motion mockup · not product', 'hero mockup · not product')
rep('</style>', `
/* PROPUESTA A: el velo solo detrás del texto, se desvanece en todas direcciones (sin costura vertical) */
.herotxt .btn--ghost{background:var(--card)}
@media (max-width:900px){:root[data-hero=a] .heroviz{margin-bottom:3.5rem}}
@media (min-width:901px){:root[data-hero=a] .hero6::after,:root[data-hero=b] .hero6::after{display:none}:root[data-hero=a] .herotxt,:root[data-hero=b] .herotxt{position:relative;isolation:isolate}:root[data-hero=a] .herotxt::before,:root[data-hero=b] .herotxt::before{content:"";position:absolute;inset:0 -2.5rem;z-index:-1;border-radius:3rem;background:var(--velo-a);filter:blur(44px);pointer-events:none}}
:root{--velo-a:rgba(245,246,252,.80)}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--velo-a:rgba(9,12,38,.74)}}
:root[data-theme=dark]{--velo-a:rgba(9,12,38,.74)}
@media (min-width:901px){:root[data-hero=a] .hero6{--sy:.86}:root[data-hero=a] .adults,:root[data-hero=b] .adults{align-self:flex-start;width:fit-content;background:var(--card-a);border-radius:999px;padding:.25rem .9rem}}
@media (min-width:901px) and (max-height:820px){:root[data-hero=a] .hero6{--sy:.80}}
/* PROPUESTA B: sin dibujo nuevo, héroe más bajo (asoma la sección siguiente) */
@media (min-width:901px){:root[data-hero=b] .hero6{min-height:clamp(560px,100svh - 9rem,820px);--sy:.90}}
.hsel button{min-height:2.75rem;padding:0 .8rem;border:1.5px solid currentColor;border-radius:999px;background:none;color:inherit;font:600 .85rem var(--font-body);cursor:pointer}.hsel button[aria-pressed=true]{background:var(--bg);color:var(--ink)}
</style>`)
/* primer plano de la propuesta A: dos lomas con pinos grandes y el tramo de sendero que llega hasta ti (decorativo, no representa datos) */
rep('/* tu luz: lo que ya puedes respaldar */', `if (o.fg && document.documentElement.getAttribute('data-hero') === 'a' && T.sy < 1) {
        var base = mead(.5) * T.sy, room = 1 - base
        var loma = function (k, amp, ph) { return function (x) { return base + room * k + amp * Math.sin(x * 4.2 + ph) + amp * .5 * Math.sin(x * 11 + ph * 2) } }
        var capas = [[loma(.30, .018, 1.2), .35, 38, .045], [loma(.66, .024, 3.9), .75, 27, .075]]
        capas.forEach(function (L, n) {
          var f = L[0]; ctx.beginPath(); ctx.moveTo(-10, H + 4); for (i = 0; i <= 90; i++) ctx.lineTo(i / 90 * W, f(i / 90) * H); ctx.lineTo(W + 10, H + 4); ctx.closePath()
          g = ctx.createLinearGradient(0, H * (base + room * .2), 0, H); g.addColorStop(0, mix(c.mead0, c.mead1, p)); g.addColorStop(1, mix(c.meadB0, c.meadB1, p)); ctx.fillStyle = g; ctx.fill()
          ctx.fillStyle = mix(c.tree0, c.tree1, p, .55 + .45 * L[1])
          for (i = 0; i < L[2]; i++) { x = (i + .5 + .42 * Math.sin(i * 7.3 + n * 2)) / L[2]; if (x > .55 && x < .80) continue; var th = (L[3] * (.6 + .5 * (Math.sin(i * 12.9 + n) * .5 + .5))) * H, tx = x * W, ty = f(x) * H + 6 * d
            ctx.beginPath(); ctx.moveTo(tx, ty - th); ctx.lineTo(tx + th * .17, ty - th * .55); ctx.lineTo(tx + th * .08, ty - th * .55); ctx.lineTo(tx + th * .28, ty); ctx.lineTo(tx - th * .28, ty); ctx.lineTo(tx - th * .08, ty - th * .55); ctx.lineTo(tx - th * .17, ty - th * .55); ctx.closePath(); ctx.fill() }
        })
        if (T.you) { var ax = T.you.x * W, ay = T.you.y * H * T.sy; ctx.save(); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(W * .60, H + 10); ctx.bezierCurveTo(W * .76, H * (base + room * .78), W * .62, H * (base + room * .34), ax, ay)
          ctx.strokeStyle = alpha(c.trail, .28); ctx.lineWidth = 15 * d; ctx.stroke(); ctx.setLineDash([.5 * d, 12 * d]); ctx.strokeStyle = c.trail; ctx.lineWidth = 4.5 * d; ctx.stroke(); ctx.restore() }
      }
      /* tu luz: lo que ya puedes respaldar */`)
rep('reach: { x: HERO.you[0], y: HERO.you[1] }, mark:', 'fg: true, reach: { x: HERO.you[0], y: HERO.you[1] }, mark:')
rep("T.sy = parseFloat(getComputedStyle(canvas).getPropertyValue('--sy')) || 1;", "var host = canvas.parentElement; host.style.removeProperty('--sy'); T.sy = parseFloat(getComputedStyle(canvas).getPropertyValue('--sy')) || 1; var bx = o.fg && innerWidth > 900 && document.documentElement.getAttribute('data-hero') !== 'hoy' && document.querySelector('.barbox'); if (bx) { var room = bx.getBoundingClientRect().top - r.top - 6.2 * parseFloat(getComputedStyle(document.documentElement).fontSize) - 8; var fit = room / (mead(.7) * r.height); if (fit > .4 && fit < T.sy) { T.sy = fit; host.style.setProperty('--sy', fit.toFixed(3)) } }")
rep('function create(canvas, o) {', "function create(canvas, o) {")
rep('  window.__v7 = S', `  var H0 = 'a'; try { H0 = new URLSearchParams(location.search).get('hero') || 'a' } catch (e) {}
  document.documentElement.setAttribute('data-hero', H0)
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-herov]'); if (!b) return; document.documentElement.setAttribute('data-hero', b.getAttribute('data-herov')); render(false) })
  window.__v7 = S`)
rep("return '<div class=\"wrap\"><b>ES-408 · '", "var hv = document.documentElement.getAttribute('data-hero'); return '<div class=\"wrap\"><span class=\"hsel\" role=\"group\" aria-label=\"Héroe\">' + [['hoy', 'Hoy'], ['a', 'A (recomendada)'], ['b', 'B']].map(function (o) { return '<button type=\"button\" data-herov=\"' + o[0] + '\" aria-pressed=\"' + (hv === o[0]) + '\">' + o[1] + '</button>' }).join(' ') + '</span><b>ES-408 · '")
fs.writeFileSync('heroe.html', html); console.log('ok', Math.round(html.length / 1024), 'KB')

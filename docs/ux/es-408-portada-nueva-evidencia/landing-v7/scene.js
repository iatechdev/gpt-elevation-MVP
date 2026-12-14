/* ES-408 · Portada v7 · Escena «amanecer en alta montaña» dibujada en canvas. La montaña es tu potencial; lo que cambia es la luz:
   cuanto más respaldas con evidencias, más amanece, más lejos alcanza tu luz y más camino se ve. Ilustrativo: no representa datos de nadie.
   Sin dependencias. Respeta movimiento reducido y pausa. */
(function (root) {
  'use strict'
  var live = [], hiddenTab = false, cache = {}
  document.addEventListener('visibilitychange', function () { hiddenTab = document.hidden; live.forEach(function (t) { t._kick() }) })

  function rgb(s) {
    if (cache[s]) return cache[s]
    var m, r = [0, 0, 0, 1]; s = String(s).trim()
    if ((m = /^#([0-9a-f]{6})$/i.exec(s))) r = [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16), 1]
    else if ((m = /^#([0-9a-f]{3})$/i.exec(s))) r = [parseInt(m[1][0] + m[1][0], 16), parseInt(m[1][1] + m[1][1], 16), parseInt(m[1][2] + m[1][2], 16), 1]
    else if ((m = /rgba?\(([^)]+)\)/.exec(s))) { var a = m[1].split(',').map(parseFloat); r = [a[0], a[1], a[2], a.length > 3 ? a[3] : 1] }
    cache[s] = r; return r
  }
  function mix(a, b, t, alpha) { var A = rgb(a), B = rgb(b); return 'rgba(' + Math.round(A[0] + (B[0] - A[0]) * t) + ',' + Math.round(A[1] + (B[1] - A[1]) * t) + ',' + Math.round(A[2] + (B[2] - A[2]) * t) + ',' + ((A[3] + (B[3] - A[3]) * t) * (alpha == null ? 1 : alpha)).toFixed(3) + ')' }
  function alpha(c, k) { var A = rgb(c); return 'rgba(' + A[0] + ',' + A[1] + ',' + A[2] + ',' + (A[3] * k).toFixed(3) + ')' }
  function nz(x, s) { return Math.sin(x * 19 + s) * .5 + Math.sin(x * 37 + s * 2.3) * .3 + Math.sin(x * 71 + s * 4.1) * .2 }

  /* Geometría (fracciones del lienzo). Cumbre principal arriba a la derecha; tú, en el prado de abajo. */
  var PK = [[.80, .29, 1.0], [.55, .50, .9], [.97, .40, 1.2], [.40, .75, .7]]
  function ridge(x) { var y = 9, i, p; for (i = 0; i < PK.length; i++) { p = PK[i]; y = Math.min(y, p[1] + Math.pow(Math.abs(x - p[0]), .94) * p[2]) } return y + nz(x, 3) * .011 + Math.abs(nz(x * 2.1, 8)) * .008 }
  function far(x) { return .60 + .045 * nz(x, 1) + .05 * Math.sin(x * 3.2 + .5) }
  function mid(x) { return .70 + .04 * nz(x, 2) + .045 * Math.sin(x * 4.1 + 2) }
  function mead(x) { return .81 + .02 * Math.sin(x * 5 + 1) + .01 * Math.sin(x * 13) }
  /* sendero: puntos clave (x, y deseada); y se fuerza dentro de la montaña. El índice 3 es «tu siguiente paso». */
  var KEY = [[.70, 0], [.62, .745], [.71, .70], [.60, .64], [.70, .57], [.64, .50], [.75, .43], [.71, .39], [.80, .33]]
  function trailKeys() { return KEY.map(function (k, i) { return i === 0 ? [k[0], mead(k[0])] : [k[0], Math.max(k[1], ridge(k[0]) + .03)] }) }

  function create(canvas, o) {
    var ctx = canvas.getContext('2d')
    var T = {
      p: o.p0 || 0, pT: o.p0 || 0, reach: { x: o.reach ? o.reach.x : 0, y: o.reach ? o.reach.y : 0, r: 0, target: 0, on: !!o.reach },
      colors: o.colors, you: o.mark || null, flagOn: !!o.flag, trailOn: !!o.trail, trailAmt: 0, trailTarget: 0, flag: 0, flagTarget: 0,
      pointer: o.pointer !== false, drift: o.drift !== false, dprCap: o.dprCap || 1.5, paused: false, reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      visible: true, frames: 0, raf: 0, last: 0, t: 0, W: 0, H: 0, dpr: 1, ptr: { x: 0, tx: 0 }, dense: null, L1: 0, Lt: 0
    }
    T.resize = function () {
      var r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return
      var dpr = Math.min(window.devicePixelRatio || 1, T.dprCap); canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr)
      T.W = canvas.width; T.H = canvas.height; T.dpr = dpr; T.sy = parseFloat(getComputedStyle(canvas).getPropertyValue('--sy')) || 1; T.oy = 0; var bx = o.fg && innerWidth > 900 && document.querySelector('.herobar'); if (bx) { var fit = (bx.getBoundingClientRect().top - r.top - .13 * r.height) / (mead(.7) * r.height); if (fit > .5 && fit < T.sy) T.sy = fit } if (o.low) { T.sy = parseFloat(getComputedStyle(canvas).getPropertyValue('--low')) || .55; T.oy = T.H * (1 - T.sy) } buildTrail(); T.draw(T.t)
    }
    function buildTrail() {
      if (!T.trailOn) { T.dense = null; return }
      var k = trailKeys().map(function (q) { return [q[0] * T.W, T.oy + q[1] * T.H * T.sy] }), d = [], i, j, p0, p1, p2, p3, u, cum = [0], L = 0
      for (i = 0; i < k.length - 1; i++) { p0 = k[Math.max(0, i - 1)]; p1 = k[i]; p2 = k[i + 1]; p3 = k[Math.min(k.length - 1, i + 2)]
        for (j = 0; j < 12; j++) { u = j / 12; d.push([.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * u + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u * u + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * u * u * u), .5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * u + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u * u + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u * u * u)]) } }
      d.push(k[k.length - 1])
      for (i = 1; i < d.length; i++) { L += Math.hypot(d[i][0] - d[i - 1][0], d[i][1] - d[i - 1][1]); cum.push(L) }
      T.dense = d; T.cum = cum; T.Lt = L; T.L1 = cum[3 * 12]
    }
    function ridgePath(fn, off, N) { var i; ctx.beginPath(); ctx.moveTo(-20, T.H / T.sy + 4); for (i = 0; i <= N; i++) ctx.lineTo(i / N * T.W + off, fn(i / N) * T.H); ctx.lineTo(T.W + 20, T.H / T.sy + 4); ctx.closePath() }
    T.draw = function (t) {
      if (!T.W) return
      var c = T.colors(), p = T.p, W = T.W, H = T.H, d = T.dpr, nx = T.ptr.x, g, i, x, y, s
      /* cielo */
      g = ctx.createLinearGradient(0, 0, 0, H * .86); g.addColorStop(0, mix(c.top0, c.top1, p)); g.addColorStop(.55, mix(c.mid0, c.mid1, p)); g.addColorStop(1, mix(c.hor0, c.hor1, p)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
      var st = parseFloat(c.stars) || 0
      if (st > .01) { ctx.fillStyle = '#fff'; for (i = 0; i < 70; i++) { x = (Math.sin(i * 91.7) * .5 + .5) * W; y = (Math.sin(i * 53.3 + 1) * .5 + .5) * H * .5; ctx.globalAlpha = st * (1 - p * .9) * (.35 + .65 * (Math.sin(i * 7 + t * .8) * .5 + .5)); ctx.fillRect(x, y, (1 + i % 2) * d, (1 + i % 2) * d) } ctx.globalAlpha = 1 }
      /* sol: sale por detrás de las montañas con la luz */
      var sx = (.52 + nx * .008) * W, sy = T.oy + (.80 - .50 * p) * H * (T.oy ? T.sy : 1), gr = H * (.22 + .30 * p)
      g = ctx.createRadialGradient(sx, sy, 0, sx, sy, gr); g.addColorStop(0, alpha(c.glow, .85 * p)); g.addColorStop(.35, alpha(c.glow, .38 * p)); g.addColorStop(1, alpha(c.glow, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
      if (p > .02) { ctx.fillStyle = alpha(c.sun, Math.min(1, p * 1.4)); ctx.beginPath(); ctx.arc(sx, sy, H * .042, 0, 7); ctx.fill() }
      /* nubes a la deriva */
      for (i = 0; i < 3; i++) { var cx = ((i * .37 + .1 + (T.drift ? t * (.004 + i * .0015) * (o.speed || 1) : 0)) % 1.5 - .25 + nx * .012) * W, cy = (.16 + i * .1) * H, cw = (.16 + i * .04) * W
        g = ctx.createRadialGradient(cx, cy, 0, cx, cy, cw); g.addColorStop(0, alpha(c.cloud, .55 * (.45 + .55 * p))); g.addColorStop(1, alpha(c.cloud, 0)); ctx.save(); ctx.translate(0, cy); ctx.scale(1, .22); ctx.translate(0, -cy); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, cw, 0, 7); ctx.fill(); ctx.restore() }
      if (o.birds) { ctx.save(); ctx.strokeStyle = c.markRing; ctx.globalAlpha = .75; ctx.lineWidth = 2 * d; ctx.lineCap = "round"; for (i = 0; i < 5; i++) { var bx = (((t * .055 + i * .045 + (i % 2) * .02) % 1.3) - .12) * W, by = (T.oy ? T.oy + .045 * H : .2 * H) + (i % 3) * 14 * d + Math.sin(t * 1.3 + i) * 6 * d, bw = (9 + (i % 3) * 2) * d, fl = Math.sin(t * 7 + i * 1.7) * bw * .45; ctx.beginPath(); ctx.moveTo(bx - bw, by - fl); ctx.quadraticCurveTo(bx - bw * .4, by - bw * .35, bx, by); ctx.quadraticCurveTo(bx + bw * .4, by - bw * .35, bx + bw, by - fl); ctx.stroke() } ctx.restore() }
      /* cordilleras lejanas (niebla hacia el horizonte) */
      var hor = mix(c.hor0, c.hor1, p); ctx.save(); ctx.translate(0, T.oy); ctx.scale(1, T.sy)
      ridgePath(far, nx * W * .018, 90); g = ctx.createLinearGradient(0, H * .5, 0, H * .84); g.addColorStop(0, mix(c.far0, c.far1, p)); g.addColorStop(1, hor); ctx.fillStyle = g; ctx.fill()
      ridgePath(mid, nx * W * .03, 100); g = ctx.createLinearGradient(0, H * .6, 0, H * .86); g.addColorStop(0, mix(c.mid_r0, c.mid_r1, p)); g.addColorStop(1, hor); ctx.fillStyle = g; ctx.fill()
      /* la montaña */
      var mk = o.rise ? .42 + .58 * Math.min(1, p / .62) : 1; ctx.save(); ctx.translate(0, H * .86); ctx.scale(1, mk); ctx.translate(0, -H * .86); ridgePath(ridge, 0, 160); ctx.save(); ctx.clip()
      g = ctx.createLinearGradient(0, H * .25, 0, H * .85); g.addColorStop(0, mix(c.mass0, c.mass1, p)); g.addColorStop(1, mix(c.massB0, c.massB1, p)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
      g = ctx.createLinearGradient(sx, 0, sx + W * .42, 0); g.addColorStop(0, alpha(c.lit, .85 * p)); g.addColorStop(1, alpha(c.lit, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = alpha(c.snow, .88 * p); ctx.beginPath(); ctx.moveTo(0, 0); for (i = 0; i <= 120; i++) ctx.lineTo(i / 120 * W, (.355 + .022 * nz(i / 120, 5) + Math.abs(nz(i / 120 * 3, 2)) * .01) * H); ctx.lineTo(W, 0); ctx.closePath(); ctx.fill()
      ctx.restore()
      ctx.beginPath(); for (i = 0; i <= 160; i++) { i ? ctx.lineTo(i / 160 * W, ridge(i / 160) * H) : ctx.moveTo(0, ridge(0) * H) }
      g = ctx.createLinearGradient(sx, 0, sx + W * .5, 0); g.addColorStop(0, alpha(c.rim, .95 * p)); g.addColorStop(1, alpha(c.rim, 0)); ctx.strokeStyle = g; ctx.lineWidth = 2.2 * d; ctx.lineJoin = 'round'; ctx.stroke()
      ctx.restore(); /* prado y pinos */
      ridgePath(mead, 0, 90); g = ctx.createLinearGradient(0, H * .78, 0, H); g.addColorStop(0, mix(c.mead0, c.mead1, p)); g.addColorStop(1, mix(c.meadB0, c.meadB1, p)); ctx.fillStyle = g; ctx.fill()
      ctx.fillStyle = mix(c.tree0, c.tree1, p)
      for (i = 0; i < 46; i++) { x = (i * .0231 + .013 * Math.sin(i * 3.1)); if (x > 1) continue; if (T.you && Math.abs(x - T.you.x) < .075) continue; var th = (.026 + .024 * (Math.sin(i * 12.9) * .5 + .5)) * H, tx = x * W, ty = mead(x) * H + 3 * d
        ctx.beginPath(); ctx.moveTo(tx, ty - th); ctx.lineTo(tx + th * .26, ty); ctx.lineTo(tx - th * .26, ty); ctx.closePath(); ctx.fill() }
      ctx.restore()
if (o.fg) {
        var base = T.oy / H + mead(.5) * T.sy, room = 1 - base
        var loma = function (k, amp, ph) { return function (x) { return base + room * k + amp * Math.sin(x * 4.2 + ph) + amp * .5 * Math.sin(x * 11 + ph * 2) } }
        var capas = [[loma(.30, .018, 1.2), .35, 38, .045], [loma(.66, .024, 3.9), .75, 27, .075]]
        capas.forEach(function (L, n) {
          var f = L[0]; ctx.beginPath(); ctx.moveTo(-10, H + 4); for (i = 0; i <= 90; i++) ctx.lineTo(i / 90 * W, f(i / 90) * H); ctx.lineTo(W + 10, H + 4); ctx.closePath()
          g = ctx.createLinearGradient(0, H * (base + room * .2), 0, H); g.addColorStop(0, mix(c.mead0, c.mead1, p)); g.addColorStop(1, mix(c.meadB0, c.meadB1, p)); ctx.fillStyle = g; ctx.fill()
          ctx.fillStyle = mix(c.tree0, c.tree1, p, .55 + .45 * L[1])
          for (i = 0; i < L[2]; i++) { x = (i + .5 + .42 * Math.sin(i * 7.3 + n * 2)) / L[2]; if (x > .55 && x < .80) continue; var th = (L[3] * (.6 + .5 * (Math.sin(i * 12.9 + n) * .5 + .5))) * H, tx = x * W, ty = f(x) * H + 6 * d
            ctx.beginPath(); ctx.moveTo(tx, ty - th); ctx.lineTo(tx + th * .17, ty - th * .55); ctx.lineTo(tx + th * .08, ty - th * .55); ctx.lineTo(tx + th * .28, ty); ctx.lineTo(tx - th * .28, ty); ctx.lineTo(tx - th * .08, ty - th * .55); ctx.lineTo(tx - th * .17, ty - th * .55); ctx.closePath(); ctx.fill() }
        })
        if (T.you) { var ax = T.you.x * W, ay = T.you.y * H * T.sy; ctx.save(); ctx.lineCap = 'round'; ctx.beginPath(); var sx0 = W * .60, sy0 = H * (base + room * .5); ctx.moveTo(sx0, sy0); ctx.bezierCurveTo(W * .70, H * (base + room * .42), W * .62, H * (base + room * .22), ax, ay)
          var fd = ctx.createLinearGradient(0, sy0, 0, ay); fd.addColorStop(0, alpha(c.trail, 0)); fd.addColorStop(.6, alpha(c.trail, .28)); ctx.strokeStyle = fd; ctx.lineWidth = 15 * d; ctx.stroke(); ctx.setLineDash([.5 * d, 12 * d]); var fd2 = ctx.createLinearGradient(0, sy0, 0, ay); fd2.addColorStop(0, alpha(c.trail, 0)); fd2.addColorStop(.6, alpha(c.trail, 1)); ctx.strokeStyle = fd2; ctx.lineWidth = 4.5 * d; ctx.stroke(); ctx.restore() }
      }
      /* tu luz: lo que ya puedes respaldar */
      if (T.reach.on && T.reach.r > .003) {
        var rx = T.reach.x * W, ry = T.oy + T.reach.y * H * T.sy + 10 * d, a = T.reach.r * H * 1.55, b = a * .26
        ctx.save(); ctx.translate(rx, ry); ctx.scale(1, b / a); g = ctx.createRadialGradient(0, 0, 0, 0, 0, a); g.addColorStop(0, c.reachA); g.addColorStop(1, c.reachB); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, a, 0, 7); ctx.fill(); ctx.restore()
        ctx.setLineDash([7 * d, 8 * d]); ctx.lineDashOffset = -t * 16 * d; ctx.strokeStyle = c.ring; ctx.lineWidth = 2 * d; ctx.beginPath(); ctx.ellipse(rx, ry, a, b, 0, 0, 7); ctx.stroke(); ctx.setLineDash([])
      }
      /* sendero */
      if (T.trailOn && T.dense && T.trailAmt > .01) {
        var cut = T.trailAmt <= 1 ? T.trailAmt * T.L1 : T.L1 + (Math.min(2, T.trailAmt) - 1) * (T.Lt - T.L1), dn = T.dense, cu = T.cum, last = 0
        ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(dn[0][0], dn[0][1])
        for (i = 1; i < dn.length; i++) { if (cu[i] <= cut) { ctx.lineTo(dn[i][0], dn[i][1]); last = i } else { s = (cut - cu[i - 1]) / (cu[i] - cu[i - 1]); ctx.lineTo(dn[i - 1][0] + (dn[i][0] - dn[i - 1][0]) * s, dn[i - 1][1] + (dn[i][1] - dn[i - 1][1]) * s); break } }
        ctx.strokeStyle = alpha(c.trail, .30); ctx.lineWidth = 9 * d; ctx.stroke()
        ctx.setLineDash([.5 * d, 9 * d]); ctx.lineDashOffset = -t * 22 * d; ctx.strokeStyle = c.trail; ctx.lineWidth = 3.6 * d; ctx.stroke(); ctx.restore()
      }
      /* tú estás aquí */
      if (T.you) { var mx = T.you.x * W, my = T.oy + T.you.y * H * T.sy, pulse = T.reduced || T.paused ? .5 : (t * .7) % 1
        ctx.fillStyle = c.mark; ctx.globalAlpha = .4 * (1 - pulse); ctx.beginPath(); ctx.arc(mx, my, (10 + pulse * 28) * d, 0, 7); ctx.fill(); ctx.globalAlpha = 1
        ctx.beginPath(); ctx.arc(mx, my, 9 * d, 0, 7); ctx.fillStyle = c.mark; ctx.fill(); ctx.lineWidth = 3.5 * d; ctx.strokeStyle = c.markRing; ctx.stroke() }
      /* bandera: tu siguiente paso */
      if (T.flagOn && T.flag > .02 && T.dense) { var fp = T.dense[3 * 12], fx = fp[0], fy = fp[1], fh = 50 * d * T.flag, wv = T.reduced || T.paused ? 0 : Math.sin(t * 3.2) * 3 * d
        ctx.globalAlpha = T.flag; ctx.strokeStyle = c.flagPole; ctx.lineWidth = 2.6 * d; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - fh); ctx.stroke()
        ctx.fillStyle = c.flag; ctx.beginPath(); ctx.moveTo(fx, fy - fh); ctx.quadraticCurveTo(fx + 14 * d + wv, fy - fh + 2 * d, fx + 30 * d + wv, fy - fh + 11 * d); ctx.quadraticCurveTo(fx + 14 * d - wv, fy - fh + 14 * d, fx, fy - fh + 22 * d); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1 }
      T.frames++
    }
    var ease = function (cur, tgt, dt, k) { return cur + (tgt - cur) * (1 - Math.exp(-dt * k)) }
    function tick(now) {
      T.raf = 0; if (!T.visible || hiddenTab) return
      var dt = Math.min(.05, (now - (T.last || now)) / 1000); T.last = now
      if (!T.paused) T.t += dt
      var moving = false, v
      v = ease(T.p, T.pT, dt, 1.5); if (Math.abs(v - T.pT) < .002) v = T.pT; if (v !== T.p) moving = true; T.p = v
      v = ease(T.reach.r, T.reach.target, dt, 1.5); if (Math.abs(v - T.reach.target) < .001) v = T.reach.target; if (v !== T.reach.r) moving = true; T.reach.r = v
      v = ease(T.trailAmt, T.trailTarget, dt, .9); if (Math.abs(v - T.trailTarget) < .004) v = T.trailTarget; if (v !== T.trailAmt) moving = true; T.trailAmt = v
      v = ease(T.flag, T.flagTarget, dt, 2.4); if (Math.abs(v - T.flagTarget) < .01) v = T.flagTarget; if (v !== T.flag) moving = true; T.flag = v
      if (T.paused) T.ptr.x = T.ptr.tx; else { v = ease(T.ptr.x, T.ptr.tx, dt, 4); if (Math.abs(v - T.ptr.tx) < .002) v = T.ptr.tx; if (v !== T.ptr.x) moving = true; T.ptr.x = v }
      if (!moving && !T.need && now - (T.lastDraw || 0) < 32) { T.raf = requestAnimationFrame(tick); return }
      T.lastDraw = now; T.draw(T.t)
      if (T.need) { moving = true; T.need = false }
      if ((!T.paused && !T.reduced && T.animated()) || moving) T.raf = requestAnimationFrame(tick)
    }
    T.animated = function () { return T.drift || T.trailTarget > 0 || !!T.you || (T.reach.on && T.reach.target > 0) }
    T._kick = function () { T.need = true; if (!T.raf && T.visible && !hiddenTab) { T.last = 0; T.raf = requestAnimationFrame(tick) } }
    T.setTargets = function (amps, reach, trail, flag) {
      T.pT = Math.max.apply(null, amps); if (reach != null) T.reach.target = reach; if (trail != null) T.trailTarget = trail; if (flag != null) T.flagTarget = flag
      if (T.reduced || T.paused) { T.p = T.pT; T.reach.r = T.reach.target; T.trailAmt = T.trailTarget; T.flag = T.flagTarget; T.draw(T.t) } else T._kick()
    }
    T.jump = function () { T.p = T.pT; T.reach.r = T.reach.target; T.trailAmt = T.trailTarget; T.flag = T.flagTarget; T.draw(T.t); T._kick() }
    T.setPaused = function (v) { T.paused = v; if (!v) T._kick(); else T.draw(T.t) }
    T.snapshot = function () { var dd = ctx.getImageData(0, 0, T.W, T.H).data, out = [], i; for (i = 0; i < dd.length; i += 4 * 61) out.push(dd[i], dd[i + 1], dd[i + 2]); return out }
    function onMove(e) { if (!T.pointer || T.reduced || T.paused) return; var r = canvas.getBoundingClientRect(); T.ptr.tx = (e.clientX - r.left) / r.width - .5; T._kick() }
    function onLeave() { T.ptr.tx = 0; T._kick() }
    var io = null, ro = null
    T.destroy = function () { cancelAnimationFrame(T.raf); T.raf = 0; if (io) io.disconnect(); if (ro) ro.disconnect(); canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerleave', onLeave); var i = live.indexOf(T); if (i >= 0) live.splice(i, 1) }
    canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerleave', onLeave)
    if ('IntersectionObserver' in window) { io = new IntersectionObserver(function (en) { T.visible = en[0].isIntersecting; if (T.visible) T._kick() }, { threshold: 0 }); io.observe(canvas) }
    if ('ResizeObserver' in window) { ro = new ResizeObserver(function () { T.resize() }); ro.observe(canvas) }
    live.push(T); T.resize(); T._kick()
    return T
  }
  root.Scene = { create: create, live: live, geo: { ridge: ridge, far: far, mid: mid, mead: mead, trailKeys: trailKeys } }
})(window)

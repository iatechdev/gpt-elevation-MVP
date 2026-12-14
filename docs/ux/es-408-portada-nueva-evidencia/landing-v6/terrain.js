/* ES-408 · Portada v6 · Motor del terreno: curvas de nivel calculadas en vivo (marching squares) sobre un campo de alturas.
   Ilustrativo: ninguna cifra ni forma representa datos de nadie. Sin dependencias. Respeta movimiento reducido y pausa. */
(function (root) {
  'use strict'
  var SEG = { 1: [[3, 2]], 2: [[2, 1]], 3: [[3, 1]], 4: [[0, 1]], 5: [[3, 0], [2, 1]], 6: [[0, 2]], 7: [[3, 0]], 8: [[3, 0]], 9: [[0, 2]], 10: [[3, 2], [0, 1]], 11: [[0, 1]], 12: [[3, 1]], 13: [[2, 1]], 14: [[3, 2]] }
  var live = [], hiddenTab = false
  document.addEventListener('visibilitychange', function () { hiddenTab = document.hidden; live.forEach(function (t) { t._kick() }) })

  function create(canvas, o) {
    var ctx = canvas.getContext('2d')
    var T = {
      peaks: o.peaks.map(function (p) { return { x: p.x, y: p.y, r: p.r, amp: p.amp || 0, a: p.a != null ? p.a : (p.amp || 0) } }),
      reach: { x: o.reach ? o.reach.x : 0, y: o.reach ? o.reach.y : 0, r: 0, target: 0, on: !!o.reach },
      levels: o.levels || 12, cellPx: o.cell || 10, dprCap: o.dprCap || 1.5, pointer: o.pointer !== false, drift: o.drift !== false,
      colors: o.colors, trail: o.trail || null, trailAmt: 0, trailTarget: 0, flag: 0, flagTarget: 0,
      paused: false, reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches, visible: true, frames: 0, raf: 0, last: 0, t: 0, W: 0, H: 0, cols: 0, rows: 0, field: null, ptr: { x: -1, y: -1, tx: -1, ty: -1, a: 0, ta: 0 }
    }
    T.resize = function () {
      var r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return
      var dpr = Math.min(window.devicePixelRatio || 1, T.dprCap); canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr)
      T.W = canvas.width; T.H = canvas.height; T.dpr = dpr; var cell = T.cellPx * dpr; T.cols = Math.ceil(T.W / cell); T.rows = Math.ceil(T.H / cell); T.cell = cell; T.field = new Float32Array((T.cols + 1) * (T.rows + 1)); T.draw(0)
    }
    function height(px, py, t) {
      var h = 0, i, p, dx, dy, s
      for (i = 0; i < T.peaks.length; i++) { p = T.peaks[i]; if (p.a < 0.002) continue; dx = px - p.x * T.W; dy = py - p.y * T.H; s = p.r * T.H; h += p.a * Math.exp(-(dx * dx + dy * dy) / (2 * s * s)) * (1 + (T.drift ? .06 * Math.sin(t * .6 + i * 2.1 + px * .004) : 0)) }
      if (T.ptr.a > 0.002) { dx = px - T.ptr.x * T.dpr; dy = py - T.ptr.y * T.dpr; s = .13 * T.H; h += .42 * T.ptr.a * Math.exp(-(dx * dx + dy * dy) / (2 * s * s)) }
      return h
    }
    T.draw = function (t) {
      if (!T.field) return
      var c = T.colors(), cols = T.cols, rows = T.rows, cell = T.cell, f = T.field, x, y, L, k, idx, sg, s, n
      ctx.clearRect(0, 0, T.W, T.H)
      for (y = 0; y <= rows; y++) for (x = 0; x <= cols; x++) f[y * (cols + 1) + x] = height(x * cell, y * cell, t)
      /* terreno plano: puntos de rejilla (lo que todavía no tiene evidencia) */
      ctx.fillStyle = c.flat; var step = Math.max(2, Math.round(28 * T.dpr / cell)) * cell
      for (y = step; y < T.H; y += step) for (x = step; x < T.W; x += step) ctx.fillRect(x - 1, y - 1, 2 * T.dpr, 2 * T.dpr)
      for (k = 1; k <= T.levels; k++) {
        L = k / T.levels * 1.02; var idxLine = k % 4 === 0
        ctx.beginPath(); n = 0
        for (y = 0; y < rows; y++) for (x = 0; x < cols; x++) {
          var a = f[y * (cols + 1) + x], b = f[y * (cols + 1) + x + 1], cc = f[(y + 1) * (cols + 1) + x + 1], d = f[(y + 1) * (cols + 1) + x]
          idx = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (cc > L ? 2 : 0) | (d > L ? 1 : 0); if (idx === 0 || idx === 15) continue
          sg = SEG[idx]
          for (s = 0; s < sg.length; s++) {
            var e0 = sg[s][0], e1 = sg[s][1], x0, y0, x1, y1
            if (e0 === 0) { x0 = (x + (L - a) / (b - a)) * cell; y0 = y * cell } else if (e0 === 1) { x0 = (x + 1) * cell; y0 = (y + (L - b) / (cc - b)) * cell } else if (e0 === 2) { x0 = (x + (L - d) / (cc - d)) * cell; y0 = (y + 1) * cell } else { x0 = x * cell; y0 = (y + (L - a) / (d - a)) * cell }
            if (e1 === 0) { x1 = (x + (L - a) / (b - a)) * cell; y1 = y * cell } else if (e1 === 1) { x1 = (x + 1) * cell; y1 = (y + (L - b) / (cc - b)) * cell } else if (e1 === 2) { x1 = (x + (L - d) / (cc - d)) * cell; y1 = (y + 1) * cell } else { x1 = x * cell; y1 = (y + (L - a) / (d - a)) * cell }
            ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); n++
          }
        }
        if (n) { ctx.strokeStyle = idxLine ? c.idx : c.line; ctx.globalAlpha = idxLine ? 1 : .55 + .35 * (k / T.levels); ctx.lineWidth = (idxLine ? 2.1 : 1.15) * T.dpr; ctx.lineJoin = 'round'; ctx.stroke() }
      }
      ctx.globalAlpha = 1
      if (T.reach.on && T.reach.r > 0.004) {
        var rx = T.reach.x * T.W, ry = T.reach.y * T.H, rr = T.reach.r * T.H, g = ctx.createRadialGradient(rx, ry, 0, rx, ry, rr)
        g.addColorStop(0, c.reachA); g.addColorStop(1, c.reachB); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(rx, ry, rr, 0, 7); ctx.fill()
        ctx.setLineDash([6 * T.dpr, 8 * T.dpr]); ctx.lineDashOffset = -t * 14 * T.dpr; ctx.strokeStyle = c.mark; ctx.lineWidth = 1.6 * T.dpr; ctx.globalAlpha = .9; ctx.beginPath(); ctx.arc(rx, ry, rr, 0, 7); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1
      }
      if (T.trail && T.trailAmt > 0.01) {
        ctx.save(); ctx.lineCap = 'round'; T.trail.forEach(function (tr) {
          var amt = Math.max(0, Math.min(1, T.trailAmt * tr.k - tr.from)); if (amt <= 0.01) return
          var q = tr.pts.map(function (p) { return [p[0] * T.W, p[1] * T.H] }); ctx.setLineDash([5 * T.dpr, 11 * T.dpr]); ctx.lineDashOffset = -t * 26 * T.dpr; ctx.strokeStyle = c.mark; ctx.lineWidth = (tr.w || 3.2) * T.dpr; ctx.globalAlpha = (tr.alpha || 1) * amt
          ctx.shadowColor = c.mark; ctx.shadowBlur = 10 * T.dpr; ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]); ctx.bezierCurveTo(q[1][0], q[1][1], q[2][0], q[2][1], q[3][0], q[3][1]); ctx.stroke() }); ctx.restore()
      }
      if (T.mark) { var m = T.mark, mx = m.x * T.W, my = m.y * T.H, pulse = T.reduced || T.paused ? .5 : (t * .7) % 1; ctx.fillStyle = c.mark; ctx.globalAlpha = .35 * (1 - pulse); ctx.beginPath(); ctx.arc(mx, my, (10 + pulse * 30) * T.dpr, 0, 7); ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(mx, my, 9 * T.dpr, 0, 7); ctx.fillStyle = c.mark; ctx.fill(); ctx.lineWidth = 3.5 * T.dpr; ctx.strokeStyle = c.bg; ctx.stroke() }
      if (T.flagPt && T.flag > 0.02) { var fx = T.flagPt.x * T.W, fy = T.flagPt.y * T.H, fh = 44 * T.dpr * T.flag; ctx.globalAlpha = T.flag; ctx.strokeStyle = c.flagPole; ctx.lineWidth = 2.5 * T.dpr; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - fh); ctx.stroke(); ctx.fillStyle = c.flag; ctx.beginPath(); ctx.moveTo(fx, fy - fh); ctx.lineTo(fx + 28 * T.dpr * T.flag, fy - fh + 10 * T.dpr * T.flag); ctx.lineTo(fx, fy - fh + 20 * T.dpr * T.flag); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1 }
      T.frames++
    }
    var ease = function (cur, tgt, dt, k) { return cur + (tgt - cur) * (1 - Math.exp(-dt * k)) }
    function tick(now) {
      T.raf = 0; if (!T.visible || hiddenTab) return
      var dt = Math.min(.05, (now - (T.last || now)) / 1000); T.last = now
      if (!T.paused) T.t += dt
      var moving = false, i, p
      for (i = 0; i < T.peaks.length; i++) { p = T.peaks[i]; var na = ease(p.a, p.amp, dt, 1.7); if (Math.abs(na - p.amp) < .002) na = p.amp; if (na !== p.a) moving = true; p.a = na }
      var nr = ease(T.reach.r, T.reach.target, dt, 1.5); if (Math.abs(nr - T.reach.target) < .001) nr = T.reach.target; if (nr !== T.reach.r) moving = true; T.reach.r = nr
      var nt = ease(T.trailAmt, T.trailTarget, dt, 1.1); if (Math.abs(nt - T.trailTarget) < .004) nt = T.trailTarget; if (nt !== T.trailAmt) moving = true; T.trailAmt = nt
      var nf = ease(T.flag, T.flagTarget, dt, 2.4); if (Math.abs(nf - T.flagTarget) < .01) nf = T.flagTarget; if (nf !== T.flag) moving = true; T.flag = nf
      var pp = T.ptr; pp.x += (pp.tx - pp.x) * (1 - Math.exp(-dt * 9)); pp.y += (pp.ty - pp.y) * (1 - Math.exp(-dt * 9)); var na2 = ease(pp.a, pp.ta, dt, 4); if (Math.abs(na2 - pp.ta) < .004) na2 = pp.ta; if (na2 !== pp.a) moving = true; pp.a = na2
      if (pp.a > 0.01 && (Math.abs(pp.tx - pp.x) > .4 || Math.abs(pp.ty - pp.y) > .4)) moving = true
      T.draw(T.t)
      if (T.need) { moving = true; T.need = false }
      if ((!T.paused && !T.reduced && T.animated()) || moving) T.raf = requestAnimationFrame(tick)
    }
    T.animated = function () { return T.drift || T.trailTarget > 0 || !!T.mark || (T.reach.on && T.reach.target > 0) }
    T._kick = function () { T.need = true; if (!T.raf && T.visible && !hiddenTab) { T.last = 0; T.raf = requestAnimationFrame(tick) } }
    T.setTargets = function (amps, reach, trail, flag) {
      amps.forEach(function (a, i) { T.peaks[i].amp = a }); if (reach != null) T.reach.target = reach; if (trail != null) T.trailTarget = trail; if (flag != null) T.flagTarget = flag
      if (T.reduced || T.paused) { T.peaks.forEach(function (p) { p.a = p.amp }); T.reach.r = T.reach.target; T.trailAmt = T.trailTarget; T.flag = T.flagTarget; T.draw(T.t) } else T._kick()
    }
    T.jump = function () { T.peaks.forEach(function (p) { p.a = p.amp }); T.reach.r = T.reach.target; T.trailAmt = T.trailTarget; T.flag = T.flagTarget; T.draw(T.t); T._kick() }
    T.setPaused = function (v) { T.paused = v; if (!v) T._kick(); else T.draw(T.t) }
    T.destroy = function () { cancelAnimationFrame(T.raf); T.raf = 0; if (io) io.disconnect(); if (ro) ro.disconnect(); canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerleave', onLeave); var i = live.indexOf(T); if (i >= 0) live.splice(i, 1) }
    function onMove(e) { if (!T.pointer || T.reduced || T.paused) return; var r = canvas.getBoundingClientRect(); T.ptr.tx = e.clientX - r.left; T.ptr.ty = e.clientY - r.top; if (T.ptr.a < .01) { T.ptr.x = T.ptr.tx; T.ptr.y = T.ptr.ty } T.ptr.ta = 1; T._kick() }
    function onLeave() { T.ptr.ta = 0; T._kick() }
    var io = null, ro = null
    canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerleave', onLeave)
    if ('IntersectionObserver' in window) { io = new IntersectionObserver(function (en) { T.visible = en[0].isIntersecting; if (T.visible) T._kick() }, { threshold: 0 }); io.observe(canvas) }
    if ('ResizeObserver' in window) { ro = new ResizeObserver(function () { T.resize() }); ro.observe(canvas) }
    T.mark = o.mark || null; T.flagPt = o.flagPt || null; live.push(T); T.resize(); T._kick()
    return T
  }
  root.Terrain = { create: create, live: live }
})(window)

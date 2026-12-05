/* ES-408 · Portada v5. DISEÑO, no es producto. Nada se envía ni se guarda. Textos: textos.js. */
(function () {
  'use strict'
  var DICT = {}; window.V5.T.forEach(function (r) { DICT[r[0]] = { es: r[2], en: r[3] } })
  var S = { lang: 'es', theme: 'auto', step: 0, decision: null }
  try { S.lang = localStorage.getItem('v5_lang') || (/^en/i.test(navigator.language) ? 'en' : 'es') } catch (e) {}
  var $ = function (q) { return document.querySelector(q) }
  function t(k, v) { var d = DICT[k]; if (!d) return '⚠' + k; var s = d[S.lang]; if (v) Object.keys(v).forEach(function (n) { s = s.replace('{' + n + '}', v[n]) }); return s }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] }) }

  /* relieve generado (ilustrativo, determinista) */
  function ring(cx, cy, rx, ry, seed) {
    var n = 18, p = [], i, a, k, f = function (v) { return v.toFixed(1) }
    for (i = 0; i < n; i++) { a = i / n * Math.PI * 2; k = 1 + .13 * Math.sin(a * 3 + seed) + .08 * Math.sin(a * 5 + seed * 2.1) + .05 * Math.cos(a * 2 + seed * .7); p.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]) }
    var d = 'M' + f(p[0][0]) + ' ' + f(p[0][1])
    for (i = 0; i < n; i++) { var a0 = p[(i - 1 + n) % n], a1 = p[i], a2 = p[(i + 1) % n], a3 = p[(i + 2) % n]; d += 'C' + f(a1[0] + (a2[0] - a0[0]) / 6) + ' ' + f(a1[1] + (a2[1] - a0[1]) / 6) + ' ' + f(a2[0] - (a3[0] - a1[0]) / 6) + ' ' + f(a2[1] - (a3[1] - a1[1]) / 6) + ' ' + f(a2[0]) + ' ' + f(a2[1]) }
    return d + 'Z'
  }
  function peaks(list, cls) {
    var out = '', n = 0
    list.forEach(function (p, pi) { for (var r = 1; r <= p[4]; r++) { out += '<path pathLength="1" class="' + (r % 4 ? '' : 'idx') + '" style="--i:' + (n++) + '" d="' + ring(p[0], p[1], p[2] * r / p[4], p[3] * r / p[4], pi * 2.3 + r * .21) + '"/>' } })
    return out
  }
  var IC = {
    pen: '<svg class="ic" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M5 27l3-9L22 4l6 6-14 14z"/><path d="M19 7l6 6M5 27l9-3"/></svg>',
    who: '<svg class="ic" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="16" cy="11" r="5"/><path d="M5 28c1-6 5-9 11-9s10 3 11 9"/></svg>',
    map: '<svg class="ic" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M3 24c5-12 9 3 14-7s8-4 12-8M3 29h26"/></svg>',
    lock: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><rect x="6" y="14" width="20" height="14"/><path d="M10 14v-4a6 6 0 0 1 12 0v4"/></svg>'
  }

  function heroMap() {
    var P = [[190, 190, 175, 125, 16], [480, 150, 125, 92, 12], [430, 390, 195, 105, 13]]
    return '<svg viewBox="0 0 640 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g class="hr">' + peaks(P) + '</g><path class="trail5" d="M440 398 C405 335 350 300 300 250 S228 210 192 196"/><circle class="halo5" cx="440" cy="398" r="20"/><circle class="dot5" cx="440" cy="398" r="9"/><text class="pin5" x="424" y="436" text-anchor="end">' + t('landing.portada.here') + '</text><path class="flag5" d="M192 196v-44l30 12-30 12"/><text class="pin5" x="178" y="138" text-anchor="end">' + t('v5.hero.flag') + '</text></svg>'
  }
  function hero() {
    return '<section class="hero5" aria-labelledby="h-hero"><div class="wrap"><div><p class="tag">' + t('landing.portada.eyebrow') + '</p><h1 id="h-hero">' + t('landing.portada.promise.p1').replace(/^(\S+)\s+(.*)$/, '$1 <em>$2</em>') + '</h1><p class="sentence">' + t('v5.hero.sentence') + '</p><div class="row" style="margin-top:1.4rem"><a class="btn" href="#demo" data-go="demo">' + t('v5.hero.cta_demo') + '</a><button type="button" class="btn btn--ghost" data-noop>' + t('landing.portada.cta_create') + '</button></div><ul class="facts"><li>' + t('landing.portada.chip_nonclinical') + '</li><li>' + t('landing.portada.chip_nojob') + '</li></ul><p class="adults">' + t('landing.portada.adults') + '</p></div><div class="heromap" role="img" aria-label="' + esc(t('landing.portada.relief_alt')) + '">' + heroMap() + '</div></div></section>'
  }
  function glance() {
    var not = ['1', '2', '3', '4'].map(function (n) { return '<li>' + t('landing.not.' + n) + '</li>' }).join('')
    return '<section id="que" class="sec" aria-labelledby="h-que"><h2 id="h-que">' + t('v5.glance.title') + '</h2><div class="glance"><div>' + IC.pen + '<h3>' + t('v5.glance.do.t') + '</h3><p>' + t('v5.glance.do.b') + '</p></div><div>' + IC.who + '<h3>' + t('v5.glance.who.t') + '</h3><p>' + t('landing.portada.audience.a1') + '</p><p class="muted">' + t('landing.portada.adults') + '</p></div><div>' + IC.map + '<h3>' + t('v5.glance.get.t') + '</h3><p>' + t('v5.glance.get.b') + '</p></div></div><div class="notis"><div><h3>' + t('landing.not.title') + '</h3><ul class="bul">' + not + '</ul></div><div class="risk"><h3>' + t('landing.trust.5.title') + '</h3><p>' + t('landing.trust.5.body') + '</p></div></div></section>'
  }

  /* demostración */
  var RINGS = 8
  function demoMap(rise) {
    var cx = 150, cy = 128, g = '', i
    for (i = 0; i < RINGS; i++) g += '<path class="rg ' + (i % 4 === 3 ? 'idx' : '') + '" style="--k:' + (RINGS - 1 - i) + '" d="' + ring(cx, cy, 20 + i * 11, 15 + i * 8, 1.7 + i * .2) + '"/>'
    var flat = ''; for (i = 1; i < 6; i++) flat += '<line x1="12" x2="408" y1="' + (i * 38) + '" y2="' + (i * 38) + '"/>'
    function dot(x, y, k, cls) { return '<g class="capdot ' + (cls || '') + '"><circle cx="' + x + '" cy="' + y + '" r="9"/><text x="' + x + '" y="' + (y + 27) + '" text-anchor="middle">' + t('v5.demo.cap.' + k) + '</text></g>' }
    var alt = t(rise ? 'v5.demo.alt1' : 'v5.demo.alt0')
    return '<div class="maprel' + (rise ? ' rise' : '') + '" id="maprel" role="img" aria-label="' + esc(alt) + '"><svg viewBox="0 0 420 240" aria-hidden="true"><g class="flat">' + flat + '</g>' + g + dot(cx, cy, 'coord', 'main') + dot(318, 78, 'plan') + dot(330, 172, 'listen') + dot(54, 56, 'present') + '</svg></div>'
  }
  function demoStage() {
    var s = S.step, d = S.decision, rise = d === 'yes' && s >= 2
    var phrase = S.lang === 'es' ? 'reorganizamos la entrega' : 'we rearranged the delivery'
    var quote = esc(t('landing.portada.try_value'))
    var card = ''
    if (s === 0) card = '<div class="qcard"><p class="tag">' + t('landing.portada.try_label') + ' <span class="badge badge--ex">' + t('landing.portada.try_example') + '</span></p><blockquote>' + quote + '</blockquote></div>'
    if (s === 1) card = '<div class="qcard"><blockquote>' + quote.replace(esc(phrase), '<mark class="hl">' + esc(phrase) + '</mark>') + '</blockquote><p class="tag">' + t('landing.portada.hint_title') + '</p><p><b>' + t('v5.demo.cap_label') + ': ' + t('v5.demo.cap.coord') + '</b></p><div class="row"><button class="btn btn--mark" type="button" data-dec="yes" aria-pressed="' + (d === 'yes') + '">' + t('landing.portada.hint_yes') + '</button><button class="btn btn--ghost" type="button" data-dec="no" aria-pressed="' + (d === 'no') + '">' + t('landing.portada.hint_no') + '</button></div>' + (d ? '' : '<p class="muted small" id="choose">' + t('v5.demo.choose') + '</p>') + '</div>'
    if (s === 2) card = '<div class="res ' + (d === 'no' ? 'res--no' : '') + '" role="status"><p><b>' + t(d === 'no' ? 'v5.demo.s3.no' : 'v5.demo.s3.yes') + '</b></p></div>'
    if (s === 3) card = '<div class="legend"><span><i style="border-style:dashed;border-color:var(--cg-muted)"></i>' + t('v5.demo.nolevel') + '</span>' + (d === 'yes' ? '<span><i style="background:var(--cg-mark)"></i>' + t('v5.demo.level1') + '</span>' : '') + '</div><div class="notice" style="margin:0">' + t('landing.v2.routes.unavailable') + '</div>'
    var last = s === 3
    return demoMap(rise) + card + '<p class="muted small" style="margin:0">' + t('v5.demo.note') + '</p><div class="ctl"><span class="count">' + t('v5.demo.step', { n: s + 1 }) + '</span><span class="row">' + (s > 0 ? '<button class="btn btn--ghost" type="button" data-nav="prev">' + t('v5.demo.prev') + '</button>' : '') + (last ? '<button class="btn" type="button" data-nav="restart">' + t('v5.demo.restart') + '</button>' : '<button class="btn" type="button" data-nav="next"' + (s === 1 && !d ? ' disabled aria-describedby="choose"' : '') + '>' + t('v5.demo.next') + '</button>') + '</span></div>'
  }
  function demo() {
    var items = [1, 2, 3, 4].map(function (n) { return '<li><button type="button" class="stepbtn" data-step="' + (n - 1) + '"' + (S.step === n - 1 ? ' aria-current="step"' : '') + '><span class="n" aria-hidden="true">' + n + '</span><b>' + t('v5.demo.s' + n + '.t') + '</b><span class="d">' + t(n === 3 ? (S.decision === 'no' ? 'v5.demo.s3.no' : 'v5.demo.s3.yes') : n === 4 ? 'v5.demo.s4.b' : 'v5.demo.s' + n + '.b') + '</span></button></li>' }).join('')
    return '<section id="demo" class="sec" aria-labelledby="h-demo"><h2 id="h-demo">' + t('v5.demo.title') + '</h2><p class="muted" style="font-size:1.15rem">' + t('v5.demo.lead') + '</p><div class="demo"><ol class="steps" aria-label="' + t('v5.demo.title') + '">' + items + '</ol><div class="stage" id="stage" aria-live="polite">' + demoStage() + '</div></div></section>'
  }

  function journey() {
    var pts = [[10, 8], [30, 30], [50, 52], [70, 72], [90, 92]]
    var line = pts.map(function (p, i) { return (i ? 'L' : 'M') + (p[0] * 10) + ' ' + (150 - p[1] * 1.3) }).join(' ')
    var solid = pts.slice(0, 4).map(function (p, i) { return (i ? 'L' : 'M') + (p[0] * 10) + ' ' + (150 - p[1] * 1.3) }).join(' ')
    var dash = 'M' + (pts[3][0] * 10) + ' ' + (150 - pts[3][1] * 1.3) + ' L' + (pts[4][0] * 10) + ' ' + (150 - pts[4][1] * 1.3)
    var prof = '<div class="profile" aria-hidden="true"><svg viewBox="0 0 1000 150" preserveAspectRatio="none"><path class="fill" d="' + solid + ' L700 150 L100 150Z"/><path class="ln" d="' + solid + '"/><path class="ln dash" d="' + dash + '"/></svg>' + pts.map(function (p, i) { return '<span class="pt' + (i === 4 ? ' soon' : '') + '" style="left:' + p[0] + '%;bottom:' + p[1] + '%"></span>' }).join('') + '</div>'
    var stops = [1, 2, 3, 4, 5].map(function (n) {
      var soon = n === 5, k = 'landing.v2.journey.s' + n
      var gain = '<div class="get"><b>' + t('landing.v2.journey.get') + '</b>' + t(k + '.g') + '</div>'
      return '<li class="stop' + (soon ? ' soon' : '') + '" data-n="' + n + '"><span class="num" aria-hidden="true">' + n + '</span><h3>' + t(k + '.t') + (soon ? ' <span class="badge badge--soon">' + t('landing.status.soon') + '</span>' : '') + '</h3><p>' + t(k + '.b') + '</p>' + gain + (soon ? '<p class="notice">' + t('landing.v2.routes.unavailable') + '</p>' : '') + '</li>'
    }).join('')
    return '<section id="recorrido" class="sec" aria-labelledby="h-rec"><h2 id="h-rec">' + t('v5.journey.title') + '</h2><p class="muted" style="font-size:1.15rem">' + t('landing.v2.journey.note') + '</p>' + prof + '<ol class="ladder">' + stops + '</ol></section>'
  }

  function privacy() {
    return '<section id="privacidad" class="sec" aria-labelledby="h-priv"><div class="band"><p class="tag">' + t('landing.privacy.title') + '</p><h2 id="h-priv" class="bigq">' + IC.lock + '<span>' + t('landing.privacy.1') + '</span></h2><h3 style="margin-top:1.4rem">' + t('v5.privacy.know') + '</h3><div class="three"><div class="card"><p>' + t('landing.privacy.share') + '</p></div><div class="card"><p>' + t('landing.privacy.4') + '</p></div><div class="card"><p>' + t('landing.privacy.3') + '</p></div></div><details class="more" data-d="priv"' + (S.open.priv ? ' open' : '') + '><summary>' + t('v5.privacy.more') + '</summary><p>' + t('landing.privacy.ai_permission') + '</p><p>' + t('landing.privacy.2') + '</p><p>' + t('landing.privacy.5') + '</p><p>' + t('landing.privacy.deletion') + '</p></details><p class="notice">' + t('landing.privacy.pending') + ' <a href="#privacidad" data-noop>' + t('landing.trust.policy') + '</a></p></div></section>'
  }
  function today() {
    var rows = [['chat', 'ok'], ['journal', 'ok'], ['evidence', 'ok'], ['resume', 'ok'], ['map', 'ok'], ['compass', 'ok'], ['data', 'ok', 'landing.today.data_note'], ['routes', 'soon'], ['exercises', 'soon', 'landing.today.exercises_note'], ['reminders', 'soon']]
    var lab = { ok: 'landing.status.available', soon: 'landing.status.soon' }
    return '<section id="hoy" class="sec" aria-labelledby="h-hoy"><h2 id="h-hoy">' + t('landing.today.title') + '</h2><ul class="today">' + rows.map(function (r) { return '<li><span>' + t('landing.today.' + r[0]) + (r[2] ? '<small>' + t(r[2]) + '</small>' : '') + '</span><span class="badge badge--' + r[1] + '">' + t(lab[r[1]]) + '</span></li>' }).join('') + '</ul><div class="pilot"><h3>' + t('landing.next.pilot.title') + '</h3><p>' + t('landing.next.pilot.body') + '</p></div></section>'
  }
  function pro() { return '<section class="sec" aria-labelledby="h-pro"><div class="pro"><div><h2 id="h-pro">' + t('v5.pro.title') + '</h2><p>' + t('v5.pro.body') + '</p></div><button class="btn btn--ghost" type="button" data-noop>' + t('v5.pro.cta') + '</button></div></section>' }
  function faq() {
    var q = [['q1', 'a1'], ['q_need', 'a_need'], ['q2', 'a2'], ['q5', 'a5'], ['q6', 'a6'], ['q9', 'a9'], ['q10', 'a10']]
    return '<section id="preguntas" class="sec" aria-labelledby="h-faq"><h2 id="h-faq">' + t('landing.faq.title') + '</h2><div class="faq">' + q.map(function (x) { return '<details data-d="' + x[0] + '"' + (S.open[x[0]] ? ' open' : '') + '><summary>' + t('landing.faq.' + x[0]) + '</summary><p>' + t('landing.faq.' + x[1]) + '</p></details>' }).join('') + '</div></section>'
  }
  function final() {
    var bg = '<svg class="bgmap" viewBox="0 0 640 520" aria-hidden="true"><g class="hr">' + peaks([[320, 260, 290, 220, 14]]) + '</g></svg>'
    return '<section class="final" aria-labelledby="h-fin">' + bg + '<div class="wrap"><h2 id="h-fin">' + t('landing.entry.title') + '</h2><p>' + t('landing.entry.body') + '</p><div class="row" style="margin:1.2rem 0"><button class="btn" type="button" data-noop>' + t('landing.portada.cta_create') + '</button><button class="btn btn--ghost" type="button" data-noop>' + t('landing.next.signin') + '</button></div><p class="adults">' + t('landing.portada.adults') + '</p><p><a href="#" data-noop>' + t('landing.entry.pro') + '</a></p></div></section>'
  }
  function page() {
    var nav = [['que', 'v5.nav.what'], ['demo', 'v5.nav.demo'], ['recorrido', 'v5.nav.journey'], ['privacidad', 'landing.nav.privacy'], ['hoy', 'landing.nav.today'], ['preguntas', 'landing.nav.faq']]
    return '<header class="hd"><div class="wrap"><a class="brand" href="#" data-noop aria-label="Elevation">Elevation<i>.</i></a><nav class="nav" aria-label="' + (S.lang === 'es' ? 'Portada' : 'Home') + '">' + nav.map(function (n) { return '<a href="#' + n[0] + '" data-go="' + n[0] + '">' + t(n[1]) + '</a>' }).join('') + '</nav><div class="end"><div class="seg" role="group" aria-label="' + t('landing.header.language') + '"><button data-lang="es" aria-pressed="' + (S.lang === 'es') + '">ES</button><button data-lang="en" aria-pressed="' + (S.lang === 'en') + '">EN</button></div><button class="btn btn--ghost signin" data-noop>' + t('landing.next.signin') + '</button></div></div></header><main id="main" tabindex="-1">' + hero() + '<div class="wrap">' + glance() + demo() + journey() + privacy() + today() + pro() + faq() + '</div>' + final() + '</main><footer class="ft"><div class="wrap"><span>' + t('landing.not.1') + '</span><span><a href="#" data-noop>' + t('landing.footer.manifest') + '</a> · <a href="#" data-noop>' + t('landing.trust.policy') + '</a> · <a href="#" data-noop>' + t('landing.footer.terms') + '</a></span></div></footer>'
  }
  S.open = {}
  function bar() {
    var es = S.lang === 'es'
    return '<div class="wrap"><b>ES-408 · ' + (es ? 'portada v5 · diseño, no es producto' : 'home v5 · design, not product') + '</b><span>' + (es ? 'Tema' : 'Theme') + '</span><span class="seg" role="group" aria-label="' + (es ? 'Tema' : 'Theme') + '">' + [['auto', 'Auto'], ['light', es ? 'Claro' : 'Light'], ['dark', es ? 'Oscuro' : 'Dark']].map(function (o) { return '<button data-theme="' + o[0] + '" aria-pressed="' + (S.theme === o[0]) + '">' + o[1] + '</button>' }).join('') + '</span></div>'
  }
  function render() {
    var y = window.scrollY
    if (S.theme === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', S.theme)
    document.documentElement.lang = S.lang; document.title = t('html.title') + ' · v5'
    $('#bar').innerHTML = bar(); $('#app').innerHTML = page(); window.scrollTo(0, y); afterDemo()
  }
  function renderDemo(focusSel) {
    var st = $('#stage'); if (!st) return
    st.innerHTML = demoStage(); document.querySelectorAll('.stepbtn').forEach(function (b) { if (+b.getAttribute('data-step') === S.step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current') })
    var d = document.querySelectorAll('.stepbtn .d'); d.forEach(function (e, i) { var n = i + 1; e.textContent = t(n === 3 ? (S.decision === 'no' ? 'v5.demo.s3.no' : 'v5.demo.s3.yes') : n === 4 ? 'v5.demo.s4.b' : 'v5.demo.s' + n + '.b') })
    afterDemo(); if (focusSel) { var f = $(focusSel); f && f.focus() }
  }
  function afterDemo() { var m = $('#maprel'); if (m && S.decision === 'yes' && S.step >= 2 && !m.classList.contains('rise')) { m.classList.remove('rise'); requestAnimationFrame(function () { requestAnimationFrame(function () { m.classList.add('rise') }) }) } }
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-lang],[data-theme],[data-go],[data-step],[data-dec],[data-nav],[data-noop]'); if (!el) return
    var ds = el.dataset
    if (ds.lang) { S.lang = ds.lang; try { localStorage.setItem('v5_lang', S.lang) } catch (x) {} render(); return }
    if (ds.theme) { S.theme = ds.theme; render(); return }
    if (ds.go) { e.preventDefault(); var s = document.getElementById(ds.go); if (s) { s.setAttribute('tabindex', '-1'); s.scrollIntoView({ block: 'start' }); s.focus({ preventScroll: true }) } return }
    if (el.hasAttribute('data-noop')) { e.preventDefault(); return }
    if (ds.step != null) { var n = +ds.step; if (n === 2 && !S.decision) n = 1; S.step = n; renderDemo(); return }
    if (ds.dec) { S.decision = ds.dec; renderDemo('[data-dec="' + ds.dec + '"]'); return }
    if (ds.nav === 'next') { S.step = Math.min(3, S.step + 1); renderDemo('[data-nav="next"]') }
    else if (ds.nav === 'prev') { S.step = Math.max(0, S.step - 1); renderDemo('[data-nav="prev"]') }
    else if (ds.nav === 'restart') { S.step = 0; S.decision = null; renderDemo('[data-nav="next"]') }
  })
  document.addEventListener('toggle', function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-d'); if (k) S.open[k] = e.target.open }, true)
  render()
})()

(function () {
  'use strict'
  var D = {}; window.V5.T.forEach(function (r) { D[r[0]] = [r[2], r[3]] }); Object.keys(window.JT).forEach(function (k) { D[k] = window.JT[k] })
  var S = { lang: 'es', step: 0, dec: null, paused: false }
  try { S.lang = new URLSearchParams(location.search).get('lang') || localStorage.getItem('r_lang') || (/^en/i.test(navigator.language) ? 'en' : 'es') } catch (e) {}
  try { var th = new URLSearchParams(location.search).get('theme'); if (th) document.documentElement.setAttribute('data-theme', th) } catch (e) {}
  var REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches
  function t(k, v) { var d = D[k]; if (!d) return '⚠' + k; var s = d[S.lang === 'es' ? 0 : 1]; if (v) s = s.replace('{n}', v); return s }
  function L(es, en) { return S.lang === 'es' ? es : en }
  var $ = function (q) { return document.querySelector(q) }
  var KEYS = ['top0', 'top1', 'mid0', 'mid1', 'hor0', 'hor1', 'far0', 'far1', 'mid-r0', 'mid-r1', 'mass0', 'mass1', 'mass-b0', 'mass-b1', 'mead0', 'mead1', 'mead-b0', 'mead-b1', 'tree0', 'tree1', 'glow', 'sun', 'cloud', 'lit', 'rim', 'snow', 'reach-a', 'reach-b', 'ring', 'trail', 'mark', 'mark-ring', 'flag', 'flag-pole', 'stars']
  function colors() { var cs = getComputedStyle(document.documentElement), o = {}; KEYS.forEach(function (k) { var n = k.replace('mid-r', 'mid_r').replace(/-([a-z])/g, function (m, c) { return c.toUpperCase() }); o[n] = cs.getPropertyValue('--sc-' + k).trim() }); return o }
  var sc = {}, timers = []
  function limits() { return t('landing.portada.chip_nonclinical') + ' · ' + t('landing.portada.chip_nojob') + ' · ' + t('landing.portada.adults') }
  function legend() { return '<div class="legend"><span><i></i>' + t('landing.portada.here') + '</span><span><i class="f"></i>' + t('v5.hero.flag') + '</span><span><i class="r"></i>' + t('v6.hero.reach') + '</span><button type="button" class="mini" data-pause aria-pressed="' + S.paused + '">' + t(S.paused ? 'v6.hero.play' : 'v6.hero.pause') + '</button></div>' }
  function header() {
    return '<header class="hd"><div class="w"><a class="brand" href="#main">Elevation.</a><nav class="nav" id="nav" aria-label="' + L('Portada', 'Home') + '"><a href="#demo">' + L('Cómo funciona', 'How it works') + '</a><a href="#privacidad">' + L('Privacidad', 'Privacy') + '</a><a href="#preguntas">' + L('Preguntas', 'Questions') + '</a></nav><div class="end"><div class="seg" role="group" aria-label="' + t('landing.header.language') + '"><button type="button" data-lang="es" aria-pressed="' + (S.lang === 'es') + '">ES</button><button type="button" data-lang="en" aria-pressed="' + (S.lang === 'en') + '">EN</button></div><button type="button" class="burger" data-menu aria-expanded="false" aria-controls="nav" aria-label="' + L('Menú', 'Menu') + '">☰</button></div></div></header>'
  }
  function hero() {
    var h = t('landing.portada.promise.p1').replace(/^(\S+)\s+(.*)$/, '$1 <em>$2</em>')
    return '<section class="hero w" aria-labelledby="h1"><div class="htxt"><p class="eyebrow">' + t('landing.portada.eyebrow') + '</p><h1 id="h1">' + h + '</h1><p class="sentence">' + t('v5.hero.sentence') + '</p><div class="pilot"><b>' + t('landing.next.pilot.title') + '</b>' + t('landing.next.pilot.body') + '</div><div class="cta"><a class="btn" href="#" data-noop>' + t('landing.next.signin') + '</a><a class="lnk" href="#demo">' + t('v5.hero.cta_demo') + '</a></div><p class="limits">' + limits() + '</p></div><figure class="art"><div class="frame" role="img" aria-label="' + t('v6.hero.alt') + '"><canvas id="c-hero" aria-hidden="true"></canvas></div>' + legend() + '<figcaption class="cap">' + t('v6.hero.caption') + '</figcaption></figure></section>'
  }
  function what() {
    return '<section class="s" id="que" aria-labelledby="h-que"><div class="w"><h2 id="h-que">' + t('v5.glance.title') + '</h2><div class="cols3"><div><h3>' + t('v5.glance.do.t') + '</h3><p>' + t('v5.glance.do.b') + '</p></div><div><h3>' + t('v5.glance.who.t') + '</h3><p>' + t('landing.portada.audience.a1') + '</p></div><div><h3>' + t('v5.glance.get.t') + '</h3><p>' + t('v5.glance.get.b') + '</p></div></div><div class="cols2"><div><h3>' + t('landing.not.title') + '</h3><ul class="not">' + [1, 2, 3, 4].map(function (n) { return '<li>' + t('landing.not.' + n) + '</li>' }).join('') + '</ul></div><div class="risk"><h3>' + t('landing.trust.5.title') + '</h3><p>' + t('landing.trust.5.body') + '</p></div></div></div></section>'
  }
  function demoCard() {
    var s = S.step, d = S.dec, ph = L('reorganizamos la entrega', 'we rearranged the delivery'), q = t('landing.portada.try_value'), c = ''
    var quoted = '<blockquote>' + q.replace(ph, '<mark>' + ph + '</mark>') + '</blockquote>'
    if (s === 0) c = '<p class="eyebrow">' + t('landing.portada.try_label') + ' · ' + t('landing.portada.try_example') + '</p><blockquote>' + q + '</blockquote>'
    if (s === 1) c = quoted + '<p class="eyebrow">' + t('landing.portada.hint_title') + '</p><p><b>' + t('v5.demo.cap_label') + ': ' + t('v5.demo.cap.coord') + '</b></p>'
    if (s === 2) c = quoted + '<p><b>' + t('v5.demo.cap_label') + ': ' + t('v5.demo.cap.coord') + '</b></p><div class="row"><button type="button" class="btn" data-dec="yes" aria-pressed="' + (d === 'yes') + '">' + t('landing.portada.hint_yes') + '</button><button type="button" class="btn btn--line" data-dec="no" aria-pressed="' + (d === 'no') + '">' + t('landing.portada.hint_no') + '</button></div>' + (d ? '<p class="res" role="status">' + t(d === 'no' ? 'v5.demo.s3.no' : 'v5.demo.s3.yes') + '</p>' : '<p class="muted small" id="choose">' + t('v5.demo.choose') + '</p>')
    if (s === 3) c = '<p class="res">' + t(d === 'yes' ? 'v5.demo.level1' : 'v5.demo.nolevel') + '</p><p>' + t('v5.demo.s4.b') + '</p><p class="note">' + t('landing.v2.routes.unavailable') + '</p>'
    var nextOff = s === 2 && !d
    return c + '<p class="muted small">' + t('v5.demo.note') + '</p><div class="row">' + (s ? '<button type="button" class="btn btn--line" data-nav="prev">' + t('v5.demo.prev') + '</button>' : '') + (s < 3 ? '<button type="button" class="btn" data-nav="next"' + (nextOff ? ' disabled aria-describedby="choose"' : '') + '>' + t('v5.demo.next') + '</button>' : '<button type="button" class="btn" data-nav="restart">' + t('v5.demo.restart') + '</button>') + '<span class="muted small">' + t('v5.demo.step', S.step + 1) + '</span></div>'
  }
  function chips() { var on = S.dec === 'yes' && S.step >= 2; return ['coord', 'plan', 'listen', 'present'].map(function (k) { return '<li class="' + (on && k === 'coord' ? 'on' : '') + '">' + t('v5.demo.cap.' + k) + (on && k === 'coord' ? ' ✓' : '') + '</li>' }).join('') }
  function demo() {
    return '<section class="s" id="demo" aria-labelledby="h-demo"><div class="w"><h2 id="h-demo">' + t('v5.demo.title') + '</h2><p class="lead">' + t('v5.demo.lead') + '</p><div class="demo"><ol class="steps">' + [1, 2, 3, 4].map(function (n) { return '<li><button type="button" class="step" data-step="' + (n - 1) + '"' + (S.step === n - 1 ? ' aria-current="step"' : '') + '><b aria-hidden="true">' + n + '</b>' + t('v5.demo.s' + n + '.t') + '</button></li>' }).join('') + '</ol><div class="art"><div class="frame" role="img" id="demomap" aria-label="' + t(S.dec === 'yes' && S.step >= 2 ? 'v5.demo.alt1' : 'v5.demo.alt0') + '"><canvas id="c-demo" aria-hidden="true"></canvas></div><ul class="chips" id="chips">' + chips() + '</ul></div><div class="card" id="card" aria-live="polite">' + demoCard() + '</div></div></div></section>'
  }
  function path() {
    return '<section class="s" id="recorrido" aria-labelledby="h-rec"><div class="w"><h2 id="h-rec">' + t('v5.journey.title') + '</h2><p class="lead">' + t('landing.v2.journey.note') + '</p><ol class="path">' + [1, 2, 3, 4, 5].map(function (n) { var k = 'landing.portada.journey.s' + n; return '<li class="' + (n === 5 ? 'soon' : '') + '"><h3>' + t(k + '.t') + '</h3>' + (n === 5 ? '<p class="small"><b>' + t('landing.status.soon') + '</b></p>' : '') + '<p>' + t(k + '.short') + '</p><p class="small muted">' + t(k + '.limit') + '</p><details><summary>' + t('landing.portada.journey.more') + '</summary><p>' + t(k + '.b') + '</p><p class="small"><b>' + t('landing.portada.journey.get') + '</b> ' + t(k + '.g') + '</p></details></li>' }).join('') + '</ol><p class="note">' + t('landing.portada.routes.unavailable') + '</p></div></section>'
  }
  function privacy() {
    return '<section class="s" id="privacidad" aria-labelledby="h-priv"><div class="w priv"><p class="eyebrow">' + t('landing.privacy.title') + '</p><h2 id="h-priv">' + t('landing.privacy.1') + '</h2><div class="cols3"><div><p>' + t('landing.privacy.share') + '</p></div><div><p>' + t('landing.privacy.4') + '</p></div><div><p>' + t('landing.privacy.3') + '</p></div></div><details><summary>' + t('v5.privacy.more') + '</summary><p>' + t('landing.privacy.ai_permission') + '</p><p>' + t('landing.privacy.2') + '</p><p>' + t('landing.privacy.5') + '</p><p>' + t('landing.privacy.deletion') + '</p></details><p class="small">' + t('landing.privacy.pending') + ' <a href="#" data-noop>' + t('landing.trust.policy') + '</a></p></div></section>'
  }
  function today() {
    var ok = ['chat', 'journal', 'evidence', 'resume', 'map', 'compass', 'data'], soon = ['routes', 'exercises', 'reminders']
    var li = function (k) { var note = k === 'data' ? 'landing.today.data_note' : k === 'exercises' ? 'landing.today.exercises_note' : null; return '<li>' + t('landing.today.' + k) + (note ? '<small>' + t(note) + '</small>' : '') + '</li>' }
    return '<section class="s" id="hoy" aria-labelledby="h-hoy"><div class="w"><h2 id="h-hoy">' + t('landing.today.title') + '</h2><div class="today"><div><h3>' + t('landing.status.available') + '</h3><ul>' + ok.map(li).join('') + '</ul></div><div class="soon"><h3>' + t('landing.status.soon') + '</h3><ul>' + soon.map(li).join('') + '</ul></div></div></div></section>'
  }
  function faq() {
    var q = [['q1', 'a1'], ['q_need', 'a_need'], ['q2', 'a2'], ['q5', 'a5'], ['q6', 'a6'], ['q9', 'a9'], ['q10', 'a10']]
    return '<section class="s" id="preguntas" aria-labelledby="h-faq"><div class="w"><h2 id="h-faq">' + t('landing.faq.title') + '</h2><div class="faq">' + q.map(function (x) { return '<details><summary>' + t('landing.faq.' + x[0]) + '</summary><p>' + t('landing.faq.' + x[1]) + '</p></details>' }).join('') + '</div></div></section>'
  }
  function fin() {
    return '<section class="fin w" aria-labelledby="h-fin"><div><h2 id="h-fin">' + t('landing.entry.title') + '</h2><p>' + t('landing.entry.body') + '</p><p class="pilot"><b>' + t('landing.next.pilot.title') + '</b>' + t('landing.next.pilot.body') + '</p><a class="btn" href="#" data-noop>' + t('landing.next.signin') + '</a><p class="limits">' + t('landing.portada.adults') + '</p><a class="lnk" href="#" data-noop>' + t('landing.entry.pro') + '</a></div><div class="art"><div class="frame" aria-hidden="true"><canvas id="c-fin"></canvas></div></div></section>'
  }
  function page() { return header() + '<main id="main">' + hero() + what() + demo() + path() + privacy() + today() + faq() + fin() + '</main><footer class="ft"><div class="w"><span>' + t('landing.not.1') + '</span><span><a href="#" data-noop>' + t('landing.footer.manifest') + '</a> · <a href="#" data-noop>' + t('landing.trust.policy') + '</a> · <a href="#" data-noop>' + t('landing.footer.terms') + '</a></span></div></footer>' }
  var you = Scene.geo.trailKeys()[0]
  function mk(id, o) { o.colors = colors; o.pointer = o.pointer !== false; var c = $('#' + id); var s = Scene.create(c, o); s.reduced = REDUCED; s.paused = S.paused; return s }
  function whenSeen(el, fn) { if (!('IntersectionObserver' in window)) return fn(); var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { fn(); io.disconnect() } }, { threshold: .3 }); io.observe(el) }
  function mount() {
    var full = [[1], .16, 2, 1]
    sc.hero = mk('c-hero', { low: true, birds: true, speed: 4, mark: { x: you[0], y: you[1] }, reach: { x: you[0], y: you[1] }, trail: true, flag: true })
    if (REDUCED || S.paused) { sc.hero.setTargets.apply(null, full); sc.hero.jump() } else { sc.hero.setTargets([.15], .05, 0, 0); timers.push(setTimeout(function () { sc.hero.setTargets([.62], .1, 1, 1) }, 700), setTimeout(function () { sc.hero.setTargets.apply(null, full) }, 2800)) }
    var m = Scene.geo.mead(.34)
    sc.demo = mk('c-demo', { rise: true, birds: true, speed: 7, mark: { x: .34, y: m }, reach: { x: .34, y: m }, pointer: false })
    demoScene()
    sc.fin = mk('c-fin', { low: true, birds: true, speed: 4, mark: { x: you[0], y: you[1] }, reach: { x: you[0], y: you[1] }, trail: true, flag: true, p0: .2 })
    var dawn = function () { sc.fin.setTargets.apply(null, full) }
    if (REDUCED) { dawn(); sc.fin.jump() } else whenSeen($('#c-fin'), dawn)
  }
  function demoScene() { var up = S.dec === 'yes' && S.step >= 2; sc.demo.setTargets([up ? .62 : 0], up ? .15 : 0) }
  function render() { timers.forEach(clearTimeout); timers = []; Object.keys(sc).forEach(function (k) { sc[k].destroy() }); sc = {}; var y = scrollY; document.documentElement.lang = S.lang; $('#app').innerHTML = page(); scrollTo(0, y); mount() }
  function renderDemo(focus) { $('#card').innerHTML = demoCard(); $('#chips').innerHTML = chips(); document.querySelectorAll('.step').forEach(function (b) { if (+b.dataset.step === S.step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current') }); $('#demomap').setAttribute('aria-label', t(S.dec === 'yes' && S.step >= 2 ? 'v5.demo.alt1' : 'v5.demo.alt0')); demoScene(); if (focus) { var f = $(focus); if (f) f.focus() } }
  function menu(open) { var n = $('#nav'), b = $('[data-menu]'); n.classList.toggle('open', open); b.setAttribute('aria-expanded', String(open)) }
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-lang],[data-menu],[data-step],[data-dec],[data-nav],[data-pause],[data-noop],.nav a'); if (!el) return; var d = el.dataset
    if (d.lang) { S.lang = d.lang; try { localStorage.setItem('r_lang', S.lang) } catch (x) {} render() }
    else if ('menu' in d) menu(el.getAttribute('aria-expanded') !== 'true')
    else if (d.step != null) { S.step = +d.step; renderDemo() }
    else if (d.dec) { S.dec = d.dec; renderDemo('[data-dec="' + d.dec + '"]') }
    else if (d.nav) { S.step = d.nav === 'next' ? Math.min(3, S.step + 1) : d.nav === 'prev' ? Math.max(0, S.step - 1) : 0; if (d.nav === 'restart') S.dec = null; renderDemo('[data-nav="next"]') }
    else if ('pause' in d) { S.paused = !S.paused; timers.forEach(clearTimeout); Object.keys(sc).forEach(function (k) { sc[k].setPaused(S.paused) }); if (S.paused) { sc.hero.setTargets([1], .16, 2, 1) } el.setAttribute('aria-pressed', String(S.paused)); el.textContent = t(S.paused ? 'v6.hero.play' : 'v6.hero.pause') }
    else if ('noop' in d) e.preventDefault()
    else menu(false)
  })
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('#nav.open')) { menu(false); $('[data-menu]').focus() } })
  render()
})()

(function () {
  'use strict'
  var D = {}; window.V5.T.forEach(function (r) { D[r[0]] = [r[2], r[3]] })
  var S = { lang: 'es', page: 'privacidad', state: 'borrador', theme: 'auto' }
  try { var q = new URLSearchParams(location.search); S.lang = q.get('lang') || (/^en/i.test(navigator.language) ? 'en' : 'es'); S.page = q.get('page') || S.page; S.state = q.get('state') || S.state; S.theme = q.get('theme') || S.theme } catch (e) {}
  var REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches
  function t(k) { var d = D[k]; return d ? d[S.lang === 'es' ? 0 : 1] : '⚠' + k }
  function L(es, en) { return S.lang === 'es' ? es : en }
  var $ = function (s) { return document.querySelector(s) }
  var DOC = window.LEGAL
  var VERSION = 'versión 2026-11-v2', BANNER = { es: 'Borrador sin revisión legal · versión 2026-11-v2', en: 'Draft without legal review · version 2026-11-v2' }
  var KIND = { c: ['Por completar', 'To complete'], v: ['Por verificar', 'To verify'], l: ['Por revisar legal', 'For legal review'] }
  function kindOf(txt) { var s = txt.replace(/^\[/, '').toUpperCase(); return /^(POR COMPLETAR|TO BE COMPLETED)/.test(s) ? 'c' : /^(VERIFICAR|TO VERIFY|VERIFY)/.test(s) ? 'v' : /^(POR REVISAR LEGAL|FOR LEGAL REVIEW|LEGAL REVIEW)/.test(s) ? 'l' : 'c' }
  var pend = []
  // el texto vigente se usa tal cual; solo cambia cómo se presentan los huecos entre corchetes
  function dress(html) {
    return html.replace(/<mark class="lg-todo">([\s\S]*?)<\/mark>/g, function (m, raw) {
      var txt = raw.replace(/^\[|\]$/g, ''), k = kindOf(raw), i = txt.indexOf(':'), body = i >= 0 ? txt.slice(i + 1).trim() : '', n = pend.length + 1
      pend.push({ id: 'p' + n, k: k, body: body })
      if (S.state === 'completo') return '<span class="slot" id="p' + n + '">‹' + (body || L('dato', 'detail')) + '›</span>'
      return '<mark class="todo todo--' + k + '" id="p' + n + '"><b>' + KIND[k][S.lang === 'es' ? 0 : 1] + '</b>' + body + '</mark>'
    })
  }
  function slug(s, i) { return 's' + i }
  function parse() {
    pend = []; var items = DOC[S.lang + ':' + S.page].items, out = [], toc = [], h1 = '', first = true, inTerms = S.page === 'terminos', tail = []
    items.forEach(function (it, idx) {
      if (it.t === 'h1') { h1 = it.html; return }
      if (it.t === 'a') { tail.push(it); return }
      if (it.t === 'h2') { var id = 's' + toc.length; toc.push({ id: id, h: it.html }); out.push('<h2 id="' + id + '">' + it.html + '</h2>'); return }
      if (it.t === 'p') { out.push('<p>' + dress(it.html) + '</p>'); return }
      if (it.t === 'ul') {
        if (inTerms) { it.li.forEach(function (li) { var m = /^<strong>([\s\S]*?)<\/strong>\s*([\s\S]*)$/.exec(li), id = 's' + toc.length, head = m[1].replace(/[.]$/, ''); toc.push({ id: id, h: head }); out.push('<section class="sec-t"><h2 id="' + id + '">' + head + '</h2><p>' + dress(m[2]) + '</p></section>') }); return }
        out.push('<ul>' + it.li.map(function (li) { return '<li>' + dress(li) + '</li>' }).join('') + '</ul>')
      }
    })
    return { h1: h1, body: out.join(''), toc: toc, tail: tail }
  }
  function header() {
    return '<header class="hd" id="hd"><div class="w"><a class="brand" href="#" data-noop aria-label="Elevation">Elevation<i>.</i></a><nav class="nav" id="nav" aria-label="' + L('Portada', 'Home') + '"><a href="#" data-noop>' + L('Cómo funciona', 'How it works') + '</a><a href="#" data-page="privacidad"' + (S.page === 'privacidad' ? ' aria-current="page"' : '') + '>' + t('landing.nav.privacy') + '</a><a href="#" data-page="manifiesto"' + (S.page === 'manifiesto' ? ' aria-current="page"' : '') + '>' + t('landing.footer.manifest') + '</a></nav><div class="end"><button type="button" class="burger" data-menu aria-expanded="false" aria-controls="nav" aria-label="' + L('Menú', 'Menu') + '">☰</button><div class="seg" role="group" aria-label="' + t('landing.header.language') + '"><button type="button" data-lang="es" aria-pressed="' + (S.lang === 'es') + '">ES</button><button type="button" data-lang="en" aria-pressed="' + (S.lang === 'en') + '">EN</button></div><button type="button" class="btn btn--ghost signin" data-noop>' + t('landing.next.signin') + '</button></div></div></header>'
  }
  function footer() { return '<footer class="ft"><div class="w"><span>' + t('landing.not.1') + '</span><nav aria-label="Legal"><a href="#" data-page="manifiesto">' + t('landing.footer.manifest') + '</a><a href="#" data-page="privacidad">' + t('landing.trust.policy') + '</a><a href="#" data-page="terminos">' + t('landing.footer.terms') + '</a></nav></div></footer>' }
  function bar() {
    var g = function (name, arr) { return '<span class="grp">' + arr.map(function (o) { return '<button type="button" data-' + name + '="' + o[0] + '" aria-pressed="' + (S[name] === o[0]) + '">' + o[1] + '</button>' }).join('') + '</span>' }
    return '<div class="w"><b>ES-408 · ' + L('maqueta de páginas legales · no es producto', 'legal pages mockup · not product') + '</b>' + g('page', [['privacidad', L('Privacidad', 'Privacy')], ['terminos', L('Términos', 'Terms')], ['manifiesto', L('Manifiesto', 'Manifesto')]]) + (S.page !== 'manifiesto' ? g('state', [['borrador', L('Borrador', 'Draft')], ['completo', L('Completo (maqueta)', 'Complete (mockup)')]]) : '') + g('theme', [['auto', 'Auto'], ['light', L('Día', 'Day')], ['dark', L('Noche', 'Night')]]) + '</div>'
  }
  function doc() {
    var d = parse(), cnt = { c: 0, v: 0, l: 0 }; pend.forEach(function (p) { cnt[p.k]++ })
    var tocHtml = d.toc.map(function (x) { return '<li><a href="#' + x.id + '" data-toc="' + x.id + '">' + x.h + '</a></li>' }).join('')
    var draft = S.state === 'borrador'
    var meta = '<div class="meta">' + (draft ? '<span class="pill pill--draft">' + BANNER[S.lang] + '</span>' : '<span class="pill">' + VERSION + '</span>') + '</div>'
    var sum = ''
    if (draft && pend.length) sum = '<details class="pend"><summary><span>' + L('Pendientes en este texto', 'Pending in this text') + ': ' + pend.length + '</span>' + ['c', 'v', 'l'].filter(function (k) { return cnt[k] }).map(function (k) { return '<span class="pill"><i class="dot dot--' + k + '"></i>' + cnt[k] + ' ' + KIND[k][S.lang === 'es' ? 0 : 1].toLowerCase() + '</span>' }).join('') + '</summary><ul>' + pend.map(function (p) { return '<li><a href="#' + p.id + '"><i class="dot dot--' + p.k + '"></i><span><b>' + KIND[p.k][S.lang === 'es' ? 0 : 1] + '</b>' + (p.body ? ' · ' + p.body.replace(/^\[|\]$/g, '').slice(0, 70) : '') + '</span></a></li>' }).join('') + '</ul></details>'
    var other = S.page === 'privacidad' ? 'terminos' : 'privacidad'
    var tail = '<div class="after"><a href="#" data-page="' + other + '">' + (S.page === 'privacidad' ? t('landing.footer.terms') : t('landing.trust.policy')) + '</a><a href="#" data-noop>' + (S.lang === 'es' ? 'Volver a crear cuenta' : 'Back to create account') + '</a></div>'
    return '<div class="w doc"><aside class="toc" aria-label="' + L('En esta página', 'On this page') + '"><h2>' + L('En esta página', 'On this page') + '</h2><ol>' + tocHtml + '</ol></aside><div><div class="head"><h1 id="h1">' + d.h1 + '</h1>' + meta + sum + '</div><details class="tocm"><summary>' + L('En esta página', 'On this page') + '</summary><ol>' + tocHtml + '</ol></details><article class="art" aria-labelledby="h1">' + d.body + '</article>' + tail + '</div></div>'
  }
  function empty() {
    var m = DOC[S.lang + ':manifiesto'].items
    var back = m[2].html.replace(/<[^>]+>/g, '')
    return '<div class="w empty"><div><h1 id="h1">' + m[0].html + '</h1><p>' + m[1].html + '</p><a class="btn btn--ghost" href="#" data-noop>' + back + '</a></div><div class="frame" role="img" aria-label="' + L('Paisaje al amanecer: aún no ha salido el sol', 'Landscape before dawn: the sun has not risen yet') + '"><canvas id="c" aria-hidden="true"></canvas></div></div>'
  }
  var sc = null, io = null
  function render() {
    if (sc) { sc.destroy(); sc = null } if (io) { io.disconnect(); io = null }
    document.documentElement.lang = S.lang; if (S.theme === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', S.theme)
    var y = scrollY; document.title = 'Elevation · ' + (S.page === 'privacidad' ? t('landing.trust.policy') : S.page === 'terminos' ? t('landing.footer.terms') : t('landing.footer.manifest'))
    $('#bar').innerHTML = bar(); $('#app').innerHTML = header() + '<main id="main" tabindex="-1">' + (S.page === 'manifiesto' ? empty() : doc()) + '</main>' + footer(); scrollTo(0, y)
    if (S.page === 'manifiesto') { var c = $('#c'); sc = Scene.create(c, { colors: colors, p0: .08, pointer: false, drift: true, speed: 3, birds: false }); sc.reduced = REDUCED } else watchToc()
  }
  var KEYS = ['top0', 'top1', 'mid0', 'mid1', 'hor0', 'hor1', 'far0', 'far1', 'mid-r0', 'mid-r1', 'mass0', 'mass1', 'mass-b0', 'mass-b1', 'mead0', 'mead1', 'mead-b0', 'mead-b1', 'tree0', 'tree1', 'glow', 'sun', 'cloud', 'lit', 'rim', 'snow', 'reach-a', 'reach-b', 'ring', 'trail', 'mark', 'mark-ring', 'flag', 'flag-pole', 'stars']
  function colors() { var cs = getComputedStyle(document.documentElement), o = {}; KEYS.forEach(function (k) { var n = k.replace('mid-r', 'mid_r').replace(/-([a-z])/g, function (m, c) { return c.toUpperCase() }); o[n] = cs.getPropertyValue('--sc-' + k).trim() }); return o }
  function watchToc() {
    if (!('IntersectionObserver' in window)) return
    var hs = [].slice.call(document.querySelectorAll('.art h2')); if (!hs.length) return
    io = new IntersectionObserver(function (en) { en.forEach(function (e) { if (e.isIntersecting) { document.querySelectorAll('.toc a').forEach(function (a) { a.setAttribute('aria-current', String(a.dataset.toc === e.target.id)) }) } }) }, { rootMargin: '-15% 0px -70% 0px' }); hs.forEach(function (h) { io.observe(h) })
  }
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-lang],[data-theme],[data-page],[data-state],[data-menu],[data-noop],.tocm a,.toc a'); if (!el) return; var d = el.dataset
    if (d.lang) { S.lang = d.lang; render() } else if (d.theme) { S.theme = d.theme; render() } else if (d.state) { S.state = d.state; render() }
    else if (d.page) { e.preventDefault(); S.page = d.page; scrollTo(0, 0); render() }
    else if ('menu' in d) { var n = $('#nav'), open = el.getAttribute('aria-expanded') !== 'true'; n.classList.toggle('open', open); el.setAttribute('aria-expanded', String(open)) }
    else if ('noop' in d) e.preventDefault()
  })
  window.addEventListener('scroll', function () { var h = $('#hd'); if (h) h.classList.toggle('scrolled', scrollY > 40) }, { passive: true })
  render()
})()

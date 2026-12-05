/* ES-408 · Portada v7 «amanecer en alta montaña». DISEÑO, no es producto. Nada se envía ni se guarda. Textos: textos.js (misma estructura y textos que la v5). */
(function () {
  'use strict'
  var DICT = {}; window.V5.T.forEach(function (r) { DICT[r[0]] = { es: r[2], en: r[3] } })
  var S = { lang: 'es', theme: 'auto', step: 0, decision: null, stage: 0, open: {}, paused: false }
  try { S.lang = localStorage.getItem('v7_lang') || (/^en/i.test(navigator.language) ? 'en' : 'es') } catch (e) {}
  var $ = function (q) { return document.querySelector(q) }
  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches, COARSE = window.matchMedia('(pointer: coarse)').matches, SMALL = window.matchMedia('(max-width: 700px)').matches
  function t(k, v) { var d = DICT[k]; if (!d) return '⚠' + k; var s = d[S.lang]; if (v) Object.keys(v).forEach(function (n) { s = s.replace('{' + n + '}', v[n]) }); return s }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] }) }
  function cv(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim() }
  function colors() { var o = {}; ['top0','top1','mid0','mid1','hor0','hor1','far0','far1','mid_r0','mid_r1','mass0','mass1','massB0','massB1','mead0','mead1','meadB0','meadB1','tree0','tree1','glow','sun','cloud','lit','rim','snow','reachA','reachB','ring','trail','mark','markRing','flag','flagPole','stars'].forEach(function (k) { o[k] = cv('--sc-' + k.replace(/_/g, '-').replace(/([A-Z])/g, function (m) { return '-' + m.toLowerCase() })) }); return o }
  var T = { hero: null, demo: null, final: null }, timers = []
  function clearTimers() { timers.forEach(clearTimeout); timers = [] }

  /* contornos decorativos estáticos (SVG) para fondos */
  function ring(cx, cy, rx, ry, seed) {
    var n = 18, p = [], i, a, k, f = function (v) { return v.toFixed(1) }
    for (i = 0; i < n; i++) { a = i / n * Math.PI * 2; k = 1 + .13 * Math.sin(a * 3 + seed) + .08 * Math.sin(a * 5 + seed * 2.1) + .05 * Math.cos(a * 2 + seed * .7); p.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]) }
    var d = 'M' + f(p[0][0]) + ' ' + f(p[0][1])
    for (i = 0; i < n; i++) { var a0 = p[(i - 1 + n) % n], a1 = p[i], a2 = p[(i + 1) % n], a3 = p[(i + 2) % n]; d += 'C' + f(a1[0] + (a2[0] - a0[0]) / 6) + ' ' + f(a1[1] + (a2[1] - a0[1]) / 6) + ' ' + f(a2[0] - (a3[0] - a1[0]) / 6) + ' ' + f(a2[1] - (a3[1] - a1[1]) / 6) + ' ' + f(a2[0]) + ' ' + f(a2[1]) }
    return d + 'Z'
  }
  function deco(list) { var o = ''; list.forEach(function (p, pi) { for (var r = 1; r <= p[4]; r++) o += '<path class="' + (r % 4 ? '' : 'idx') + '" d="' + ring(p[0], p[1], p[2] * r / p[4], p[3] * r / p[4], pi * 2.3 + r * .21) + '"/>' }); return '<svg class="decomap" viewBox="0 0 640 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g>' + o + '</g></svg>' }
  var IC = {
    pen: '<svg class="ic" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M5 27l3-9L22 4l6 6-14 14z"/><path d="M19 7l6 6M5 27l9-3"/></svg>',
    who: '<svg class="ic" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="16" cy="11" r="5"/><path d="M5 28c1-6 5-9 11-9s10 3 11 9"/></svg>',
    map: '<svg class="ic" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M3 24c5-12 9 3 14-7s8-4 12-8M3 29h26"/></svg>',
    lock: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><rect x="6" y="14" width="20" height="14"/><path d="M10 14v-4a6 6 0 0 1 12 0v4"/></svg>',
    pause: '<svg viewBox="0 0 20 20" aria-hidden="true" width="16" height="16" fill="currentColor"><rect x="4" y="3" width="4" height="14"/><rect x="12" y="3" width="4" height="14"/></svg>',
    play: '<svg viewBox="0 0 20 20" aria-hidden="true" width="16" height="16" fill="currentColor"><path d="M5 3l12 7-12 7z"/></svg>',
    replay: '<svg viewBox="0 0 20 20" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 10a6 6 0 1 0 2-4.5M4 3v4h4"/></svg>'
  }

  /* ---------- HÉROE: terreno vivo ---------- */
  var GEO = Scene.geo, TK = GEO.trailKeys()
  var HERO = { you: TK[0], s1: TK[3], stages: [{ a: [0], reach: .05, trail: 0, flag: 0, lvl: 0 }, { a: [.62], reach: .15, trail: 1, flag: 1, lvl: 1 }, { a: [1], reach: .27, trail: 2, flag: 1, lvl: 3 }] }
  function heroViz() {
    var g = [1, 2, 3, 4].map(function (n) { return '<span class="tick" style="bottom:' + ((n - 1) * 25 + 6) + '%"><i></i>' + n + '</span>' }).join('')
    return '<div class="heroviz" role="img" aria-label="' + esc(t('v6.hero.alt')) + '"><canvas id="hcanvas" aria-hidden="true"></canvas>' +
      '<span class="lbl lbl-here" style="left:' + HERO.you[0] * 100 + '%;top:calc(var(--sy,1) * ' + HERO.you[1] * 100 + '%)">' + t('landing.portada.here') + '</span>' +
      '<span class="lbl lbl-flag" id="lflag" style="left:' + HERO.s1[0] * 100 + '%;top:calc(var(--sy,1) * ' + HERO.s1[1] * 100 + '%)">' + t('v5.hero.flag') + '</span>' +
      '<span class="lbl lbl-reach" id="lreach" style="left:' + HERO.you[0] * 100 + '%;top:calc(var(--sy,1) * ' + HERO.you[1] * 100 + '%)">' + t('v6.hero.reach') + '</span>' +
      '<div class="gauge" aria-hidden="true"><div class="gbar"><i id="gfill"></i></div>' + g + '<b id="glabel"></b></div></div>'
  }
  function hero() {
    var chips = [0, 1, 2].map(function (n) { return '<button type="button" class="chip" data-stage="' + n + '" aria-pressed="' + (S.stage === n) + '">' + t('v6.hero.stage' + n) + '</button>' }).join('')
    return '<section class="hero6" aria-labelledby="h-hero">' + heroViz() + '<div class="wrap herogrid"><div class="herotxt"><p class="tag">' + t('landing.portada.eyebrow') + '</p><h1 id="h-hero">' + t('landing.portada.promise.p1').replace(/^(\S+)\s+(.*)$/, '$1 <em>$2</em>') + '</h1><p class="sentence">' + t('v5.hero.sentence') + '</p><div class="row" style="margin-top:1.5rem"><a class="btn btn--mark" href="#demo" data-go="demo">' + t('v5.hero.cta_demo') + '</a><button type="button" class="btn btn--ghost" data-noop>' + t('landing.portada.cta_create') + '</button></div><ul class="facts"><li>' + t('landing.portada.chip_nonclinical') + '</li><li>' + t('landing.portada.chip_nojob') + '</li></ul><p class="adults">' + t('landing.portada.adults') + '</p></div></div>' +
      '<div class="wrap herobar"><div class="barbox"><div class="ctrl" role="group" aria-label="' + t('v6.hero.group') + '"><span class="clabel">' + t('v6.hero.group') + '</span>' + chips + '<button type="button" class="chip chip--ico" data-replay>' + IC.replay + '<span>' + t('v6.hero.replay') + '</span></button><button type="button" class="chip chip--ico" data-pause aria-pressed="' + S.paused + '">' + (S.paused ? IC.play : IC.pause) + '<span>' + t(S.paused ? 'v6.hero.play' : 'v6.hero.pause') + '</span></button></div><p class="cap">' + t('v6.hero.caption') + ' <span class="hint">' + t(COARSE ? 'v6.hero.hint_touch' : 'v6.hero.hint_mouse') + '</span></p></div></div></section>'
  }
  function mountHero() {
    var cv0 = $('#hcanvas'); if (!cv0) return
    T.hero = Scene.create(cv0, { colors: colors, reach: { x: HERO.you[0], y: HERO.you[1] }, mark: { x: HERO.you[0], y: HERO.you[1] }, flag: true, trail: true })
    T.hero.reduced = REDUCED; T.hero.paused = S.paused
    applyStage(S.stage, true)
  }
  function applyStage(n, instant) {
    S.stage = n; var st = HERO.stages[n]; if (!T.hero) return
    T.hero.setTargets(st.a, st.reach, st.trail, st.flag); if (instant) T.hero.jump()
    document.querySelectorAll('[data-stage]').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-stage') === n)) })
    var gf = $('#gfill'), gl = $('#glabel'), fl = $('#lflag'), rl = $('#lreach'); if (gf) gf.style.height = (st.lvl * 25) + '%'; if (gl) gl.textContent = st.lvl ? t('v6.hero.level', { n: st.lvl }) : t('v6.hero.level0')
    if (fl) fl.classList.toggle('on', n >= 1); if (rl) rl.classList.toggle('on', n >= 1)
  }
  function autoplay() { clearTimers(); if (REDUCED || S.paused) { applyStage(2, true); return } applyStage(0, true); timers.push(setTimeout(function () { applyStage(1) }, 900)); timers.push(setTimeout(function () { applyStage(2) }, 3400)) }

  /* ---------- secciones ---------- */
  function glance() {
    var not = ['1', '2', '3', '4'].map(function (n) { return '<li>' + t('landing.not.' + n) + '</li>' }).join('')
    return '<section id="que" class="sec" aria-labelledby="h-que"><p class="tag">' + t('v5.nav.what') + '</p><h2 id="h-que">' + t('v5.glance.title') + '</h2><div class="glance"><div class="gl">' + IC.pen + '<h3>' + t('v5.glance.do.t') + '</h3><p>' + t('v5.glance.do.b') + '</p></div><div class="gl">' + IC.who + '<h3>' + t('v5.glance.who.t') + '</h3><p>' + t('landing.portada.audience.a1') + '</p><p class="muted">' + t('landing.portada.adults') + '</p></div><div class="gl">' + IC.map + '<h3>' + t('v5.glance.get.t') + '</h3><p>' + t('v5.glance.get.b') + '</p></div></div><div class="notis"><div class="glass"><h3>' + t('landing.not.title') + '</h3><ul class="bul">' + not + '</ul></div><div class="risk"><h3>' + t('landing.trust.5.title') + '</h3><p>' + t('landing.trust.5.body') + '</p></div></div></section>'
  }
  var DOTS = [['coord', 34, GEO.mead(.34) * 100, 1], ['plan', 80, 72], ['listen', 60, 78], ['present', 14, 66]]
  function demoStage() {
    var s = S.step, d = S.decision
    var phrase = S.lang === 'es' ? 'reorganizamos la entrega' : 'we rearranged the delivery', quote = esc(t('landing.portada.try_value')), card = ''
    if (s === 0) card = '<div class="qcard"><p class="tag">' + t('landing.portada.try_label') + ' <span class="badge badge--ex">' + t('landing.portada.try_example') + '</span></p><blockquote>' + quote + '</blockquote></div>'
    if (s === 1 || s === 2) card = '<div class="qcard"><blockquote>' + quote.replace(esc(phrase), '<mark class="hl">' + esc(phrase) + '</mark>') + '</blockquote><p class="tag">' + t('landing.portada.hint_title') + '</p><p><b>' + t('v5.demo.cap_label') + ': ' + t('v5.demo.cap.coord') + '</b></p><div class="row"><button class="btn btn--mark" type="button" data-dec="yes" aria-pressed="' + (d === 'yes') + '">' + t('landing.portada.hint_yes') + '</button><button class="btn btn--ghost" type="button" data-dec="no" aria-pressed="' + (d === 'no') + '">' + t('landing.portada.hint_no') + '</button></div>' + (d ? '' : '<p class="muted small" id="choose">' + t('v5.demo.choose') + '</p>') + '</div>'
    if (s === 1) card = card.slice(0, card.indexOf('<div class="row">')) + '</div>'
    if (s === 2 && d) card += '<div class="res ' + (d === 'no' ? 'res--no' : '') + '" role="status"><p><b>' + t(d === 'no' ? 'v5.demo.s3.no' : 'v5.demo.s3.yes') + '</b></p></div>'
    if (s === 3) card = '<div class="legend"><span><i style="border-style:dashed"></i>' + t('v5.demo.nolevel') + '</span>' + (d === 'yes' ? '<span><i class="fill"></i>' + t('v5.demo.level1') + '</span>' : '') + '</div><div class="notice" style="margin:0">' + t('landing.v2.routes.unavailable') + '</div>'
    var last = s === 3
    return card + '<p class="muted small" style="margin:0">' + t('v5.demo.note') + '</p><div class="ctl"><span class="count">' + t('v5.demo.step', { n: s + 1 }) + '</span><span class="row">' + (s > 0 ? '<button class="btn btn--ghost" type="button" data-nav="prev">' + t('v5.demo.prev') + '</button>' : '') + (last ? '<button class="btn" type="button" data-nav="restart">' + t('v5.demo.restart') + '</button>' : '<button class="btn" type="button" data-nav="next"' + (s === 2 && !d ? ' disabled aria-describedby="choose"' : '') + '>' + t('v5.demo.next') + '</button>') + '</span></div>'
  }
  function demo() {
    var items = [1, 2, 3, 4].map(function (n) { return '<li><button type="button" class="stepbtn" data-step="' + (n - 1) + '"' + (S.step === n - 1 ? ' aria-current="step"' : '') + '><span class="n" aria-hidden="true">' + n + '</span><b>' + t('v5.demo.s' + n + '.t') + '</b><span class="d">' + stepText(n) + '</span></button></li>' }).join('')
    var rise = S.decision === 'yes' && S.step >= 2, alt = t(rise ? 'v5.demo.alt1' : 'v5.demo.alt0')
    var dots = DOTS.map(function (d) { return '<span class="cdot' + (d[3] ? ' main' : '') + '" style="left:' + d[1] + '%;top:' + d[2] + '%"><i></i><em>' + t('v5.demo.cap.' + d[0]) + '</em></span>' }).join('')
    return '<section id="demo" class="sec" aria-labelledby="h-demo"><p class="tag">' + t('v5.nav.demo') + '</p><h2 id="h-demo">' + t('v5.demo.title') + '</h2><p class="muted lead">' + t('v5.demo.lead') + '</p><div class="demo glass"><ol class="steps" aria-label="' + t('v5.demo.title') + '">' + items + '</ol><div class="stage"><div class="maprel' + (rise ? ' rise' : '') + '" id="maprel" role="img" aria-label="' + esc(alt) + '"><canvas id="dcanvas" aria-hidden="true"></canvas>' + dots + '</div><div id="stagecard" class="stagecard" aria-live="polite">' + demoStage() + '</div></div></div></section>'
  }
  function stepText(n) { return t(n === 3 && !S.decision ? 'v5.demo.choose' : n === 3 ? (S.decision === 'no' ? 'v5.demo.s3.no' : 'v5.demo.s3.yes') : n === 4 ? 'v5.demo.s4.b' : 'v5.demo.s' + n + '.b') }
  function mountDemo() {
    var c = $('#dcanvas'); if (!c) return
    T.demo = Scene.create(c, { rise: true, speed: 7, birds: true, colors: colors, reach: { x: .34, y: GEO.mead(.34) }, mark: { x: .34, y: GEO.mead(.34) }, pointer: false }); T.demo.reduced = REDUCED
    var rise = S.decision === 'yes' && S.step >= 2; T.demo.setTargets([rise ? .62 : 0], rise ? .15 : 0); if (S.step >= 3) T.demo.jump()
  }
  var JT = {"landing.portada.journey.title":["De tu experiencia a tu camino","From your experience to your path"],"landing.portada.journey.note":["No hace falta hacerlo todo ni en orden. Puedes parar cuando quieras.","You do not have to do all of it, or in order. You can stop whenever you like."],"landing.portada.journey.get":["Obtienes","You get"],"landing.portada.journey.s1.t":["Conversa o escribe","Talk or write"],"landing.portada.journey.s1.b":["Un asistente de IA te acompaña en la conversación, y tienes un diario privado. Puedes subir tu hoja de vida en PDF (hasta 5 MB) para que la IA te proponga habilidades.","An AI assistant supports you in conversation, and you have a private journal. You can upload your résumé as a PDF (up to 5 MB) for the AI to suggest skills."],"landing.portada.journey.s2.t":["Registra una evidencia","Record evidence"],"landing.portada.journey.s2.b":["Describe una situación real: qué pasaba, de qué respondías, qué hiciste y qué entregaste. Tú revisas y confirmas.","Describe a real situation: what was happening, what you were responsible for, what you did and what you delivered. You review and confirm."],"landing.portada.journey.s3.t":["Mira tu mapa","See your map"],"landing.portada.journey.s3.b":["Las capacidades se ven como un relieve. Solo las evidencias confirmadas cuentan para evaluarlas.","Capabilities appear as a relief map. Only confirmed evidence counts when assessing them."],"landing.portada.journey.s4.t":["Decide qué cruza a lo profesional","Decide what crosses to the professional side"],"landing.portada.journey.s4.b":["La Brújula profesional te deja elegir qué texto autorizas. Para una revisión profesional, autorizas qué evidencias ve la persona revisora, con un código.","The Career compass lets you choose which text you authorise. For a professional review, you authorise which evidence the reviewer sees, using a code."],"landing.portada.journey.s5.t":["Mira caminos posibles y prueba un paso","Look at possible paths and try one step"],"landing.portada.journey.s5.b":["Cuando haya un catálogo publicado, dirás tus restricciones y verás rutas, comparando lo que pide cada una con lo que ya respaldaste con evidencia. Podrás elegir una y anotar un experimento corto. Los recordatorios todavía no existen.","Once a catalogue is published, you will state your constraints and see routes, comparing what each one asks for with what you have already backed with evidence. You will be able to choose one and note a short experiment. Reminders do not exist yet."],"landing.portada.journey.s1.g":["Un lugar para pensar en tu experiencia, con la IA señalada como IA.","A place to think about your experience, with the AI clearly labelled as AI."],"landing.portada.journey.s3.g":["Una imagen de qué respalda cada nivel. Lo plano no es un déficit y el nivel no certifica.","A picture of what supports each level. Flat ground is not a deficit, and the level does not certify anything."],"landing.portada.journey.s4.g":["Control sobre qué evidencias y textos compartes con otras personas.","Control over which evidence and texts you share with other people."],"landing.portada.journey.s5.g":["Opciones para comparar y ver qué te falta respaldar. Sin porcentajes ni promesas de empleo.","Options to compare, and a view of what you have not backed yet. No percentages and no job promises."],"landing.portada.journey.s2.g":["Un registro tuyo, con sus límites. Puedes borrarlo; las evidencias que vienen del chat no se pueden editar.","A record of your own, with its limits. You can delete it; evidence that comes from the chat cannot be edited."],"landing.portada.routes.unavailable":["El catálogo de rutas aún no está disponible. Mientras tanto puedes registrar evidencias: son la base para comparar rutas.","The route catalogue is not available yet. Meanwhile you can record evidence: it is the basis for comparing routes."],"landing.portada.journey.s1.short":["Habla con un asistente de IA o escribe en tu diario privado.","Talk with an AI assistant or write in your private journal."],"landing.portada.journey.s1.limit":["La IA siempre aparece señalada como IA.","The AI is always labelled as AI."],"landing.portada.journey.s2.short":["Describe una situación real y confírmala.","Describe a real situation and confirm it."],"landing.portada.journey.s2.limit":["Puedes borrarla; las que vienen del chat no se pueden editar.","You can delete it; evidence from the chat cannot be edited."],"landing.portada.journey.s3.short":["Ve tus capacidades como un relieve.","See your capabilities as a relief map."],"landing.portada.journey.s3.limit":["El nivel no certifica y lo plano no es un déficit.","The level does not certify, and flat ground is not a deficit."],"landing.portada.journey.s4.short":["Elige qué pasa al lado profesional.","Choose what goes to the professional side."],"landing.portada.journey.s4.limit":["Para una revisión, autorizas qué evidencias se ven.","For a review, you authorise which evidence is seen."],"landing.portada.journey.s5.short":["Compara rutas y anota un experimento corto.","Compare routes and note a short experiment."],"landing.portada.journey.s5.limit":["Sin porcentajes ni promesas de empleo. Los recordatorios todavía no existen.","No percentages and no job promises. Reminders do not exist yet."],"landing.portada.journey.more":["Ver más","See more"],"landing.portada.journey.less":["Ver menos","See less"]}
  function jt(k) { return JT['landing.portada.' + k][S.lang === 'es' ? 0 : 1] }
  function journey() {
    var pts = [[10, 8], [30, 30], [50, 52], [70, 72], [90, 92]], Y = function (p) { return 150 - p[1] * 1.3 }
    var solid = pts.slice(0, 4).map(function (p, i) { return (i ? 'L' : 'M') + (p[0] * 10) + ' ' + Y(p) }).join(' '), dash = 'M' + (pts[3][0] * 10) + ' ' + Y(pts[3]) + ' L' + (pts[4][0] * 10) + ' ' + Y(pts[4])
    var prof = '<div class="profile" aria-hidden="true"><svg viewBox="0 0 1000 150" preserveAspectRatio="none"><path class="fill" d="' + solid + ' L700 150 L100 150Z"/><path class="ln" pathLength="1" d="' + solid + '"/><path class="ln dash" d="' + dash + '"/></svg>' + pts.map(function (p, i) { return '<span class="pt' + (i === 4 ? ' soon' : '') + '" style="left:' + p[0] + '%;bottom:' + p[1] + '%"></span>' }).join('') + '</div>'
    var wide = window.matchMedia('(min-width:1101px)').matches
    var panel = function (n) { return '<div class="jpanel" id="jp' + n + '"' + (S.j === n ? '' : ' hidden') + '><p>' + jt('journey.s' + n + '.b') + '</p><p><b>' + jt('journey.get') + '</b> ' + jt('journey.s' + n + '.g') + '</p></div>' }
    var cards = [1, 2, 3, 4, 5].map(function (n) { var soon = n === 5; return '<li class="jc glass' + (soon ? ' soon' : '') + (S.j === n ? ' open' : '') + '"><span class="num" aria-hidden="true">' + n + '</span><h3>' + jt('journey.s' + n + '.t') + (soon ? ' <span class="badge badge--soon">' + t('landing.status.soon') + '</span>' : '') + '</h3><p>' + jt('journey.s' + n + '.short') + '</p>' + (soon && !wide ? '<p class="notice">' + jt('routes.unavailable') + '</p>' : '') + '<p class="lim">' + jt('journey.s' + n + '.limit') + '</p><button type="button" class="more6" data-j="' + n + '" aria-expanded="' + (S.j === n) + '" aria-controls="jp' + n + '">' + jt(S.j === n ? 'journey.less' : 'journey.more') + '</button>' + (wide ? '' : panel(n)) + '</li>' }).join('')
    return '<section id="recorrido" class="sec" aria-labelledby="h-rec"><p class="tag">' + t('v5.nav.journey') + '</p><h2 id="h-rec">' + t('v5.journey.title') + '</h2><p class="muted lead">' + t('landing.v2.journey.note') + '</p>' + prof + '<ol class="jcards">' + cards + '</ol>' + (wide ? '<p class="notice junav">' + jt('routes.unavailable') + '</p>' + [1, 2, 3, 4, 5].map(panel).join('') : '') + '</section>'
  }
  function privacy() {
    return '<section id="privacidad" class="sec" aria-labelledby="h-priv"><div class="band glass">' + deco([[480, 120, 180, 120, 9]]) + '<p class="tag">' + t('landing.privacy.title') + '</p><h2 id="h-priv" class="bigq">' + IC.lock + '<span>' + t('landing.privacy.1') + '</span></h2><h3 style="margin-top:1.4rem">' + t('v5.privacy.know') + '</h3><div class="three"><div class="card"><p>' + t('landing.privacy.share') + '</p></div><div class="card"><p>' + t('landing.privacy.4') + '</p></div><div class="card"><p>' + t('landing.privacy.3') + '</p></div></div><details class="more" data-d="priv"' + (S.open.priv ? ' open' : '') + '><summary>' + t('v5.privacy.more') + '</summary><p>' + t('landing.privacy.ai_permission') + '</p><p>' + t('landing.privacy.2') + '</p><p>' + t('landing.privacy.5') + '</p><p>' + t('landing.privacy.deletion') + '</p></details><p class="notice">' + t('landing.privacy.pending') + ' <a href="#privacidad" data-noop>' + t('landing.trust.policy') + '</a></p></div></section>'
  }
  function today() {
    var rows = [['chat', 'ok'], ['journal', 'ok'], ['evidence', 'ok'], ['resume', 'ok'], ['map', 'ok'], ['compass', 'ok'], ['data', 'ok', 'landing.today.data_note'], ['routes', 'soon'], ['exercises', 'soon', 'landing.today.exercises_note'], ['reminders', 'soon']], lab = { ok: 'landing.status.available', soon: 'landing.status.soon' }
    return '<section id="hoy" class="sec" aria-labelledby="h-hoy"><p class="tag">' + t('landing.nav.today') + '</p><h2 id="h-hoy">' + t('landing.today.title') + '</h2><ul class="today">' + rows.map(function (r) { return '<li><span>' + t('landing.today.' + r[0]) + (r[2] ? '<small>' + t(r[2]) + '</small>' : '') + '</span><span class="badge badge--' + r[1] + '">' + t(lab[r[1]]) + '</span></li>' }).join('') + '</ul><div class="pilot glass"><h3>' + t('landing.next.pilot.title') + ' <span class="badge badge--soon">' + (S.lang === 'es' ? 'Texto en borrador' : 'Draft wording') + '</span></h3><p>' + t('landing.next.pilot.body') + '</p></div></section>'
  }
  function pro() { return '<section class="sec" aria-labelledby="h-pro"><div class="pro glass"><div><h2 id="h-pro">' + t('v5.pro.title') + '</h2><p>' + t('v5.pro.body') + '</p></div><button class="btn btn--ghost" type="button" data-noop>' + t('v5.pro.cta') + '</button></div></section>' }
  function faq() {
    var q = [['q1', 'a1'], ['q_need', 'a_need'], ['q2', 'a2'], ['q5', 'a5'], ['q6', 'a6'], ['q9', 'a9'], ['q10', 'a10']]
    return '<section id="preguntas" class="sec" aria-labelledby="h-faq"><p class="tag">' + t('landing.nav.faq') + '</p><h2 id="h-faq">' + t('landing.faq.title') + '</h2><div class="faq">' + q.map(function (x) { return '<details data-d="' + x[0] + '"' + (S.open[x[0]] ? ' open' : '') + '><summary>' + t('landing.faq.' + x[0]) + '</summary><p>' + t('landing.faq.' + x[1]) + '</p></details>' }).join('') + '</div></section>'
  }
  function final() {
    return '<section class="final" aria-labelledby="h-fin"><canvas id="fcanvas" aria-hidden="true"></canvas><div class="wrap"><h2 id="h-fin">' + t('landing.entry.title') + '</h2><p>' + t('landing.entry.body') + '</p><div class="row" style="margin:1.4rem 0"><button class="btn btn--mark" type="button" data-noop>' + t('landing.portada.cta_create') + '</button><button class="btn btn--ghost" type="button" data-noop>' + t('landing.next.signin') + '</button></div><p class="adults">' + t('landing.portada.adults') + '</p><p><a href="#" data-noop>' + t('landing.entry.pro') + '</a></p></div></section>'
  }
  function mountFinal() {
    var c = $('#fcanvas'); if (!c) return
    var you = Scene.geo.trailKeys()[0]
    T.final = Scene.create(c, { low: true, speed: 5, birds: true, colors: colors, mark: { x: you[0], y: you[1] }, trail: true, flag: true, reach: { x: you[0], y: you[1] }, p0: .25 }); T.final.reduced = REDUCED; T.final.paused = S.paused
    var dawn = function () { T.final.setTargets([1], .16, 2, 1) }
    if (REDUCED || !('IntersectionObserver' in window)) { dawn(); T.final.jump() } else { var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { dawn(); io.disconnect() } }, { threshold: .3 }); io.observe(c) }
  }
  function page() {
    var nav = [['que', 'v5.nav.what'], ['demo', 'v5.nav.demo'], ['recorrido', 'v5.nav.journey'], ['privacidad', 'landing.nav.privacy'], ['hoy', 'landing.nav.today'], ['preguntas', 'landing.nav.faq']]
    return '<header class="hd"><div class="wrap"><a class="brand" href="#" data-noop aria-label="Elevation">Elevation<i>.</i></a><nav class="nav" id="nav" aria-label="' + (S.lang === 'es' ? 'Portada' : 'Home') + '">' + nav.map(function (n) { return '<a href="#' + n[0] + '" data-go="' + n[0] + '">' + t(n[1]) + '</a>' }).join('') + '</nav><div class="end">' + burger() + '<div class="seg" role="group" aria-label="' + t('landing.header.language') + '"><button data-lang="es" aria-pressed="' + (S.lang === 'es') + '">ES</button><button data-lang="en" aria-pressed="' + (S.lang === 'en') + '">EN</button></div><button class="btn btn--ghost signin" data-noop>' + t('landing.next.signin') + '</button></div></div></header><main id="main" tabindex="-1">' + hero() + '<div class="wrap">' + glance() + demo() + journey() + privacy() + today() + pro() + faq() + '</div>' + final() + '</main><footer class="ft"><div class="wrap"><span>' + t('landing.not.1') + '</span><span><a href="#" data-noop>' + t('landing.footer.manifest') + '</a> · <a href="#" data-noop>' + t('landing.trust.policy') + '</a> · <a href="#" data-noop>' + t('landing.footer.terms') + '</a></span></div></footer>'
  }
  function burger() { var es = S.lang === 'es'; return '<button type="button" class="burger" data-menu aria-expanded="false" aria-controls="nav" aria-label="' + (es ? 'Abrir menú' : 'Open menu') + '"><span class="bars" aria-hidden="true"><i></i><i></i><i></i></span></button>' }
  function setMenu(open) { var b = $('[data-menu]'), n = $('#nav'); if (!b || !n) return; b.setAttribute('aria-expanded', String(open)); b.setAttribute('aria-label', S.lang === 'es' ? (open ? 'Cerrar menú' : 'Abrir menú') : (open ? 'Close menu' : 'Open menu')); n.classList.toggle('open', open); b.classList.toggle('on', open) }
  function bar() {
    var es = S.lang === 'es'
    return '<div class="wrap"><b>ES-408 · ' + (es ? 'portada v7 «amanecer» · diseño, no es producto' : 'home v7 “dawn” · design, not product') + '</b><span>' + (es ? 'Tema' : 'Theme') + '</span><span class="seg" role="group" aria-label="' + (es ? 'Tema' : 'Theme') + '">' + [['auto', 'Auto'], ['light', es ? 'Día' : 'Day'], ['dark', es ? 'Noche' : 'Night']].map(function (o) { return '<button data-theme="' + o[0] + '" aria-pressed="' + (S.theme === o[0]) + '">' + o[1] + '</button>' }).join('') + '</span></div>'
  }
  function destroyAll() { clearTimers(); ['hero', 'demo', 'final'].forEach(function (k) { if (T[k]) { T[k].destroy(); T[k] = null } }) }
  function render(replay) {
    var y = window.scrollY; destroyAll()
    if (S.theme === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', S.theme)
    document.documentElement.lang = S.lang; document.title = t('html.title') + ' · v7'
    $('#bar').innerHTML = bar(); $('#app').innerHTML = page(); window.scrollTo(0, y)
    mountHero(); mountDemo(); mountFinal(); watchProfile()
    if (replay) autoplay(); else applyStage(S.stage, true)
  }
  function renderDemo(focusSel) {
    var sc = $('#stagecard'); if (!sc) return
    sc.innerHTML = demoStage(); document.querySelectorAll('.stepbtn').forEach(function (b) { if (+b.getAttribute('data-step') === S.step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current') })
    document.querySelectorAll('.stepbtn .d').forEach(function (e, i) { e.textContent = stepText(i + 1) })
    var rise = S.decision === 'yes' && S.step >= 2, m = $('#maprel'); m.classList.toggle('rise', rise); m.setAttribute('aria-label', t(rise ? 'v5.demo.alt1' : 'v5.demo.alt0'))
    if (T.demo) T.demo.setTargets([rise ? .62 : 0], rise ? .15 : 0)
    if (focusSel) { var f = $(focusSel); f && f.focus() }
  }
  function watchProfile() {
    var p = $('.profile'); if (!p) return
    if (REDUCED || !('IntersectionObserver' in window)) { p.classList.add('in'); return }
    var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { p.classList.add('in'); io.disconnect() } }, { threshold: .35 }); io.observe(p)
  }
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-lang],[data-theme],[data-go],[data-step],[data-dec],[data-nav],[data-noop],[data-stage],[data-replay],[data-pause],[data-menu],[data-j]'); if (!el) return
    var ds = el.dataset
    if (ds.j) { S.j = S.j === +ds.j ? null : +ds.j; document.getElementById('recorrido').outerHTML = journey(); document.querySelector('.profile').classList.add('in'); document.querySelector('[data-j="' + ds.j + '"]').focus(); return }
    if ('menu' in ds) { setMenu($('[data-menu]').getAttribute('aria-expanded') !== 'true'); return }
    if (ds.go) setMenu(false)
    if (ds.lang) { S.lang = ds.lang; try { localStorage.setItem('v7_lang', S.lang) } catch (x) {} render(false); return }
    if (ds.theme) { S.theme = ds.theme; render(false); return }
    if (ds.go) { e.preventDefault(); var s = document.getElementById(ds.go); if (s) { s.setAttribute('tabindex', '-1'); s.scrollIntoView({ block: 'start' }); s.focus({ preventScroll: true }) } return }
    if (el.hasAttribute('data-noop')) { e.preventDefault(); return }
    if (ds.stage != null) { clearTimers(); applyStage(+ds.stage); return }
    if ('replay' in ds) { autoplay(); return }
    if ('pause' in ds) { S.paused = !S.paused; if (T.hero) T.hero.setPaused(S.paused); if (S.paused) { clearTimers(); applyStage(S.stage, true) } var b = $('[data-pause]'); b.setAttribute('aria-pressed', String(S.paused)); b.innerHTML = (S.paused ? IC.play : IC.pause) + '<span>' + t(S.paused ? 'v6.hero.play' : 'v6.hero.pause') + '</span>'; return }
    if (ds.step != null) { var n = +ds.step; S.step = n; renderDemo(); return }
    if (ds.dec) { S.decision = ds.dec; renderDemo('[data-dec="' + ds.dec + '"]'); return }
    if (ds.nav === 'next') { S.step = Math.min(3, S.step + 1); renderDemo('[data-nav="next"]') }
    else if (ds.nav === 'prev') { S.step = Math.max(0, S.step - 1); renderDemo('[data-nav="prev"]') }
    else if (ds.nav === 'restart') { S.step = 0; S.decision = null; renderDemo('[data-nav="next"]') }
  })
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var b = $('[data-menu]'); if (b && b.getAttribute('aria-expanded') === 'true') { setMenu(false); b.focus() } } })
  window.addEventListener('resize', function () { if (window.innerWidth > 900) setMenu(false) })
  window.addEventListener('scroll', function () { var h = document.querySelector('.hd'); if (h) h.classList.toggle('scrolled', window.scrollY > 40) }, { passive: true })
  document.addEventListener('toggle', function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-d'); if (k) S.open[k] = e.target.open }, true)
  window.__v7 = S
  render(true)
})()

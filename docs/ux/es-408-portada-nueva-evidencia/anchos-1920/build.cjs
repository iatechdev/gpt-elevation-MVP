// Genera portada-anchos.html (maqueta de un archivo) a partir del prototipo aprobado ../landing-v7 + cambios propuestos. Uso: node build.cjs <landing-content-v7.json>
const fs = require('fs'), path = require('path'); process.chdir(__dirname)
const raw = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const list = Array.isArray(raw) ? raw : raw.entries
const J = {}; list.forEach(x => { if (x.key.startsWith('landing.portada.journey.') || x.key === 'landing.portada.routes.unavailable') J[x.key] = [x.es, x.en] })
let html = fs.readFileSync('../landing-v7/elevation-landing-v7.html', 'utf8')
const rep = (a, b) => { if (!html.includes(a)) throw new Error('no encontrado: ' + a.slice(0, 70)); html = html.split(a).join(b) }
const between = (a, b, neu) => { const i = html.indexOf(a), j = html.indexOf(b, i); if (i < 0 || j < 0) throw new Error('tramo: ' + a.slice(0, 50)); html = html.slice(0, i) + neu + html.slice(j) }
rep('<title>Elevation Portada v7</title>', '<title>Elevation · Portada, anchos (maqueta)</title>')
rep('</style>', fs.readFileSync('anchos.css', 'utf8') + '</style>')
rep('portada v7 «amanecer» · diseño, no es producto', 'maqueta de anchos y animaciones · no es producto'); rep('home v7 “dawn” · design, not product', 'width and motion mockup · not product')
// «Tú decides»: el paso 3 se abre siempre y la decisión vive ahí
rep('if (n === 2 && !S.decision) n = 1; S.step = n', 'S.step = n')
rep("if (s === 1) card =", "if (s === 1 || (s === 2 && !d) || s === 2) card =")
rep("if (s === 2) card = '<div class=\"res '", "if (s === 1) card = card.slice(0, card.indexOf('<div class=\"row\">')) + '</div>'\n    if (s === 2 && d) card += '<div class=\"res '")
rep("(s === 1 && !d ? ' disabled aria-describedby=\"choose\"' : '')", "(s === 2 && !d ? ' disabled aria-describedby=\"choose\"' : '')")
rep("function stepText(n) { return t(n === 3 ?", "function stepText(n) { return t(n === 3 && !S.decision ? 'v5.demo.choose' : n === 3 ?")
// la montaña sube con «Sí»
rep("ridgePath(ridge, 0, 160); ctx.save(); ctx.clip()", "var mk = o.rise ? .42 + .58 * Math.min(1, p / .62) : 1; ctx.save(); ctx.translate(0, H * .86); ctx.scale(1, mk); ctx.translate(0, -H * .86); ridgePath(ridge, 0, 160); ctx.save(); ctx.clip()")
rep("/* prado y pinos */", "ctx.restore(); /* prado y pinos */")
rep("T.demo = Scene.create(c, { colors: colors,", "T.demo = Scene.create(c, { rise: true, colors: colors,")
rep("var DOTS = [['coord', 34, GEO.mead(.34) * 100 + 5, 1], ['plan', 80, (GEO.ridge(.80) + .1) * 100], ['listen', 58, (GEO.ridge(.58) + .14) * 100], ['present', 14, GEO.far(.14) * 100 + 5]]", "var DOTS = [['coord', 34, GEO.mead(.34) * 100 + 5, 1], ['plan', 80, 72], ['listen', 60, 78], ['present', 14, 66]]")
// el recorrido: tarjetas con resumen, límite y panel (ES-441), línea que se dibuja
between('function journey() {', 'function privacy() {', `var JT = ${JSON.stringify(J)}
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
  `)
rep("[data-pause],[data-menu]'); if (!el) return", "[data-pause],[data-menu],[data-j]'); if (!el) return")
rep("if ('menu' in ds) {", "if (ds.j) { S.j = S.j === +ds.j ? null : +ds.j; var sec = document.getElementById('recorrido'); sec.outerHTML = journey(); document.querySelector('.profile').classList.add('in'); document.querySelector('[data-j=\"' + ds.j + '\"]').focus(); return }\n    if ('menu' in ds) {")
// barra: las mismas entradas que la portada publicada
between("var nav = [['que', 'v5.nav.what']", "return '<header class=\"hd\">", "var es = S.lang === 'es', nav = [['recorrido', es ? 'Cómo funciona' : 'How it works'], ['privacidad', es ? 'Privacidad' : 'Privacy'], ['preguntas', es ? 'Manifiesto ético' : 'Ethics manifesto']]\n    ")
rep("'\" data-go=\"' + n[0] + '\">' + t(n[1]) + '</a>'", "'\" data-go=\"' + n[0] + '\">' + n[1] + '</a>'")
fs.writeFileSync('portada-anchos.html', html); console.log('ok', Math.round(html.length / 1024), 'KB')

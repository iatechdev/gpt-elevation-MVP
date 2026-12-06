// Genera paginas-legales.html. Texto vigente: texto-vigente.json (extraído de app.elevation-ia.com, solo lectura).
const fs = require('fs'); process.chdir(__dirname)
const base = fs.readFileSync('../landing-v7/landing.css', 'utf8').split('\r\n').join('\n')
let tokens = base.slice(0, base.indexOf('*{box-sizing'))
tokens = tokens.replace(/url\(\.\.\/\.\.\/\.\.\/\.\.\/(frontend\/src\/assets\/fonts\/[^)]+\.woff2)\)/g, (m, p) => 'url(data:font/woff2;base64,' + fs.readFileSync('../../../../' + p).toString('base64') + ')')
const js = f => '<script>' + fs.readFileSync(f, 'utf8').split('</scr' + 'ipt>').join('<\/scr' + 'ipt>') + '</scr' + 'ipt>'
const legal = fs.readFileSync('texto-vigente.json', 'utf8').split('</').join('<\/')
const html = '<!doctype html>\n<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Elevation Páginas legales</title><style>' + tokens + fs.readFileSync('page.css', 'utf8') + '</style></head><body><a class="skip" href="#main">Saltar al contenido / Skip to content</a><div id="bar" role="region" aria-label="Controles de la maqueta"></div><div id="app"></div>' + js('../landing-v7/textos.js') + js('../landing-v7/scene.js') + '<script>window.LEGAL=' + legal + '</scr' + 'ipt>' + js('page.js') + '</body></html>'
fs.writeFileSync('paginas-legales.html', html); console.log('ok', Math.round(html.length / 1024), 'KB')

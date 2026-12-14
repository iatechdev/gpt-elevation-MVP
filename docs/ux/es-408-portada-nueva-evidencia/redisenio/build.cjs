// Genera portada.html (un solo archivo). Uso: node build.cjs <landing-content-v7.json>
const fs = require('fs'); process.chdir(__dirname)
const base = fs.readFileSync('../landing-v7/landing.css', 'utf8').split('\r\n').join('\n')
let tokens = base.slice(0, base.indexOf('*{box-sizing'))
tokens = tokens.replace(/url\(\.\.\/\.\.\/\.\.\/\.\.\/(frontend\/src\/assets\/fonts\/[^)]+)\)/g, (m, p) => 'url(data:font/woff2;base64,' + fs.readFileSync('../../../../' + p).toString('base64') + ')')
const raw = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const list = Array.isArray(raw) ? raw : raw.entries
const JT = {}; list.filter(x => /^landing\.portada\.(journey|routes)\./.test(x.key)).forEach(x => { JT[x.key] = [x.es, x.en] })
const js = f => '<script>' + fs.readFileSync(f, 'utf8').split('</scr' + 'ipt>').join('<\\/scr' + 'ipt>') + '</scr' + 'ipt>'
const html = '<!doctype html>\n<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Elevation Portada v7</title><style>' + tokens + fs.readFileSync('page.css', 'utf8') + '</style></head><body><a class="skip" href="#main">Saltar al contenido / Skip to content</a><div id="app"></div>' + js('../landing-v7/textos.js') + '<script>window.JT=' + JSON.stringify(JT) + '</scr' + 'ipt>' + js('../landing-v7/scene.js') + js('page.js') + '</body></html>'
fs.writeFileSync('portada.html', html); console.log('ok', Math.round(html.length / 1024), 'KB')

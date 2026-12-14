// Genera elevation-landing-v7.html (un solo archivo) y TEXTOS-V7.md. Los textos son los de la v5 (y v6) (+ 14 nuevos de v6): estructura y redacción no cambian.
const fs = require('fs'); process.chdir(__dirname)
const { T } = require('./textos.js'); const v4 = {}, v5 = {}; require('../textos.js').T.forEach(r => v4[r[0]] = r); require('../landing-v5/textos.js').T.forEach(r => v5[r[0]] = r); const v6 = {}; require('../landing-v6/textos.js').T.forEach(r => v6[r[0]] = r)
const keys = T.map(r => r[0]); const dup = keys.filter((k, i) => keys.indexOf(k) !== i); if (dup.length) throw new Error('claves repetidas: ' + dup.join(', '))
let bad = 0; const origin = r => v4[r[0]] && v4[r[0]][2] === r[2] && v4[r[0]][3] === r[3] ? 'v4' : v5[r[0]] && v5[r[0]][2] === r[2] && v5[r[0]][3] === r[3] ? 'v5' : v6[r[0]] && v6[r[0]][2] === r[2] && v6[r[0]][3] === r[3] ? 'v6' : 'v7 (nuevo)'
for (const r of T) { const o = origin(r); if (r[1] === 'igual' && o === 'v7 (nuevo)') { console.log('«igual» NO coincide con v4/v5:', r[0]); bad++ } }
if (bad) process.exit(1)
const cell = s => String(s).replace(/\n/g, ' ⏎ ').replace(/\|/g, '\\|'); const count = o => T.filter(r => origin(r) === o).length
let md = '# ES-408 · Portada v7 · Textos ES/EN\n\n[UX/UI-Claude] Generado con `node build.cjs`. **La estructura y los textos son los de la v5/v6** (los que se aprobaron como «muy bien»); la v7 no cambia ningún texto. «Origen» = dónde ya existía el texto idéntico (v4, v5, v6) o v7 si es nuevo. Los EN nuevos no tienen revisión nativa.\n\n'
md += `Total ${T.length} · v4 ${count('v4')} · v5 ${count('v5')} · v6 ${count('v6')} · nuevos de v7 ${count('v7 (nuevo)')}\n\n| Clave | Origen | ES | EN |\n|---|---|---|---|\n` + T.map(r => `| \`${r[0]}\` | ${origin(r)} | ${cell(r[2])} | ${cell(r[3])} |`).join('\n') + '\n'
fs.writeFileSync('TEXTOS-V7.md', md)
let css = fs.readFileSync('landing.css', 'utf8').replace(/url\((\.\.\/\.\.\/\.\.\/\.\.\/frontend\/src\/assets\/fonts\/[^)]+\.woff2)\)/g, (m, p) => 'url(data:font/woff2;base64,' + fs.readFileSync(p).toString('base64') + ')')
const inline = f => '<script>' + fs.readFileSync(f, 'utf8').split('</scr' + 'ipt>').join('<\\/scr' + 'ipt>') + '</scr' + 'ipt>'
const html = fs.readFileSync('index.html', 'utf8').replace('<link rel="stylesheet" href="landing.css">', () => '<style>' + css + '</style>').replace('<script src="textos.js"></script>', () => inline('textos.js')).replace('<script src="scene.js"></script>', () => inline('scene.js')).replace('<script src="landing.js"></script>', () => inline('landing.js'))
fs.writeFileSync('elevation-landing-v7.html', html)
console.log('TEXTOS-V7.md', T.length, 'claves (v4', count('v4'), '· v5', count('v5'), '· v6', count('v6'), '· nuevo', count('v7 (nuevo)') + ') · elevation-landing-v7.html', Math.round(html.length / 1024), 'KB')

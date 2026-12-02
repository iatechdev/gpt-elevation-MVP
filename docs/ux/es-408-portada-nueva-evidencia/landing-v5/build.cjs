// Genera elevation-landing-v5.html (un solo archivo) y TEXTOS-V5.md. Comprueba que los «igual» coinciden con la v4 (../textos.js).
const fs = require('fs'); process.chdir(__dirname)
const { T } = require('./textos.js'); const v4 = {}; require('../textos.js').T.forEach(r => v4[r[0]] = r)
const keys = T.map(r => r[0]); const dup = keys.filter((k, i) => keys.indexOf(k) !== i); if (dup.length) throw new Error('claves repetidas: ' + dup.join(', '))
let bad = 0
for (const r of T) { const o = v4[r[0]]
  if (r[1] === 'igual' && (!o || o[2] !== r[2] || o[3] !== r[3])) { console.log('«igual» NO coincide con v4:', r[0]); bad++ }
  if (r[1] === 'nuevo' && o) { console.log('«nuevo» pero existe en v4:', r[0]); bad++ } }
if (bad) process.exit(1)
const cell = s => String(s).replace(/\n/g, ' ⏎ ').replace(/\|/g, '\\|'); const n = s => T.filter(r => r[1] === s).length
let md = '# ES-408 · Portada v5 · Textos ES/EN\n\n[UX/UI-Claude] Generado con `node build.cjs` desde `textos.js` (misma fuente que el prototipo). **igual** = idéntico, clave y texto, al de la v4 (`../TEXTOS.md`; comprobado al generar). **nuevo** = no existe en la v4. Los nombres de clave nuevos son propuestas. Los EN nuevos no tienen revisión nativa; los textos de privacidad no tienen revisión legal.\n\n'
md += `Total ${T.length} · igual ${n('igual')} · nuevo ${n('nuevo')}\n\n| Clave | Estado | ES | EN |\n|---|---|---|---|\n` + T.map(r => `| \`${r[0]}\` | ${r[1]} | ${cell(r[2])} | ${cell(r[3])} |`).join('\n') + '\n'
fs.writeFileSync('TEXTOS-V5.md', md)
let css = fs.readFileSync('landing.css', 'utf8').replace(/url\((\.\.\/\.\.\/auditoria-diagramacion\/prototipo\/fonts\/[^)]+\.woff2)\)/g, (m, p) => 'url(data:font/woff2;base64,' + fs.readFileSync(p).toString('base64') + ')')
const inline = f => '<script>' + fs.readFileSync(f, 'utf8').split('</scr' + 'ipt>').join('<\\/scr' + 'ipt>') + '</scr' + 'ipt>'
const html = fs.readFileSync('index.html', 'utf8').replace('<link rel="stylesheet" href="landing.css">', () => '<style>' + css + '</style>').replace('<script src="textos.js"></script>', () => inline('textos.js')).replace('<script src="landing.js"></script>', () => inline('landing.js'))
fs.writeFileSync('elevation-landing-v5.html', html)
console.log('TEXTOS-V5.md', T.length, 'claves (igual', n('igual'), '· nuevo', n('nuevo') + ') · elevation-landing-v5.html', Math.round(html.length / 1024), 'KB')
